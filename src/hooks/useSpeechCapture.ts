import { useRef, useState } from 'react';
import {
    ExpoSpeechRecognitionModule,
    useSpeechRecognitionEvent,
} from 'expo-speech-recognition';
import { STT_CONFIG } from '../config';

export interface SpeechCaptureResult {
    transcript: string;
    audioUri: string | null;
}

export interface SpeechCapture {
    transcript: string;
    listening: boolean;
    error: string | null;
    start: () => Promise<boolean>;
    // Stops the recognizer and resolves once trailing events (final result,
    // persisted audio URI) have landed.
    stopAndWait: () => Promise<SpeechCaptureResult>;
}

// Live on-device speech-to-text using the OS recognizer (SpeechAnalyzer on
// iOS 26+, SpeechRecognizer on Android). Finalized segments accumulate in a
// ref; the interim segment is appended for display. Optionally keeps the
// original audio (iOS / Android 13+).
export function useSpeechCapture(): SpeechCapture {
    const committedRef = useRef('');
    const transcriptRef = useRef('');
    const audioUriRef = useRef<string | null>(null);
    const endResolverRef = useRef<(() => void) | null>(null);

    const [transcript, setTranscript] = useState('');
    const [listening, setListening] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const updateTranscript = (value: string) => {
        transcriptRef.current = value;
        setTranscript(value);
    };

    useSpeechRecognitionEvent('start', () => setListening(true));
    useSpeechRecognitionEvent('end', () => {
        setListening(false);
        endResolverRef.current?.();
        endResolverRef.current = null;
    });
    useSpeechRecognitionEvent('error', event => {
        setError(event.message || event.error);
        setListening(false);
        endResolverRef.current?.();
        endResolverRef.current = null;
    });
    useSpeechRecognitionEvent('result', event => {
        const segment = event.results[0]?.transcript ?? '';
        if (event.isFinal) {
            committedRef.current = `${committedRef.current} ${segment}`.trim();
            updateTranscript(committedRef.current);
        } else {
            updateTranscript(`${committedRef.current} ${segment}`.trim());
        }
    });
    useSpeechRecognitionEvent('audioend', event => {
        audioUriRef.current = event.uri ?? null;
    });

    const start = async (): Promise<boolean> => {
        const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
        if (!permission.granted) {
            setError('Microphone/speech permission not granted');
            return false;
        }
        committedRef.current = '';
        audioUriRef.current = null;
        updateTranscript('');
        setError(null);

        let persist = false;
        if (STT_CONFIG.persistAudio) {
            try {
                persist = ExpoSpeechRecognitionModule.supportsRecording();
            } catch {
                persist = false;
            }
        }
        ExpoSpeechRecognitionModule.start({
            lang: STT_CONFIG.language,
            interimResults: STT_CONFIG.interimResults,
            continuous: true,
            ...(persist ? { recordingOptions: { persist: true } } : {}),
        });
        return true;
    };

    const stopAndWait = async (): Promise<SpeechCaptureResult> => {
        const ended = new Promise<void>(resolve => {
            endResolverRef.current = resolve;
            setTimeout(resolve, 3000); // recognizer failed to end — don't hang
        });
        ExpoSpeechRecognitionModule.stop();
        await ended;
        // Small grace period for trailing audioend/final-result events.
        await new Promise(resolve => setTimeout(resolve, 250));
        return { transcript: transcriptRef.current, audioUri: audioUriRef.current };
    };

    return { transcript, listening, error, start, stopAndWait };
}

import { useRef, useState } from 'react';
import {
    ExpoSpeechRecognitionModule,
    useSpeechRecognitionEvent,
} from 'expo-speech-recognition';
import { STT_CONFIG } from '../config';

export interface SpeechCapture {
    transcript: string;
    listening: boolean;
    error: string | null;
    start: () => Promise<boolean>;
    stop: () => void;
}

// Live on-device speech-to-text using the OS recognizer (SpeechAnalyzer on
// iOS 26+, SpeechRecognizer on Android). Finalized segments accumulate in a
// ref; the interim segment is appended for display.
export function useSpeechCapture(): SpeechCapture {
    const committedRef = useRef('');
    const [transcript, setTranscript] = useState('');
    const [listening, setListening] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useSpeechRecognitionEvent('start', () => setListening(true));
    useSpeechRecognitionEvent('end', () => setListening(false));
    useSpeechRecognitionEvent('error', event => {
        setError(event.message || event.error);
        setListening(false);
    });
    useSpeechRecognitionEvent('result', event => {
        const segment = event.results[0]?.transcript ?? '';
        if (event.isFinal) {
            committedRef.current = `${committedRef.current} ${segment}`.trim();
            setTranscript(committedRef.current);
        } else {
            setTranscript(`${committedRef.current} ${segment}`.trim());
        }
    });

    const start = async (): Promise<boolean> => {
        const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
        if (!permission.granted) {
            setError('Microphone/speech permission not granted');
            return false;
        }
        committedRef.current = '';
        setTranscript('');
        setError(null);
        ExpoSpeechRecognitionModule.start({
            lang: STT_CONFIG.language,
            interimResults: STT_CONFIG.interimResults,
            continuous: true,
        });
        return true;
    };

    const stop = () => {
        ExpoSpeechRecognitionModule.stop();
    };

    return { transcript, listening, error, start, stop };
}

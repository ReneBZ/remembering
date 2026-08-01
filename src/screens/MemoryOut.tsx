import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, ScrollView, Alert } from 'react-native';
import * as Speech from 'expo-speech';
import { useSpeechCapture } from '../hooks/useSpeechCapture';
import { askMemories } from '../services/memory';
import { STT_CONFIG } from '../config';

export default function MemoryOut({ onBack }: { onBack: () => void }) {
    const { transcript, listening, error, start, stopAndWait } = useSpeechCapture();
    const [processing, setProcessing] = useState(false);
    const [status, setStatus] = useState('Ask a Question');
    const [answer, setAnswer] = useState<string | null>(null);

    const handleStart = async () => {
        setAnswer(null);
        Speech.stop();
        const ok = await start();
        if (ok) setStatus('Listening...');
    };

    const handleStopAndSearch = async () => {
        setProcessing(true);
        setStatus('Finishing transcription...');
        const result = await stopAndWait();
        const question = result.transcript.trim();
        if (!question) {
            setProcessing(false);
            setStatus('Nothing captured');
            return;
        }
        try {
            setStatus('Searching memories...');
            const result = await askMemories(question);
            setAnswer(result.answer);
            setStatus('Done');
            Speech.speak(result.answer, { language: STT_CONFIG.language });
        } catch (err) {
            console.error(err);
            Alert.alert('Error', 'Failed to retrieve memory');
            setStatus('Ask a Question');
        } finally {
            setProcessing(false);
        }
    };

    return (
        <View style={styles.container}>
            <Text style={styles.title}>Ask Remembering</Text>
            <Text style={styles.status}>{error ?? status}</Text>

            {listening && transcript.length > 0 && (
                <Text style={styles.interim}>{transcript}</Text>
            )}

            {processing ? (
                <ActivityIndicator size="large" color="#34C759" />
            ) : (
                <View style={styles.controls}>
                    <TouchableOpacity
                        style={[styles.button, listening ? styles.recording : null]}
                        onPress={listening ? handleStopAndSearch : handleStart}
                    >
                        <Text style={styles.buttonText}>
                            {listening ? 'Stop & Search' : 'Hold to Speak'}
                        </Text>
                    </TouchableOpacity>
                </View>
            )}

            {answer && (
                <ScrollView style={styles.resultContainer}>
                    <Text style={styles.answerTitle}>Answer:</Text>
                    <Text style={styles.answerText}>{answer}</Text>
                </ScrollView>
            )}

            <TouchableOpacity style={styles.backButton} onPress={onBack} disabled={processing}>
                <Text style={styles.backButtonText}>Back</Text>
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
        backgroundColor: '#f5f5f5',
    },
    title: {
        fontSize: 24,
        fontWeight: 'bold',
        marginBottom: 20,
        marginTop: 40,
    },
    status: {
        fontSize: 16,
        marginBottom: 20,
        color: '#666',
    },
    interim: {
        fontSize: 15,
        color: '#333',
        marginBottom: 20,
        paddingHorizontal: 10,
        fontStyle: 'italic',
    },
    controls: {
        marginBottom: 20,
    },
    button: {
        backgroundColor: '#34C759',
        paddingHorizontal: 40,
        paddingVertical: 20,
        borderRadius: 30,
        elevation: 5,
    },
    recording: {
        backgroundColor: '#FF3B30',
    },
    buttonText: {
        color: '#fff',
        fontSize: 18,
        fontWeight: '600',
    },
    resultContainer: {
        flex: 1,
        width: '100%',
        backgroundColor: '#fff',
        borderRadius: 10,
        padding: 15,
        marginBottom: 20,
    },
    answerTitle: {
        fontWeight: 'bold',
        fontSize: 18,
        marginBottom: 10,
    },
    answerText: {
        fontSize: 16,
        lineHeight: 24,
        color: '#333',
    },
    backButton: {
        padding: 10,
        marginBottom: 20,
    },
    backButtonText: {
        color: '#007AFF',
        fontSize: 16,
    },
});

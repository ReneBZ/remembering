import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert, ScrollView } from 'react-native';
import { useSpeechCapture } from '../hooks/useSpeechCapture';
import { storeMemory } from '../services/memory';

export default function MemoryIn({ onBack }: { onBack: () => void }) {
    const { transcript, listening, error, start, stopAndWait } = useSpeechCapture();
    const [processing, setProcessing] = useState(false);
    const [status, setStatus] = useState('Ready to Record');

    const handleStart = async () => {
        const ok = await start();
        if (ok) setStatus('Listening...');
    };

    const handleStopAndSave = async () => {
        setProcessing(true);
        setStatus('Finishing transcription...');
        const result = await stopAndWait();
        const text = result.transcript.trim();
        if (!text) {
            setProcessing(false);
            setStatus('Nothing captured');
            return;
        }
        try {
            setStatus('Embedding & saving...');
            await storeMemory(text, result.audioUri ?? undefined);
            Alert.alert('Success', 'Memory stored successfully!');
            onBack();
        } catch (err) {
            console.error(err);
            Alert.alert('Error', 'Failed to save memory');
            setStatus('Ready to Record');
        } finally {
            setProcessing(false);
        }
    };

    return (
        <View style={styles.container}>
            <Text style={styles.title}>Record Memory</Text>
            <Text style={styles.status}>{error ?? status}</Text>

            {transcript.length > 0 && (
                <ScrollView style={styles.transcriptBox}>
                    <Text style={styles.transcriptText}>{transcript}</Text>
                </ScrollView>
            )}

            {processing ? (
                <ActivityIndicator size="large" color="#007AFF" />
            ) : (
                <TouchableOpacity
                    style={[styles.button, listening ? styles.recording : null]}
                    onPress={listening ? handleStopAndSave : handleStart}
                >
                    <Text style={styles.buttonText}>
                        {listening ? 'Stop & Save' : 'Start Recording'}
                    </Text>
                </TouchableOpacity>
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
    },
    status: {
        fontSize: 16,
        marginBottom: 20,
        color: '#666',
    },
    transcriptBox: {
        maxHeight: 200,
        width: '100%',
        backgroundColor: '#fff',
        borderRadius: 10,
        padding: 15,
        marginBottom: 30,
    },
    transcriptText: {
        fontSize: 16,
        lineHeight: 24,
        color: '#333',
    },
    button: {
        backgroundColor: '#007AFF',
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
    backButton: {
        marginTop: 20,
        padding: 10,
    },
    backButtonText: {
        color: '#007AFF',
        fontSize: 16,
    },
});

import React, { useState, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { Audio } from 'expo-av';
import * as Crypto from 'expo-crypto';
import { startRecording, stopRecording } from '../services/audio';
import { MockSTT, MockEmbeddings } from '../services/ai';
import { insertMemory, insertVector } from '../db';

export default function MemoryIn({ onBack }: { onBack: () => void }) {
    const [recording, setRecording] = useState<Audio.Recording | null>(null);
    const [processing, setProcessing] = useState(false);
    const [status, setStatus] = useState('Ready to Record');

    const handleStartRecording = async () => {
        setStatus('Recording...');
        const rec = await startRecording();
        if (rec) setRecording(rec);
    };

    const handleStopAndSave = async () => {
        if (!recording) return;

        try {
            setStatus('Processing...');
            setProcessing(true);
            const uri = await stopRecording(recording);
            setRecording(null);

            if (!uri) {
                Alert.alert('Error', 'Failed to get audio URI');
                setProcessing(false);
                return;
            }

            // 1. Transcribe
            setStatus('Transcribing...');
            const text = await MockSTT.transcribe(uri);

            // 2. Embed
            setStatus('Embedding...');
            const vector = await MockEmbeddings.embed(text);

            // 3. Save
            setStatus('Saving...');
            const id = Crypto.randomUUID();
            await insertMemory(id, text, { type: 'voice_memory' });
            await insertVector(id, vector);

            Alert.alert('Success', 'Memory stored successfully!');
            onBack();
        } catch (error) {
            console.error(error);
            Alert.alert('Error', 'Failed to save memory');
        } finally {
            setProcessing(false);
            setStatus('Ready');
        }
    };

    return (
        <View style={styles.container}>
            <Text style={styles.title}>Record Memory</Text>
            <Text style={styles.status}>{status}</Text>

            {processing ? (
                <ActivityIndicator size="large" color="#0000ff" />
            ) : (
                <TouchableOpacity
                    style={[styles.button, recording ? styles.recording : null]}
                    onPress={recording ? handleStopAndSave : handleStartRecording}
                >
                    <Text style={styles.buttonText}>
                        {recording ? 'Stop & Save' : 'Start Recording'}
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
        marginBottom: 40,
        color: '#666',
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

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, ScrollView, Alert } from 'react-native';
import { Audio } from 'expo-av';
import { startRecording, stopRecording } from '../services/audio';
import { MockSTT, MockEmbeddings, MockLLM, cosineSimilarity } from '../services/ai';
import { getAllVectors, getAllMemories } from '../db';

export default function MemoryOut({ onBack }: { onBack: () => void }) {
    const [recording, setRecording] = useState<Audio.Recording | null>(null);
    const [processing, setProcessing] = useState(false);
    const [status, setStatus] = useState('Ask a Question');
    const [answer, setAnswer] = useState<string | null>(null);

    const handleStartRecording = async () => {
        setAnswer(null);
        setStatus('Listening...');
        const rec = await startRecording();
        if (rec) setRecording(rec);
    };

    const handleStopAndSearch = async () => {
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

            // 1. Transcribe Question
            setStatus('Transcribing...');
            const question = await MockSTT.transcribe(uri);

            // 2. Embed Question
            setStatus('Embedding...');
            const queryVector = await MockEmbeddings.embed(question);

            // 3. Search
            setStatus('Searching Memories...');
            const vectors = await getAllVectors();
            const memories = await getAllMemories();

            // Simple linear search for MVP
            const scored = vectors.map(v => ({
                memoryId: v.memoryId,
                score: cosineSimilarity(queryVector, v.vector)
            })).sort((a, b) => b.score - a.score);

            const topK = scored.slice(0, 3);
            const relevantMemories = topK.map(k => memories.find(m => m.id === k.memoryId)).filter(Boolean);

            // 4. Generate Answer
            setStatus('Thinking...');
            const context = relevantMemories.map(m => m?.content).join('\n');
            const prompt = `Context:\n${context}\n\nQuestion: ${question}`;
            const generatedAnswer = await MockLLM.generateAnswer(prompt);

            setAnswer(generatedAnswer);
            setStatus('Done');

        } catch (error) {
            console.error(error);
            Alert.alert('Error', 'Failed to retrieve memory');
        } finally {
            setProcessing(false);
        }
    };

    return (
        <View style={styles.container}>
            <Text style={styles.title}>Ask Remembering</Text>
            <Text style={styles.status}>{status}</Text>

            {processing ? (
                <ActivityIndicator size="large" color="#0000ff" />
            ) : (
                <View style={styles.controls}>
                    <TouchableOpacity
                        style={[styles.button, recording ? styles.recording : null]}
                        onPress={recording ? handleStopAndSearch : handleStartRecording}
                    >
                        <Text style={styles.buttonText}>
                            {recording ? 'Stop & Search' : 'Hold to Speak'}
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

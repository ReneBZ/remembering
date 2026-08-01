import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { AudioPlayer, createAudioPlayer } from 'expo-audio';
import { getAllMemories, Memory } from '../db';
import { MemoryMetadata } from '../services/memory';

const parseMetadata = (raw: string): MemoryMetadata => {
    try {
        return JSON.parse(raw) as MemoryMetadata;
    } catch {
        return { type: 'voice_memory' };
    }
};

export default function MemoryList({ onBack }: { onBack: () => void }) {
    const [memories, setMemories] = useState<Memory[]>([]);
    const playerRef = useRef<AudioPlayer | null>(null);

    useEffect(() => {
        getAllMemories().then(setMemories).catch(err => console.error(err));
        return () => {
            playerRef.current?.remove();
        };
    }, []);

    const playAudio = (uri: string) => {
        playerRef.current?.remove();
        const player = createAudioPlayer({ uri });
        playerRef.current = player;
        player.play();
    };

    return (
        <View style={styles.container}>
            <Text style={styles.title}>All Memories</Text>

            <FlatList
                data={memories}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => {
                    const meta = parseMetadata(item.metadata);
                    return (
                        <View style={styles.card}>
                            <View style={styles.cardHeader}>
                                <Text style={styles.date}>
                                    {new Date(item.createdAt).toLocaleString()}
                                </Text>
                                {meta.audioUri && (
                                    <TouchableOpacity onPress={() => playAudio(meta.audioUri!)}>
                                        <Text style={styles.playButton}>▶︎ Audio</Text>
                                    </TouchableOpacity>
                                )}
                            </View>
                            {meta.summary && <Text style={styles.summary}>{meta.summary}</Text>}
                            <Text style={styles.content}>{item.content}</Text>
                            {meta.topics && meta.topics.length > 0 && (
                                <Text style={styles.topics}>{meta.topics.join(' · ')}</Text>
                            )}
                        </View>
                    );
                }}
                contentContainerStyle={styles.list}
            />

            <TouchableOpacity style={styles.backButton} onPress={onBack}>
                <Text style={styles.backButtonText}>Back</Text>
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        padding: 20,
        backgroundColor: '#f5f5f5',
        paddingTop: 50,
    },
    title: {
        fontSize: 24,
        fontWeight: 'bold',
        marginBottom: 20,
        textAlign: 'center',
    },
    list: {
        paddingBottom: 20,
    },
    card: {
        backgroundColor: '#fff',
        padding: 15,
        borderRadius: 10,
        marginBottom: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
        elevation: 2,
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 5,
    },
    date: {
        fontSize: 12,
        color: '#999',
    },
    playButton: {
        fontSize: 13,
        color: '#007AFF',
        fontWeight: '600',
    },
    summary: {
        fontSize: 14,
        color: '#555',
        fontStyle: 'italic',
        marginBottom: 5,
    },
    content: {
        fontSize: 16,
        color: '#333',
    },
    topics: {
        fontSize: 12,
        color: '#5856D6',
        marginTop: 6,
    },
    backButton: {
        padding: 15,
        alignItems: 'center',
    },
    backButtonText: {
        color: '#007AFF',
        fontSize: 16,
    },
});

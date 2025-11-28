import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { getAllMemories, Memory } from '../db';

export default function MemoryList({ onBack }: { onBack: () => void }) {
    const [memories, setMemories] = useState<Memory[]>([]);

    useEffect(() => {
        loadMemories();
    }, []);

    const loadMemories = async () => {
        const data = await getAllMemories();
        setMemories(data);
    };

    return (
        <View style={styles.container}>
            <Text style={styles.title}>All Memories</Text>

            <FlatList
                data={memories}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => (
                    <View style={styles.card}>
                        <Text style={styles.date}>{new Date(item.createdAt).toLocaleString()}</Text>
                        <Text style={styles.content}>{item.content}</Text>
                    </View>
                )}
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
    date: {
        fontSize: 12,
        color: '#999',
        marginBottom: 5,
    },
    content: {
        fontSize: 16,
        color: '#333',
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

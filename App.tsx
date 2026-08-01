import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, SafeAreaView } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { initDb } from './src/db';
import { ensureIndexUpToDate } from './src/services/memory';
import MemoryIn from './src/screens/MemoryIn';
import MemoryOut from './src/screens/MemoryOut';
import MemoryList from './src/screens/MemoryList';

type Screen = 'Home' | 'MemoryIn' | 'MemoryOut' | 'MemoryList';

export default function App() {
    const [currentScreen, setCurrentScreen] = useState<Screen>('Home');

    useEffect(() => {
        initDb()
            // Background backfill: re-embeds memories when the embedding model
            // changed (or after the v1 schema migration dropped mock vectors).
            .then(() => ensureIndexUpToDate())
            .catch(err => console.error('Failed to initialize database', err));
    }, []);

    const renderScreen = () => {
        switch (currentScreen) {
            case 'MemoryIn':
                return <MemoryIn onBack={() => setCurrentScreen('Home')} />;
            case 'MemoryOut':
                return <MemoryOut onBack={() => setCurrentScreen('Home')} />;
            case 'MemoryList':
                return <MemoryList onBack={() => setCurrentScreen('Home')} />;
            default:
                return (
                    <View style={styles.container}>
                        <Text style={styles.title}>Remembering</Text>
                        <Text style={styles.subtitle}>Your Personal AI Memory</Text>

                        <View style={styles.buttonContainer}>
                            <TouchableOpacity
                                style={[styles.button, styles.inButton]}
                                onPress={() => setCurrentScreen('MemoryIn')}
                            >
                                <Text style={styles.buttonText}>Memory In</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.button, styles.outButton]}
                                onPress={() => setCurrentScreen('MemoryOut')}
                            >
                                <Text style={styles.buttonText}>Memory Out</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.button, styles.listButton]}
                                onPress={() => setCurrentScreen('MemoryList')}
                            >
                                <Text style={styles.buttonText}>View All</Text>
                            </TouchableOpacity>
                        </View>
                        <StatusBar style="auto" />
                    </View>
                );
        }
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            {renderScreen()}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#f5f5f5',
    },
    container: {
        flex: 1,
        backgroundColor: '#f5f5f5',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
    },
    title: {
        fontSize: 36,
        fontWeight: 'bold',
        color: '#333',
        marginBottom: 10,
    },
    subtitle: {
        fontSize: 18,
        color: '#666',
        marginBottom: 50,
    },
    buttonContainer: {
        width: '100%',
        gap: 20,
    },
    button: {
        padding: 20,
        borderRadius: 15,
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
    },
    inButton: {
        backgroundColor: '#007AFF',
    },
    outButton: {
        backgroundColor: '#34C759',
    },
    listButton: {
        backgroundColor: '#5856D6',
    },
    buttonText: {
        color: '#fff',
        fontSize: 20,
        fontWeight: '600',
    },
});

import { Audio } from 'expo-av';

export const startRecording = async (): Promise<Audio.Recording | null> => {
    try {
        const permission = await Audio.requestPermissionsAsync();
        if (permission.status !== 'granted') {
            console.warn('Audio permission not granted');
            return null;
        }

        await Audio.setAudioModeAsync({
            allowsRecordingIOS: true,
            playsInSilentModeIOS: true,
        });

        const { recording } = await Audio.Recording.createAsync(
            Audio.RecordingOptionsPresets.HIGH_QUALITY
        );
        return recording;
    } catch (err) {
        console.error('Failed to start recording', err);
        return null;
    }
};

export const stopRecording = async (recording: Audio.Recording): Promise<string | null> => {
    try {
        await recording.stopAndUnloadAsync();
        const uri = recording.getURI();
        return uri;
    } catch (err) {
        console.error('Failed to stop recording', err);
        return null;
    }
};

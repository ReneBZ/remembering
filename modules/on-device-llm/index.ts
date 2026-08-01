import { requireOptionalNativeModule } from 'expo-modules-core';

interface OnDeviceLlmNativeModule {
    // True when the system model is downloaded and ready to answer.
    isAvailable(): Promise<boolean>;
    // Single-turn generation with a system instruction and a user prompt.
    generate(instructions: string, prompt: string): Promise<string>;
}

// Null in Expo Go or on platforms without the native module built in.
const native = requireOptionalNativeModule<OnDeviceLlmNativeModule>('OnDeviceLlm');

export const isOnDeviceLlmAvailable = async (): Promise<boolean> => {
    if (!native) return false;
    try {
        return await native.isAvailable();
    } catch {
        return false;
    }
};

export const generateOnDevice = (instructions: string, prompt: string): Promise<string> => {
    if (!native) throw new Error('OnDeviceLlm native module is not installed');
    return native.generate(instructions, prompt);
};

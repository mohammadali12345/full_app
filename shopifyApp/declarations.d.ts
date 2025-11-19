declare module 'react-native-snap-carousel';
declare module '@react-navigation/native';

// Temporary workaround for TypeScript module resolution issues
// These packages have proper types, but TypeScript server may need a restart
declare module 'expo-linear-gradient' {
    export * from 'expo-linear-gradient/build/LinearGradient';
}

declare module 'expo-font' {
    export * from 'expo-font/build/index';
}

declare module 'expo-splash-screen' {
    export * from 'expo-splash-screen/build/index';
}
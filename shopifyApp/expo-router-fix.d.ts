// Fix for expo-router module resolution
// The root index.d.ts only contains references, not exports
declare module 'expo-router' {
    export * from 'expo-router/build/index';
}


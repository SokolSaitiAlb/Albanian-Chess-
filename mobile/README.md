# Shah Shqip Mobile

React Native + Expo + TypeScript application for Android and iOS.

## Requirements

- Node.js 22.13 or newer (Expo SDK 58 toolchain).
- npm.
- Android Studio + Android SDK for local Android builds.
- Xcode on macOS for local iOS builds.

## Install and run

```bash
cd mobile
npm install
npx expo install --fix
npx expo start
```

Run on Android:

```bash
npx expo run:android
```

Run on iOS (macOS only):

```bash
npx expo run:ios
```

Validate:

```bash
npx expo-doctor
npm run typecheck
```

## Current migration slice

- Expo SDK 58 stable baseline.
- React Native application shell.
- Typed chess domain adapter backed by chess.js.
- Legal move selection, promotion choice, undo, restart and move history.
- The original Vite application remains in the repository as a visual reference.

## Not migrated yet

- Three.js native rendering through Expo GL.
- Original 3D scene, lighting, board geometry and camera controls.
- Final six historical GLB piece models and fortress environment.
- Stockfish WASM / worker integration.
- Persistent saved games and settings.
- Native lifecycle, context-loss and real-device performance handling.

Do not treat the current mobile board as the final visual product. It is a functional native gameplay foundation while the 3D renderer is migrated.

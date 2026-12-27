# Expo / React Native Migration

**Status:** In progress  
**Target branch:** `migration/expo-react-native`  
**Baseline:** `main` at `7435822715fb4deb85aee52b89043df666a645cc`

## Migration strategy

Keep the existing Vite application intact as a browser prototype and visual reference. Build the native application under `mobile/` to avoid a destructive rewrite and to allow feature-by-feature parity checks.

## Audit findings

- The current repository is a React + TypeScript + Vite web prototype.
- The existing Three.js scene creates a procedural 8×8 board and 32 placeholder pieces.
- Current square picking only highlights a square; chess gameplay is not connected.
- chess.js is listed in the web package dependencies but is not integrated into the current App.
- Stockfish, persistence, final GLB assets, and Android packaging are not implemented.
- The current web app has a basic Vitest smoke test and GitHub Actions type-check/test/build workflow.

## Target mobile stack

| Layer | Target |
|---|---|
| App runtime | Expo SDK 58 stable |
| UI | React Native + TypeScript |
| Navigation | To be selected after screen inventory |
| Chess domain | chess.js |
| 3D renderer | Three.js through Expo GL |
| Native graphics context | expo-gl (compatibility to be verified) |
| Persistence | expo-sqlite (schema and repository design pending) |
| AI | Stockfish WASM; execution model must be validated on native |
| Tests | Domain unit tests + device integration tests |

SDK 59 is in beta as of this migration baseline; use the latest stable SDK 58 line rather than adopting a beta SDK for the first native foundation.

## Implemented in the first migration slice

- Added a dedicated Expo app under `mobile/`.
- Added a typed chess service around chess.js.
- Added native 2D chess interaction with legal move highlighting.
- Added promotion selection, undo, restart, and move history.
- Preserved the original web app unchanged.

## Phase status (2026-12-27)

### M1 — Foundation stabilization
- [x] Expo Doctor: latest completed run passed all 20 checks.
- [x] Mobile TypeScript check: passed in CI before the native renderer was added.
- [x] Web type-check, tests and production build: passed in CI.
- [x] Add native chess-domain tests for initial legal moves, selected-square moves, move application, illegal moves, all promotions and checkmate; run with Node's built-in test runner.
- [x] Expo SDK 58-compatible GL package selected (`expo-gl ~58.0.4`).
- [ ] Commit `mobile/package-lock.json`; dependency installation currently uses `npm install`, not reproducible `npm ci`.
- [ ] Android native build and launch verification.
- [ ] iOS simulator/device build verification on macOS.

The current renderer commit has fresh Mobile CI and web CI runs queued. Do not treat those checks as passed until their run conclusions are available.

### M2 — Three.js native renderer
- [x] Add SDK-matched `expo-gl ~58.0.4`.
- [x] Add a native Three.js renderer adapter and isolate the SDK 58 WebGL2 `instanceof` workaround to the synchronous renderer constructor.
- [x] Add a native 8×8 board, lighting, procedural placeholder pieces, square raycasting, legal-target highlights and FEN-driven piece placement.
- [x] Add initial orbit, pinch zoom and two-finger pan gesture handling (M3 remains subject to dedicated interaction QA).
- [x] Stop the render loop on app background and remount GLView on foreground to request a fresh context.
- [ ] Latest CI run for the current branch head (including chess-domain tests, TypeScript and Expo Doctor). Earlier renderer commit `54bed3a` passed mobile CI before the test runner was added.
- [ ] Android physical-device rendering, GPU lifecycle and performance verification.
- [ ] iOS simulator/device verification.
- [ ] Validate visual parity with the original cinematic scene; current pieces remain procedural placeholders, not the six final historical GLB assets.

**Compatibility note:** Expo GL 58.0.4 has a documented WebGL2 `instanceof WebGLRenderingContext` interaction with Three.js r163+. The adapter uses a narrowly scoped constructor workaround; it does not modify Three.js or keep a global override after construction. Re-evaluate and remove it once the upstream Expo fix is included in the selected stable SDK.

### M4 — Game and persistence
- Extract game session state and typed controller.
- Add versioned local persistence with expo-sqlite.
- Test interrupted-game restore and database migrations.

### M5 — Offline AI
- Evaluate a native-compatible Stockfish build and its GPL-3.0 obligations.
- Select a worker/native execution strategy that does not block rendering.
- Validate every engine move through chess.js.
- Test fully offline on physical Android devices.

### M6 — Historical assets and release QA
- Archive source concept art and record provenance/usage rights.
- Produce six role models and two material variants in GLB.
- Add asset manifest and offline loading.
- Complete Android/iOS QA, accessibility, performance and license audits.

## Acceptance gates

No migration phase is complete based on file creation alone. Each phase requires dependency installation, static checks, automated tests where applicable, and device verification for native behavior.

## Native 3D compatibility risk discovered during M2 planning

The SDK 58 GLView documentation recommends `expo-gl ~58.0.4` and supports Android/iOS. However, Expo's upstream issue #51543 documents a Three.js incompatibility: Expo GL WebGL2 contexts can satisfy `instanceof WebGLRenderingContext`, while Three.js r163+ rejects that check as WebGL 1. Expo maintainers reproduced it on Android and iOS; the upstream fix is recorded in the SDK 59 changelog.

**Decision:** do not assume that installing `expo-gl` makes the existing Three.js r180 renderer work on SDK 58. Before porting the complete scene, create a minimal native rendering spike and validate the renderer-construction workaround or a compatible Expo renderer adapter on both Android and iOS. Keep any workaround isolated in one adapter, document why it exists, and remove it when the SDK 58-compatible fix is available. No global prototype patch should be introduced without a focused test.

The spike must verify:
- GL context creation and Three.js renderer initialization.
- A lit test mesh, resize, touch-driven camera movement, and square raycasting.
- Animation loop cancellation and resource disposal on background/unmount.
- Context recreation after app resume.
- Android physical-device and iOS simulator/device behavior.

This is a known integration risk, not evidence that the native 3D renderer has already passed.

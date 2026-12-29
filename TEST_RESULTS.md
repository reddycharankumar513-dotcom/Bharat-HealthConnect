# Bharat HealthConnect — Verified Test Results (`TEST_RESULTS.md`)

**Execution Date:** 2026-12-29 · **Branch:** `fix/firebase-8d343-repair`

| Suite | Command | Observed Result |
|---|---|---|
| **Backend Build** | `npm --prefix server run build` | **PASS** (`0` TypeScript errors) |
| **Backend Suites (`firebaseAdmin`, `integration`, `phase2`, `government`, `advancedRural`)** | `npm --prefix server test` | **PASS** (`74 / 74` tests passed, `0` failed, `0` skipped, `19.8s`) |
| **Frontend Unit & E2E HTTP Suite** | `npm run test:unit` | **PASS** (`2` files, `7 / 7` tests passed, `1.69s`) |
| **Frontend / Workspace Lint** | `npm run lint` (`oxlint`) | **PASS** (`0` errors, `465` pre-existing warnings across `347` files) |
| **Frontend TypeScript + Vite Build** | `npm run build` | **PASS** (`3,151` modules compiled, `0` errors) |
| **Mobile Expo Diagnostics** | `npx expo-doctor` (`mobile/`) | **PASS** (`18 / 18` checks passed, no issues detected) |
| **Mobile TypeScript** | `npm --prefix mobile run typecheck` | **PASS** (`0` errors) |
| **Mobile ESLint** | `npm --prefix mobile run lint` | **PASS** (`0` errors, `4` pre-existing warnings) |
| **Mobile Jest + RTL** | `npm --prefix mobile test -- --runInBand` | **PASS** (`4 / 4` suites, `16 / 16` tests passed) |

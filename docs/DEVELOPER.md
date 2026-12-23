# ContinueLater — Developer Guide & Extension Packaging

## 1. Development Setup

```bash
# 1. Clone repository
git clone https://github.com/KVLNK12305/ContinueLater.git
cd ContinueLater

# 2. Install dependencies
pnpm install

# 3. Build for a browser
pnpm run build:chrome    # or: pnpm run build:firefox

# 4. Load unpacked
# Chrome:  chrome://extensions -> Developer mode -> Load unpacked -> select 'dist'
# Firefox: about:debugging#/runtime/this-firefox -> Load Temporary Add-on -> dist/manifest.json
```

---

## 2. Testing Framework

Tests use **Vitest** with **JSDOM**:

```bash
pnpm test           # run once
pnpm run test:watch # watch mode
npx tsc --noEmit    # type check
```

The suite includes integration tests that load the real content script into JSDOM (`tests/content-navigation.test.ts`) and drive `TabTracker` and the background commands against an in-memory `localStorage` (`tests/tab-tracker.test.ts`, `tests/commands.test.ts`). Outside an extension, the stores fall back to `localStorage` and `sendCommand` runs the command handler in-page.

---

## 3. Chrome Web Store Packaging Guide

1. Ensure TypeScript compilation and production bundle build cleanly:
   ```bash
   pnpm test && pnpm run build:chrome
   ```
2. Create distribution ZIP:
   ```bash
   pnpm run package
   ```
3. Upload `continue-later-chrome.zip` to the [Chrome Developer Dashboard](https://chrome.google.com/webstore/developer/dashboard), and `continue-later-firefox.zip` to [addons.mozilla.org](https://addons.mozilla.org/developers/).

---

## 4. Design Guidelines

- Color, radius and font tokens live in `src/styles/tokens.css`, with one block per theme (`retro`, `light`, `dark`, and `system`, which follows the OS setting) selected by `data-theme` on `<html>`.
- Use the `--nm-*` variables (`var(--nm-accent)`, `var(--nm-text-primary)`, `var(--nm-radius-md)`, …) rather than hard-coded colors.
- Shared component classes (`nm-card`, `nm-btn`, `nm-chip`, `nm-input`) are in `src/styles/global.css`.

## 5. Data rules

- Extension pages must not write items or stats themselves: send a command with `sendCommand()` (`src/utils/commands-client.ts`). See `docs/ARCHITECTURE.md`.
- Identify items by `canonicalUrl()` / `safeUrlId()`, never by the raw URL.

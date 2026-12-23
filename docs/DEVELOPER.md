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

The popup is a reading desk: warm paper neutrals, hairline borders, flat surfaces, and one ribbon-red accent kept for the primary action, the current tab and the "stopped here" marker.

- **Tokens** live in `src/styles/tokens.css`. The `theme` setting picks a block via `data-theme` on `<html>`: `retro` is **Paper** (the default), `light` is a neutral grey, `dark` is a warm near-black, and `system` follows the OS (Paper or Dark).
  - Surfaces: `--bg`, `--surface`, `--raised`. Hairlines: `--line`, `--line-strong`.
  - Text roles: `--text`, `--text-2` (secondary), `--text-3` (muted). Don't add more.
  - Accent: `--accent`, `--accent-hover`, `--on-accent` (text on it), `--accent-text` (accent used as text).
  - Status: `--good`, `--warn`, `--bad`, for meaning only.
  - Shape and motion: `--r-sm/md/lg/xl`, a single easing `--ease`, and `--t-fast/med/slow`.
  - Fonts are system stacks (`--font-ui`, `--font-mono`). Nothing is downloaded.
- **Component classes** are in `src/styles/global.css` (`btn`, `btn-primary`, `icon-btn`, `input`, `chip`, `seg`, `switch`, `panel`, `row`, `menu`, `dialog`, `toast`, …). Components use these classes, not inline styles. The only inline style is a CSS variable carrying a value (`--p` for the marker, `--f` for a bar).
- **Signature:** `ResumeMarker` shows where the user stopped: a thin track, an accent notch, and the resume point in the item's own units (`11:23 / 18:40`, `p. 12 / 40`, `34%`). Use it wherever an item's progress is shown, and only there.
- **Type:** weights 400–600, sentence case, no italics, `tabular-nums` (or `.mono`) for figures.
- **Spacing:** a 4px grid. Page edges 16px, panels 16px, rows 8px.
- **Copy:** short, specific, no exclamation marks, no trailing periods on labels.
- **Motion:** transition named properties only (never `all`); one entrance per page (`.enter`); nothing loops.
- **Contrast** is tested: `tests/contrast.test.ts` checks every theme's text and accent pairs against 4.5:1 (7:1 for body text). Run it after changing a color.
- **Keyboard:** rows are buttons (Enter resumes; ↑/↓ move between them; Delete deletes, with undo). Row menus support arrow keys and Esc. `/` focuses search. `Ctrl+1…5` switches sections.
- **Lint:** `pnpm run lint` (ESLint with typescript-eslint and the React hooks rules).

## 5. Data rules

- Extension pages must not write items or stats themselves: send a command with `sendCommand()` (`src/utils/commands-client.ts`). See `docs/ARCHITECTURE.md`.
- Identify items by `canonicalUrl()` / `safeUrlId()`, never by the raw URL.

# ContinueLater

> A privacy-first, cross-browser extension (Chrome & Firefox, Manifest V3) that remembers where you left off across YouTube videos, articles, GitHub repos, and docs — so unfinished learning doesn't turn into a bookmark graveyard.

[![Manifest V3](https://img.shields.io/badge/Manifest-V3-brightgreen)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![Firefox & Chrome](https://img.shields.io/badge/Browsers-Chrome%20%7C%20Firefox-orange)](https://github.com/KVLNK12305/ContinueLater/releases)
[![React 18](https://img.shields.io/badge/React-18.2-blue)](https://react.dev/)
[![TypeScript 5](https://img.shields.io/badge/TypeScript-5.3-blue)](https://www.typescriptlang.org/)
[![Vite 5](https://img.shields.io/badge/Vite-5.1-purple)](https://vitejs.dev/)
[![Offline First](https://img.shields.io/badge/Storage-100%25%20Offline-orange)](#-privacy--local-first)

---

### Why ContinueLater?

Traditional bookmarks and "read later" queues only save a URL — you lose context, forget *where* you stopped, and never reopen them. Browser history buries everything under noise.

**ContinueLater** stays quiet until you're engaged in real learning content, saves your timestamp or scroll depth automatically, and lets you resume in one click from the popup, persistent Side Panel, or scheduled reminder.

---

### Features

- **Exact-Point Resume**: Remembers YouTube timestamps, article scroll percentages, and Google Docs scroll position, with a non-intrusive in-page Resume HUD. PDF page numbers are tracked in PDF.js viewers hosted on websites (browsers' built-in PDF viewers don't allow extensions).
- **Scoped Platform Capture + Opt-In Everywhere**: Runs automatically only on curated learning sites (`YouTube`, `GitHub`, `Substack`, `Medium`, `Dev.to`, `Hashnode`, `Wikipedia`, `Google Docs`). Save any other page manually with one click (`Save Tab`) or opt in to site-wide capture from Settings.
- **Focus Planner & Stacks**: Filter your queue by how much time you have (`< 15 min`, `15–30 min`, `30+ min`), browse grouped source stacks, or copy a Notion/Obsidian-ready Markdown digest.
- **Zero-Backend Reminders & Calendar**: Schedule browser notifications (`Tomorrow`, `After Lunch`, `This Evening`, custom time) or export sessions to Google Calendar / `mailto:` with zero API keys.
- **Popup + Persistent Side Panel**: Use the compact `Ctrl+Shift+L` / `Cmd+Shift+L` popup or keep your queue open in Chrome's Side Panel / Firefox Sidebar.
- **Progression & themes**: Standardized XP levels, Elo-style Continuous Learning Rating, 12 achievements, unlockable gameplay perks (`Flow Surge`, `Streak Shield`), and Paper, Light and warm Dark themes, all contrast-tested to WCAG AA.

---

### Privacy & Local-First

- **100% Local Storage**: Sessions, settings, and stats stay in `chrome.storage.local` and `chrome.storage.session`.
- **No Tracking**: No analytics, no accounts, no remote fonts, and no third-party favicon services. The only network requests the UI makes are thumbnails and icons loaded from the sites you saved (e.g. `img.youtube.com`, `opengraph.githubassets.com`).
- **Minimal Permissions by Default**: Uses scoped site matching plus `activeTab` + optional host permissions.

---

### Trying it out locally

#### Prerequisites
- Node.js 18+
- `pnpm` or `npm`

#### 1. Setup & Build
```bash
git clone https://github.com/KVLNK12305/ContinueLater.git
cd ContinueLater
npm install
npm run package
```

This builds dedicated packages:
- `continue-later-chrome.zip` (Chrome MV3 `service_worker` + `side_panel`)
- `continue-later-firefox.zip` (Firefox MV3 `background.scripts` + `sidebar_action`)

#### 2. Load into Chrome
1. Open `chrome://extensions/` and enable **Developer mode**.
2. Run `npm run build:chrome` and click **Load unpacked** → select `dist/`.

#### 3. Load into Firefox
1. Open `about:debugging#/runtime/this-firefox`.
2. Run `npm run build:firefox`, click **Load Temporary Add-on...**, and select `dist/manifest.json`.

---

### Commands

```bash
npm run dev            # Start Vite dev server
npm test               # Run Vitest unit test suite
npm run build:chrome   # Type-check & build Chrome bundle
npm run build:firefox  # Type-check & build Firefox bundle
npm run lint           # ESLint
npm run lint:addon     # Validate Firefox dist/ with addons-linter
npm run package        # Build & zip both Chrome and Firefox packages
```

---

### 📂 Project Structure

```
src/
├── background/                    # Service worker, alarms & notifications
│   ├── service-worker.ts
│   ├── commands.ts                # All item/stat changes requested by the UI
│   ├── tab-tracker.ts
│   ├── alarm-manager.ts
│   └── notification-manager.ts
├── content/                       # Content scripts for tracking progress
│   ├── content-script.ts
│   ├── observer.ts                # Scroll, video, idle and active-time tracking
│   ├── navigation.ts              # SPA navigation detection
│   ├── snapshot.ts
│   └── detector.ts
├── parsers/                       # Platform-specific metadata extractors
│   ├── youtube.ts
│   ├── github.ts
│   ├── substack.ts
│   ├── medium.ts
│   ├── devto.ts
│   ├── wikipedia.ts
│   ├── pdf.ts
│   └── generic.ts
├── storage/                       # Chrome local storage handlers
│   ├── learning-store.ts
│   ├── settings-store.ts
│   ├── stats-store.ts
│   └── migration.ts
├── popup/                         # React UI dashboard
│   ├── pages/                     # Dashboard, Timeline, Insights, Settings
│   └── App.tsx
├── components/                    # Reusable UI elements (cards, rings, modals)
└── utils/                         # URL canonicalization, resume links, levels, badges
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how tracking, storage and progression work.

---

### 🔮 Ideas to explore next

Some fun experiments I'd like to try next as I keep learning:
- Experimenting with local, on-device AI (Chrome built-in AI / Prompt API) for automatic session recaps.
- Grouping related research tabs into focused study playlists.
- Smarter topic tagging based on page content.

---

### 📄 License

MIT. Built for learning and shared for fun!

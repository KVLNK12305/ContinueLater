# ContinueLater — Architecture

ContinueLater is an offline-first Manifest V3 extension for Chrome and Firefox, built with React 18, TypeScript and Vite (`@crxjs/vite-plugin`). All data stays in `chrome.storage`.

## 1. Components and data flow

```
 Web page (content script)                Background (service worker / event page)
 ┌──────────────────────────┐  progress   ┌─────────────────────────────────────────┐
 │ PageObserver             │ ──────────▶ │ TabTracker ─┐                           │
 │  scroll · <video> · idle │             │             │  one queue               │
 │  · active seconds        │  URL_CHANGED│ commands  ──┤  (runExclusive)          │
 │ watchUrlChanges (SPA)    │ ◀────────── │ alarms    ──┘      │                    │
 │ parser registry          │             │                    ▼                    │
 └──────────────────────────┘             │  LearningStore · StatsStore             │
                                          └────────────────────┬────────────────────┘
 Popup / Side panel (React)     COMMAND                        │ chrome.storage.local
 ┌──────────────────────────┐ ──────────▶ background           │
 │ reads storage directly   │ ◀─────────── storage.onChanged ──┘
 └──────────────────────────┘
```

- **The background is the only writer of items and stats.** The popup and side panel read storage directly, but every change (resume, complete, delete, schedule, import, clear) is sent as a `COMMAND` message (`src/background/commands.ts`, client in `src/utils/commands-client.ts`). Commands, progress reports, tab-close handling and reminder alarms all run one at a time in `TabTracker.runExclusive`, so no read-modify-write can overwrite another. Commands are only accepted from extension pages, never from a tab.
- **The popup never does work after opening a tab**: opening a tab closes the popup and kills its scripts, so `RESUME_ITEM` opens the tab from the background.
- **Settings** are written only by the Settings page (`SettingsStore`) and read everywhere.

## 2. Item identity

An item is identified by the canonical form of its URL (`src/utils/url.ts`):

- YouTube: only the video id (`watch?v=`, `youtu.be/`, `m.`, `/shorts/` and `&t=`, `&list=`, `&pp=` all collapse to `https://www.youtube.com/watch?v=<id>`).
- Everywhere: the `#fragment`, trailing slashes, `utm_*` and other click-tracking parameters are dropped, plus Medium and Substack attribution parameters; the remaining query parameters are sorted.

`safeUrlId()` hashes that canonical URL. Resume links (`&t=…`, `#cl-resume=…`) therefore update the item they came from instead of creating a duplicate. When a save matches an existing item, its stored id is kept, because reminder alarms are named `reminder_<id>`.

## 3. Parsers

Each site parser implements `LearningSource` (`src/parsers/types.ts`): `detect(url)`, `parse(document, url, observerState)` and a default completion threshold. `getParserForUrl()` tries YouTube → Google Search → Substack → Medium → GitHub → Dev.to → Hashnode → Wikipedia → Google Docs → PDF, then falls back to the generic parser. If a site parser throws or returns no title, the registry falls back to the generic parser.

Content scripts run on the curated sites listed in `manifest.json`. Capturing on any site is opt-in: it requests the optional host permissions and registers the same script dynamically. Browsers' built-in PDF viewers don't allow extension scripts, so PDF page tracking only works in PDF.js viewers hosted on websites.

## 4. Tracking a session

1. **Active time.** `PageObserver` counts a second as active when the page is visible and the user either interacted within the idle timeout or a `<video>` is playing. The content script reports this count, never wall-clock time, so a tab left open in the background earns nothing.
2. **Engagement.** A page becomes an item only after 15 active seconds, 5% progress, or 5 seconds with 2% progress (`meetsEngagementThreshold`), or when saved manually.
3. **Reports.** Progress is sent 1.2 s after a session starts, after every 20 active seconds, when the tab is hidden, and on unload.
4. **SPA navigation.** Content scripts run in an isolated world and can't hook the page's `history.pushState`, so `watchUrlChanges` listens to the Navigation API (`currententrychange`), YouTube's `yt-navigate-start`/`yt-navigate-finish`, and `popstate`. It also polls every 2 s, and the background forwards `tabs.onUpdated` URL changes. A URL change that keeps the same canonical URL (hash, `&t=`) keeps the session.
5. **The last report for a page** is built from the last observer state and parse recorded while that page was still showing (`pinToPreviousPage`). By the time a navigation is noticed, the DOM, and on YouTube the reused `<video>`, already belong to the next page.
6. **Status.** Reaching the completion threshold marks an item `completed`, permanently. `snoozed` (pending reminder), `dismissed` and `active` (resumed and open right now) survive progress reports. `active` returns to `unfinished` when its tab closes or the browser restarts.

## 5. Stats and progression

`StatsStore` builds new stats with two functions that change nothing else (`applyActivity`, `applyActiveTime`) and writes through a queue.

- Minutes and their XP (2 per minute) come only from measured active seconds.
- A finish gives 50 XP once per item and is counted per kind (articles, video, code) for the per-kind badges. Polymath needs one of each kind.
- A recovery (50 XP, 75 with Flow Surge) is paid only after 30 active seconds on an item resumed from ContinueLater, at most once per item per day. Clicking Resume alone earns nothing.
- Streaks use the user's local calendar day. A lapsed streak shows as 0. Streak Shield keeps a streak across one missed day.

## 6. Storage

| Key | Area | Contents |
| --- | --- | --- |
| `continue_later_items` | local | Array of `LearningObject` |
| `continue_later_stats` | local | `UserStats` |
| `continue_later_settings` | local | `UserSettings` |
| `continue_later_url_cooldowns` | local | Last "start" per URL (30-minute dedupe) |
| `continue_later_schema_version` | local | Migration version (currently 3) |
| `continue_later_active_tab_sessions` | session | Per-tab session state (survives worker restarts) |

Migrations (`src/storage/migration.ts`) run each time the worker starts. Version 3 canonicalizes stored URLs and merges duplicates: it keeps the furthest progress, the earliest first-seen time, and the id that has a pending reminder.

Known limitation: items are one array under one key, so each progress report rewrites the whole list. That is fine for hundreds of items. Per-item keys or IndexedDB would be the next step for much larger libraries.

# agents.md

> Guidelines for AI coding agents working on this project (Claude Code, Cursor, v0.app, Copilot, etc.)

## Browser preference

Use the in-app browser and reuse its signed-in tabs. Do not open or control an external browser, use shell browser commands, or access browser profiles, cookies, or credentials as a fallback. If the in-app browser is unavailable, report the limitation. Purpose-built connected APIs remain appropriate.

## Gameplay video references in Cloud Codex

If an upload fails or a player won't load, look for independent footage of the same game, version and mode before asking Raffi to upload again. Try publisher clips or an indexed longplay. For example, Internet Archive's public metadata for `PSX_Longplay_063_Tekken_3` identifies Ball at 11:00. A useful rally runs from 11:29.74 to 11:39.75.

For publicly downloadable material, use the host's metadata, chapter times and video-only stream or video sample ranges to inspect 8–12 seconds. Verify duration and frame rate with ffprobe. Play the silent segment in the in-app browser and check time-stamped frames with Video Understanding or ffmpeg, especially around contacts and recoveries. Respect access controls, keep reference media outside the repo, and report the source, time range, what you actually saw and how it affected the design.

## Project Overview

Windows XP-themed personal portfolio site for Raffi Khatchadourian — Field CTO, DJ, and entrepreneur based in Brooklyn, NY. Live at [raffi.computer](https://raffi.computer).

- **Framework:** Next.js 14 (App Router)
- **Language:** TypeScript (strict — checked during builds)
- **Styling:** Tailwind CSS + inline styles
- **Hosting:** Vercel (auto-deploys from `main`)
- **Package manager:** npm

## Build and Test Commands

```bash
npm install          # install dependencies
npm run dev          # start dev server at localhost:3000
npm run build        # production build — runs TypeScript + ESLint checks
npm run lint         # lint only
```

**Always run `npm run build` before pushing.** The build will catch type errors, missing imports, and lint issues. If the build fails, do not push.

## Code Style Guidelines

- No `console.log` in production code
- No `"latest"` in package.json — always pin dependencies with `^x.y.z`
- Use `lucide-react` for icons (already installed)
- The site's own icon (a record on the desktop, RAF on the gold label, tonearm down) is `public/icon.svg`. After editing it, run `node scripts/build-icons.mjs` to redraw `favicon.ico` and `apple-icon.png`
- Prefer editing existing files over creating new ones
- Do not create documentation files unless explicitly asked

### Styling Conventions

This project uses **both inline styles and Tailwind CSS**. They serve different purposes:

- **Inline styles** = source of truth for layout-critical properties (position, z-index, dimensions, colors). These were verified working in production.
- **Tailwind classes** = interactive states only (hover, focus, transitions, animations, responsive). Inline styles can't handle pseudo-classes.

**Rules:**
- Do not duplicate the same property in both inline style and className
- When adding new elements, pick one approach and be consistent
- If unsure, use inline styles — they're what's been verified working
- Never remove inline styles in favor of Tailwind without testing
- **One font:** window content inherits the site font (Inter, set in `app/layout.tsx`). Tahoma is only for the XP chrome: title bars, the taskbar, context menus and XP dialogs. Games may keep their own type.

## Architecture

```
app/
  page.tsx                — Main desktop, manages all window open/close state
  layout.tsx              — Root layout, AudioProvider, metadata (domain: raffi.computer)
  context/AudioContext.tsx — Global audio state for SoundCloud playback
  components/             — All feature components (windows, taskbar, games, etc.)
  api/scores/             — Game leaderboard API (Neon Postgres)
  api/sports/             — NEWS's Scores section: Raf's teams from ESPN's public site feed, read once a minute at most and cached
  api/news/               — Daily news wire: reads public RSS/Atom feeds, cached per edition; `?edition=<id>` serves a back issue from the last 48 hours
  api/radio/              — RAF RADIO: what's on the air (GET) and the listener heartbeat (POST)
  api/raf-os/             — RAF OS venture review (POST), and `ask/` for the shell's questions (POST), both same-origin and rate-limited
public/talks/              — Slide decks, one self-contained HTML page each (`<slug>/index.html`), and the `/talks` list (`index.html`); `next.config.mjs` rewrites `/talks` and `/talks/<slug>` onto them
components/
  ui/                     — Shared UI primitives (WindowShell, DesktopIcon, StartMenu, Button, etc.)
  easter/                 — QuestionBlock easter egg
data/
  research-papers.ts       — Shared authored papers, collected reading, and the post-quantum shelf (`PQC_READING`). Other authors' work never goes in `RESEARCH_PAPERS`
  projects.ts             — What Raf has built: the Lab's Projects room and RAF OS's `work` and `ask` read it; `room` sends a card to where the project lives on the desktop
  talks.ts                — Raf's talks: NOTES's Talks tab and RAF OS's `ask` read it; each deck lives in `public/talks/`
  crates-tracks.ts        — 233 SoundCloud tracks for DiggingInTheCrates
  radio-stations.ts       — The three tapes on the radio deck: BADCO (mixes), CRATE (singles), CLICKWHEEL (the iPod DJ sets); a fourth, gold GRAIL tape once the grail is pulled
  on-air.ts               — RAF RADIO's programme: which tape each show plays (crate shows: singles under 15 minutes)
  radio-lengths.ts        — Generated: every sound's length in seconds, measured by `pnpm radio:lengths`
  changelog.ts            — CHANGELOG.txt (Start menu): what's new, newest day first
  replay.ts               — REPLAY.EXE's two replays: two takes of a Ghost Deck blend, five runs of one DFAH-style agent case (illustrative)
  lab/index.ts            — Lab posts on the shelf, plus ARCHIVED_LAB_POSTS (still reachable by link, off the shelf)
lib/
  news.ts                 — News feeds, lanes (Music, World, Finance, Style, Tech, NYC) and beats, feed parsing, editions (10AM / 3PM / 8PM New York time)
  sports.ts               — NEWS's Scores section: the teams (`SCORES_TEAMS`), ESPN URLs, reading a game from our side, each team's live, last and next game (tested on saved responses in `sports-fixtures.ts`)
  code-history.ts         — The Architecture Studio's "art of code" eras, their screens, and the layer-tag layout
  mix-history.ts          — The Studio's "art of the mix" eras (two turntables to open decks), each era's screen, and the 121 → 124 BPM mix every era does (tested)
  crypto-history.ts       — The Studio's "Breaking codes" stops, the quantum scorecard, and the math behind each toy (tested)
  on-air.ts               — RAF RADIO's schedule: shows on the New York clock, a seeded running order per day, what's on at any moment
  radio-clock.ts          — The radio's shared clock: the device's time, corrected by the server's
  visitors.ts             — Anonymous visitor keys (HMAC of the address) and heartbeat parsing
  raf-os-shell.ts         — RAF OS shell: commands, menu numbers and aliases, what a typed line means, history, the replay notes
  raf-os-ask.ts           — RAF OS `ask`: the fact sheet built from the site's own data, the strict answer schema, the replay check
  raf-os-ask-server.ts    — Runs a question five times on one model, and words ask's errors
  replay.ts               — Lines two runs up step by step, finds where they split, counts agreement on the ending and on the path
```

### Key Components

| Component | File | Notes |
|---|---|---|
| WindowShell | `components/ui/WindowShell.tsx` | **Canonical** window wrapper. Blue title bar, ESC-to-close, focus trap, scroll lock. All windows use this. |
| Taskbar | `app/components/Taskbar.tsx` | Fixed bottom bar. Start button, quick launch (Show desktop first: it minimizes what's open, and a second tap brings those windows back), window list, clock. |
| DesktopIcon | `components/ui/DesktopIcon.tsx` | Desktop shortcut buttons. Pure inline styles. |
| StartMenu | `components/ui/StartMenu.tsx` | Start menu overlay. Pure inline styles. |
| DiggingInTheCrates | `app/components/DiggingInTheCrates.tsx` | The ? block's flow: Downtown Dig (`lib/crate-run-engine.ts`, drawn by `app/components/crate-run/draw.ts`), the shop's receipt and rank (`digRank`), then the crate (`CrateDig`). Track data lives in `data/crates-tracks.ts`. The holy grail: a hidden block behind the start (`GRAIL_BLOCK`) puts `GRAIL_MIX` (`data/audio-library.ts`) on top of the crate; pulling it calls `unlockGrail()` (`lib/grail.ts`) and the radio deck gains the gold tape. Finding it: the block glints 0.4s into a run and every 2.4s after; a cleared run that missed it calls `chalkGrailSpot()`, and later runs draw chalk on the brick under the start. A first run gets only the glint. Keep `GRAIL_MIX` off every other list (mixes, crate, World tapes): the unit tests check. Its story (Raf's opening set for Jidenna and iLoveMakonnen at Colgate's Spring Party Weekend) is `GRAIL_STORY`, next to it: swap both together. |
| GameSelector | `app/components/GameSelector.tsx` | Game launcher hub. |
| AboutWindow | `app/components/AboutWindow.tsx` | Bio + Vimeo keynote embeds. The voice is short and lowercase on purpose, and says less. Raf set its lines himself; keep that voice when editing. |
| BlogrollWindow | `app/components/BlogrollWindow.tsx` | Curated links with search/filter. |
| NotesWindow | `app/components/NotesWindow.tsx` | Three tabs: Articles (inline `ARTICLES`), Papers (shared `data/research-papers.ts`) and Talks: the slide decks from `data/talks.ts` (each opens in a new tab), then inline `EVENTS`, `PODCASTS` and `PRESS`. `?app=notes&tab=talks` opens it there; the old `tab=events` and `tab=podcasts` land on Talks. |
| LabWindow | `app/components/LabWindow.tsx` | Four rooms on the shelf: Tape Shelf, Projects, Research papers, Architecture Studio. Archived ones (At the controls) open by link with an Archived chip. RAF OS is a separate desktop/Start app at `/?app=startup`. |
| GlobalAudioPlayer | `app/components/GlobalAudioPlayer.tsx` | Shared SoundCloud widget; no SoundCloud API proxy. |
| IPodWindow | `app/components/IPodWindow.tsx` | iPod-style music player. |
| ProjectBench | `app/components/lab/ProjectBench.tsx` | The Lab's Projects room (`/lab/projects`): a card per project with its live version, code, and the way to where it lives here (REPLAY.EXE, CHANGELOG.txt, its Architecture Studio room). Projects was its own window; `/projects`, `?app=projects` and `openWindow("projects")` all land here. |
| QuestionBlock | `components/easter/QuestionBlock.tsx` | Mario easter egg — opens DiggingInTheCrates. |
| NewsWindow | `app/components/NewsWindow.tsx` | Daily headlines with short summaries by lane (Music, World, Finance, Style, Tech, NYC). Uses the site font. Data from `/api/news` via `app/components/news/useNews.ts`. Back issues (the five editions before the one on the stands, `editionsOnFile` in `lib/news.ts`) are listed at the end of the paper and come from the same cached feed pull. Raf's teams close the paper after the stories, and the last section chip, Scores, shows them alone (`app/components/sports/ScoresBoard.tsx`, data from `/api/sports` via `app/components/sports/useSports.ts`); the welcome card shows a line per game while one is on, which opens NEWS there. |
| RadioTuner | `app/components/RadioTuner.tsx` | The tape deck shared by the welcome card and taskbar. RAF RADIO (one live station) sits on top; the three tapes from `data/radio-stations.ts` are picks, drawn by `app/components/radio/Cassette.tsx`. |
| RadioPresence | `app/components/radio/presence.ts` | Mounted once in the layout. Sends the listener heartbeat while tuned in live, shares the "N listening" count (`useListening`) and what's on (`useOnAirNow`). |
| ChangelogWindow | `app/components/ChangelogWindow.tsx` | CHANGELOG.txt: lines from `data/changelog.ts`, filterable by kind; a line with `open` opens that part of the desktop. |
| ReplayWindow | `app/components/ReplayWindow.tsx` | REPLAY.EXE: a mix and an agent run side by side, each pair with the same ending, and where their paths split. One transport (Replay, Step, To the split, All) drives both decks. |
| RafOsTerminal | `app/components/RafOsTerminal.tsx` | RAF OS. Opens on the shell (`app/components/raf-os/RafOsShell.tsx`); the venture review is program 1, with `◂ Menu`, F3 or `/menu` back. The shell stays mounted while the review runs, so its screen survives the round trip. |
| RafOsShell | `app/components/raf-os/RafOsShell.tsx` | An ISPF-style option menu in 3270 colours (styles: `.raf-shell` in `globals.css`): `Command ===>`, history, Tab completion, F1/F3, a status line. `ask` answers from the fact sheet and prints its replay check. |
| ExplodedStory | `app/components/lab/ExplodedStory.tsx` | The frame both history wings share: a timeline of eras, a 3D stage whose five layers lift off with tags, the era's story and layers beside it, its screen below. The 3D side is `exploded-scene.ts` (renderer, soft shadows, camera, layers, tags); a story passes its stages and a builder per era. |
| CodeHistory | `app/components/lab/CodeHistory.tsx` | The Architecture Studio's second wing: five eras of coding as 3D machines that come apart (`code-history-scene.ts`). |
| MixHistory | `app/components/lab/MixHistory.tsx` | The Studio's fourth wing, The art of the mix: two turntables, timecode vinyl, CDJs, all-in-ones, open decks, each a setup that comes apart (`mix-history-scene.ts`), unbranded. Today's stop cites its sources. |
| CryptoHistory | `app/components/lab/CryptoHistory.tsx` | The Studio's third wing: nine stops from Caesar to the 2035 deadline, each with a toy to break (Caesar count, Enigma crib, DES key space, factoring, Shor's period, a lattice, a hybrid lock, qubit counts, Mosca's sum). Papers link to `PQC_READING`. |

## Security Considerations

- Do not commit `.env` files or credentials
- The Neon database connection string is in Vercel environment variables, not in code
- CSP headers are configured in `next.config.mjs` — update them if adding new iframe sources

## Things That Will Break If You Delete Them

These components look unused at first glance but **are imported by game components**:

- `app/components/GameControls.tsx` — used by Brickbreaker
- `app/components/GameOverScreen.tsx` — used by Brickbreaker and ParachuteGame
- `app/components/Leaderboard.tsx` — used by Brickbreaker and ParachuteGame
- `app/components/RetroEmulator.tsx` — used by `app/games/emulator/page.tsx`

**Do not delete these.** Run `npm run build` to verify before removing any component.

## Adding Content

### New blogroll entry
Add to `blogrollItems` array in `app/components/BlogrollWindow.tsx` with the next sequential `id`.

### New news feed
Add to `NEWS_FEEDS` in `lib/news.ts` with a `lane`. Public RSS or Atom only, no X. The host also has to be reachable from the deployment.

### New team on Scores (in NEWS)
Add to `SCORES_TEAMS` in `lib/sports.ts`: ESPN's sport, league (`all` for soccer, which covers every competition) and team id, which ESPN's search (`site.web.api.espn.com/apis/search/v2?query=`) gives. Teams' colors go on the badge only; no logos. Behind an HTTPS proxy, start the server with `NODE_USE_ENV_PROXY=1`: Node's fetch ignores `HTTPS_PROXY` otherwise.

### Short links
`/lab`, `/world`, `/raf-os` and `/news` are redirects in `next.config.mjs`; any query string is passed through.

### New article/note
Add to `ARTICLES` in `app/components/NotesWindow.tsx`. Research belongs in `data/research-papers.ts`, which is shared by Notes and the Lab.

### New talk
Put the deck at `public/talks/<slug>/index.html` (lowercase letters, digits and dashes), add it to the list in `public/talks/index.html`, and add it to `TALKS` in `data/talks.ts` with the same title. NOTES, RAF OS and `/talks` then all show it, and `lib/talks.test.ts` fails if the three disagree. Everything on the slides is public: hosts, clients and private remarks are said in the room, not written down.

### New SoundCloud track
Add to `SOUNDCLOUD_TRACKS` array in `data/crates-tracks.ts` with `{ id, title, artist, url }`. Then run `pnpm radio:lengths` (it needs a browser and SoundCloud's widget hosts) so RAF RADIO knows its length; a track without a length is never on the air, but can still be picked.

### CHANGELOG.txt
When something ships, add a line to the top day in `data/changelog.ts` (or a new day above it): `kind` is new, mix, tweak, fix or retired, one or two plain sentences, and `open` when the line is about a place on the desktop. The unit tests keep the days in order.

### REPLAY.EXE
A replay is runs of the same thing (`ReplayRun`: ordered steps and an outcome) in `data/replay.ts`. Steps match across runs by `id`, so give the same move or tool call the same id in every run. `alignRuns` lines two runs up (steps both took share a row; different moves at one point sit opposite each other; a skipped or reordered step sits opposite a gap), and the window compares each run against `baseline`. The replays are illustrations and say so; link to the real thing (Ghost Deck, the DFAH-Bench explorer) rather than presenting made-up runs as results.

### RAF OS shell and ask
RAF OS opens on its menu: review, ask, work, papers, replay and radio, by number or name (`SHELL_COMMANDS` in `lib/raf-os-shell.ts`). A line that reads like a question is asked; a slash command launches the review and runs there. `ask` answers only from `ASK_FACTS` in `lib/raf-os-ask.ts`, which is built from `data/` (About, papers, projects, Lab, the desktop), so a new paper or project is covered once it's in `data/`; keep the sheet under the size the unit test sets, since it goes out five times a question. Each question asks for consent once per session, runs five times on one provider and model (`store: false`), and the answer comes from the largest group of runs that cited the same facts. Wording may differ; the facts may not. Errors are reworded for a question by `askFailure`, and questions share the review's hourly and daily limits.

### RAF RADIO
One station, on the air on the New York clock. The broadcast day runs 6 AM to 6 AM: Morning Crate (6 AM), BADCO Matinee (12 PM), Rush Hour (3 PM), Night Shift (7 PM) and After Hours (10 PM till sign-off), set in `SHOWS` in `lib/on-air.ts`. Each day's running order is a seeded shuffle, so every visitor works out the same song and second from the time alone; a show starts when the song before it ends. Anything played from a tape, the iPod, the ? block, the Tape Shelf or the World is a pick: it takes the deck off the air until "Back to live" (`playTrack(track, source)` vs `goLive()` in `AudioContext`). Live radio has no skip or seek. The listener count lives in Neon (`radio_listeners`, created on first use) and is only shown when `DATABASE_URL` is set; listeners are keyed by an HMAC of their address, at most three per address, and drop off 75 seconds after their last heartbeat.

### New desktop icon + window
1. Create window component in `app/components/`
2. Add to `openWindows` state in `app/page.tsx`
3. Add `<DesktopIcon>` in the desktop grid
4. Add the window render block in `app/page.tsx`
5. Check it on a phone. Under 768px the same icons form the handheld home screen (`.desktop-shortcuts` in `app/globals.css`): four to a row at the bottom, on the Windows wallpaper, zoomed so the diver and clouds fill the screen and the colored panels and logo stay out of frame, each art in the same rounded tile (`.desktop-icon-art`); six on a phone held sideways, three under 340px. The grid's `::before` (the wallpaper between today's card and the apps) is layout, not decoration: keep it when restyling. Keep the desktop to its eight apps: anything else goes in the Start menu (`components/ui/StartMenu.tsx`): the eight apps in its grid, the extras as rows under More. A new feature can also live inside an app, the way Scores is a section of NEWS. It must fit an iPhone SE without scrolling

## PR and Commit Guidelines

- Commit messages: lowercase, imperative (`feat: add X`, `fix: resolve Y`, `chore: clean up Z`)
- For content-only changes (blogroll, articles, tracks): commit directly to `main`
- For feature changes: use a short-lived branch, merge within 1-2 days
- Always verify `npm run build` passes before merging

## Dependencies

| Package | Purpose | Notes |
|---|---|---|
| `three` | 3D rendering for the kart, brawl and overtime scenes | Types in `@types/three`. Import OrbitControls with `.js` extension. |
| `@neondatabase/serverless` | Game leaderboard database | Connection string in Vercel env vars |
| `react-player` | Video playback | Used in IPodWindow |
| `lucide-react` | Icons | Used throughout all components |
| `@radix-ui/react-slot` | Slot primitive | Used by shadcn Button component |
| `@vercel/analytics` | Web analytics | Auto-loaded in layout.tsx |

## v0.app-Specific Notes

If using v0.app to make changes:

- v0 may auto-commit "cleanup" or "refactor" changes alongside your actual change. **Review every file in the diff** before merging — v0 has previously tried to delete components that are actually in use.
- v0 PRs that touch more files than expected should be closed. Cherry-pick only the content change into `main`.
- After merging a v0 PR, always run `npm run build` locally to verify nothing broke.

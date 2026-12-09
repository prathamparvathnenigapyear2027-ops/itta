# Itta! — handover notes for Claude (and humans)

Read this first. It explains what this project is, how it's put together, and how to change it safely.

## What it is

Itta! ("I went!" in Japanese) is a travel stamp-collecting app. You pick a destination, a country stamp book opens, and places you save from TikTok/Instagram reels become planned stamps. You collect a stamp by checking in there ("I'm here"), with a stamping animation. It has a real street map, suggested places, opening hours, collections, friends, a trip recap and a shareable trip sticker.

- Live site: https://itta-74yk.netlify.app (Netlify, public)
- Code: this GitHub repo. Every push to `main` deploys automatically in about a minute.
- Owner: Pratham. App screens and all communication are in English.

## How it's built

| Part | Where | Notes |
|---|---|---|
| The app | `public/index.html` | One file: HTML, CSS and JS. Originally built as a Claude artifact (v1.8) |
| Web bridge | `public/cloud.js` | Defines `window.claude.use('user'|'db'|'sample')`, the same API the artifact runtime offered, backed by `/api/*`. The app code mostly doesn't know it's on Netlify |
| Data | `netlify/functions/sync.mjs`, `doc.mjs`, rules in `netlify/lib/core.mjs` | Netlify Blobs store `itta`. Collections: profiles, pub (shared stamps), links (friends), sends, reactions, usernames, vault (private backup of each user's books) |
| AI place finder | `netlify/functions/find.mjs` | Claude (Anthropic API) reads a reel's link, caption and screenshot and returns the place as JSON; Geoapify then corrects the coordinates. The prompt is built server-side so the public site can't be used as a free AI proxy |
| Place search | `netlify/functions/geo.mjs` | Geoapify geocoding for place names typed by hand |
| Street map | `netlify/functions/tile.mjs` + `drawTiles()` in the app | Geoapify `positron` tiles, proxied and cached 30 days on Netlify's CDN, drawn under the stamps with `mix-blend-mode: multiply` for the cream paper look. Falls back to the hand-drawn paper map if tiles fail |
| PWA bits | `public/manifest.webmanifest`, `public/icon*.png/svg` | "Add to Home Screen" works |

### Accounts

There's no email/password login. Each browser gets a random `uid` and secret `key` (in localStorage `itta-device`). The first write from a uid claims it on the server (a sha256 of the key is stored at `a/<uid>`), and later writes must match. Users move an account to another device with Profile › "Use Itta! on another device" (copies `uid.key`), then paste it on the welcome screen.

Rules (see `core.mjs`, tested in `test/core.test.mjs`): each account can only write its own docs; usernames are unique; `vault` docs are private (never listed in sync, readable only by their owner).

### Secrets

Set in Netlify › Site configuration › Environment variables, **never in the code**:
- `ANTHROPIC_API_KEY`, `GEOAPIFY_API_KEY` (both required)
- Optional: `ANTHROPIC_MODEL` (default `claude-haiku-5-5`; kept fast because Netlify functions time out at 10 s), `GEOAPIFY_MAP_STYLE` (default `positron`), `FIND_LIMIT_PER_HOUR` (30), `GEO_LIMIT_PER_HOUR` (200)

## How to work on it

- Edit files, `npm test` for the data rules, then push to `main`.
- `test/patch_app.py` and `test/patch_map.py` record how the original v1.8 artifact was adapted for the web. They've already been applied. Don't run them again; edit `public/index.html` directly.
- Local run: `npm install`, then `npx netlify-cli dev` with a `.env` (copy `.env.example`).
- Keep the look: coral `#D85A4B`, cream paper `#FAF7F1`, sage `#557A5C`, charcoal `#2E2E2E`; fonts Playfair Display + Plus Jakarta Sans. It should feel like a paper passport.
- On phones, Netlify's free-plan "Powered by Netlify" badge sits bottom-right. `cloud.js` adds `html.nlb` when it's present and the CSS leaves a strip for it. Keep new bottom-anchored buttons clear of it.
- Keep `<title>` as "Itta!".

## History

- v1.8 artifact → web version for Netlify (Dec 2026): Netlify Blobs cloud, device accounts and cross-device backup, Claude + Geoapify place finder, real street map, badge-safe layout on phones.
- Site address is still `itta-74yk.netlify.app`; `itta.netlify.app` was taken. A rename is pending the owner's choice.

## Ideas not done yet

- Proper login (email magic link) instead of device codes
- Show display names in friend search (it currently shows `@handle` twice)
- Custom domain

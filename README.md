# Itta!

"I went!" in Japanese. Save places from reels and collect them as stamps, in a book for every country.

The web version of Itta! v1.8, ready for Netlify.

## What's here

| Folder / file | What it does |
|---|---|
| `public/index.html` | The app (v1.8) |
| `public/cloud.js` | Connects the app to the Netlify cloud: accounts, friends, a backup of your books, and the place finder |
| `netlify/functions/find.mjs` | "Find the place": Claude reads the reel's link, caption and screenshot; Geoapify corrects the coordinates |
| `netlify/functions/geo.mjs` | Looks up places typed by hand ("Tokyo Tower") with Geoapify |
| `netlify/functions/sync.mjs`, `doc.mjs` | Database in Netlify Blobs: profiles, friends, shared stamps, reactions and the private backup of your books |
| `netlify/lib/core.mjs` | Rules: each account can only change its own data, usernames are unique, and your book backup is private |
| `test/` | Tests for those rules (`npm test`) |

## API keys (important)

Keys **never** go in the code or on GitHub. Add them in Netlify:

**Site configuration › Environment variables › Add a variable**

| Name | Value |
|---|---|
| `ANTHROPIC_API_KEY` | your key from console.anthropic.com |
| `GEOAPIFY_API_KEY` | your key from myprojects.geoapify.com |

Optional: `ANTHROPIC_MODEL` (default `claude-haiku-5-5`), `FIND_LIMIT_PER_HOUR` (30 AI lookups per hour per IP) and `GEO_LIMIT_PER_HOUR` (200).

The keys are only used inside the Netlify functions; the browser never sees them. The hourly limits stop anyone from draining your API credit.

After adding or changing a key: **Deploys › Trigger deploy › Deploy site**.

## Deploy on Netlify from GitHub

1. In Netlify: **Add new site › Import an existing project › GitHub**, then pick this repository.
2. Netlify reads `netlify.toml` on its own: folder `public`, functions in `netlify/functions`. There is no build command.
3. Add the two keys (above) and deploy again.
4. Every `git push` to `main` publishes a new version.

Netlify Blobs is on for every site; there's nothing to set up.

## Accounts on the web

- Each browser gets its own account (a random id and secret key stored on the device). When you create your profile you pick a username.
- Your books (saved places, stamps, collections, achievements) are backed up to the cloud a few seconds after each change.
- **Another device:** Profile › *Use Itta! on another device* copies your code. On the other phone, on the welcome screen: *I already have an account on another device* › paste the code. Your books merge with that device's.
- The code works like a password: don't share it.
- Friends only see your collected stamps (place, date, time, rarity). Notes, places you haven't visited yet and your location are never shared.

## Run it on your computer

```bash
npm install
npx netlify-cli dev
```

Create a `.env` file (copy `.env.example`) with your keys to test locally. `.env` is in `.gitignore` and is never uploaded.

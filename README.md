# FORGE — nutrition & training log

A standalone, installable version of FORGE. No backend, no account, no cost —
everything is stored locally in your browser (via `localStorage`), and it
installs on your phone like a real app via "Add to Home Screen."

## Deploy it on GitHub Pages (free)

**1. Create a new GitHub repo**
Go to github.com → New repository → name it `forge-tracker` (this matters —
see the note below if you use a different name) → keep it Public (required
for free GitHub Pages) → **do not** initialize with a README.

**2. Push this project to it**
From this folder, run:
```bash
git init
git add .
git commit -m "FORGE tracker"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/forge-tracker.git
git push -u origin main
```
(No `git` on your machine? GitHub's web UI also lets you drag-and-drop this
whole folder in via "Add file → Upload files" instead of using the command
line — skip the `git` steps above and just upload everything.)

**3. Turn on GitHub Pages**
In your repo on GitHub: **Settings → Pages → Build and deployment → Source →
GitHub Actions**. That's it — the workflow in `.github/workflows/deploy.yml`
will build and publish automatically on every push to `main`. Check the
**Actions** tab to watch it run (~1-2 minutes).

**4. Find your URL**
Once the Actions run finishes, Settings → Pages will show your live URL:
`https://YOUR-USERNAME.github.io/forge-tracker/`

**5. Install it on your phone**
Open that URL in Safari (iPhone) → tap the Share icon → **Add to Home
Screen**. It now behaves like a real app: its own icon, full-screen, works
offline once loaded.

## If you name your repo something other than `forge-tracker`

GitHub Pages serves project sites at `/your-repo-name/`, and this project is
pre-configured for that exact name in three places. If you rename it, update
the same string in each:
- `vite.config.js` → the `base` value
- `index.html` → the manifest/icon link paths
- `public/manifest.json` → `start_url`, `scope`, and icon `src` paths

## Local development

```bash
npm install
npm run dev
```

## A note on your data

Everything (meals, logs, workout history, goals) lives in your browser's
local storage on whichever device you're using it on. It does **not** sync
between devices — if you install it on both your phone and a laptop, they'll
have separate, independent data. There's no account system and nothing is
sent anywhere; it's 100% offline after the first load.

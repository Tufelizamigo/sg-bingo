# Neighbourhood bingo: 1v1

Your original Singapore bingo card (`original/`), turned into a 1v1 photo scavenger hunt.
**Whoever finds more things before the timer ends wins.** If the count is tied, the player who reached it first wins.

## Run locally (demo mode, no backend)

```bash
npm install
npm run dev
```

Open the app in two tabs to play against yourself. Demo mode only syncs tabs on one device.

## Play on two phones (Supabase, free tier)

1. Create a project at supabase.com.
2. Open SQL Editor, paste `supabase/schema.sql`, and run it.
3. Copy your Project URL and anon key from Project Settings → API.
4. For local testing, copy `.env.example` to `.env.local` and fill in both values.

## Deploy to GitHub Pages

1. Push this folder to a GitHub repo (branch `main`).
2. Go to Settings → Pages and set the Source to **GitHub Actions**.
3. Go to Settings → Secrets and variables → Actions → **Variables** and add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Push to `main`. The workflow in `.github/workflows/deploy.yml` builds and publishes the site.

The live camera needs HTTPS, which GitHub Pages provides.

## What's in it

- Rooms with 5-letter codes and invite links (`?room=CODE`), nicknames and avatars, a ready-up step, and a 5-second countdown.
- Live sync of the opponent's count, mini card and activity feed. The phone buzzes when your opponent does something.
- Reconnection: reloading or losing signal rejoins the same slot, and unsent changes are retried.
- Photos come from the live camera, with preview and retake. If camera access fails, the phone's camera picker opens instead, and gallery upload can be turned on.
- Opponent checks: off, "can reject", or "must approve". Rejected photos can be retaken.
- Host settings: game length and mode, opponent checks, same or different layouts, challenge swaps, showing or hiding the opponent's squares, gallery uploads, diagonals, secret bonus, and power-ups.
- Each completed line earns a power-up: ❄️ freeze the opponent for 60 s, 🔄 an extra swap, or 👀 a 10 s peek when squares are hidden.
- Results: winner, badges, a side-by-side photo gallery, shareable emoji grid, rematch, and match history on the home screen.

## Notes

- This is a casual game: anyone with a room code can read and write that room. Photos are in a public bucket.
- With "gallery uploads" off, desktop browsers can still pick files through the fallback picker. Phones open the camera.

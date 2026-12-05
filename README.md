# CareHandover

AITHON '26 (Coimbatore) healthcare track: help a family caregiver hand a new specialist a complete,
sourced medical history built from paper and digital records across providers.

**Plan:** [PLAN.md](PLAN.md) · **Rules for Claude Code:** [CLAUDE.md](CLAUDE.md)

All patient data in this project is synthetic.

## Run locally

1. Create a Supabase project (Mumbai region) and run `supabase/schema.sql` in its SQL editor.
2. Copy `.env.example` to `.env.local` and fill in the values.
3. Install and start:

   ```powershell
   npm install
   npm run dev
   ```

4. Open http://localhost:3000 and check http://localhost:3000/api/health returns `"ok": true`.

## Deploy (Render)

1. Render → **New → Blueprint** → pick this repo. It reads [render.yaml](render.yaml)
   (Singapore region, `npm ci && npm run build`, `npm start`, health check `/api/health`, Node 22).
2. Enter the secrets it asks for: `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `ANTHROPIC_API_KEY`,
   `APP_BASE_URL` (`https://<service-name>.onrender.com`).
3. Every push to `main` redeploys (a few minutes each).

The free plan sleeps after ~15 minutes idle and takes about a minute to wake: open `/api/health`
a few minutes before a demo, or switch the service to a paid instance.

## Demo reset

From the app: set `RESET_PIN` (in `.env.local` and in Render → Environment), then use **Reset demo** at
the bottom of `/app`. Without `RESET_PIN` the button is hidden and the API refuses.

From the laptop:

```powershell
npm run seed -- --reset
```

Restores: 5 records seeded, visit 4 missing, visit 6 waiting for the live upload, no shares.

## Real vs simulated

Real: capture, AI reading, quote checks, timeline, disagreement flags, handover, scoped expiring
share, access log, doctor requests, print. Simulated: all patient data (synthetic), caregiver
sign-in (one fixed demo account), ABHA/hospital integration (none).

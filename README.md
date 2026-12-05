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

## Deploy

Import the GitHub repo into Vercel, set the env vars from `.env.example`, set the function region to
Mumbai (`bom1`). Every push to `main` deploys.

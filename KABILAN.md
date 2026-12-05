# KABILAN.md: app lead (contract, state, APIs, technician side)

Read `CLAUDE.md` and `reverse-interview-plan.md` first. Edit only your files.
Others are blocked until step 1 is pushed, so do it first.

## Step 1. Scaffold (by 10:40)
- Next.js App Router, TypeScript, Tailwind, a test runner (Vitest).
- Remove `app/page.tsx`; create a placeholder `app/(lead)/page.tsx` for Karthikeyan.
- Add `.env.local` to `.gitignore`, add `.env.example` with `SARVAM_API_KEY=`.
- Add `CLAUDE.md`, the plan, personal files and `AI-LOG.md`. Push to `main`.
Done when: Vishnu and Karthikeyan can clone and run `npm run dev`.

## Step 2. Contract (by 10:55)
- `lib/types.ts` exactly as in `CLAUDE.md`. `lib/seed.ts` from the plan's seed table.
- Stubs in `lib/ai/index.ts` returning fixtures with `cached: true`. After this push, the folder is Vishnu's.
- Stub every API route except transcribe and speak, returning seed data.
Done when: all three agree on the shapes.

## Step 3. Core logic (by 11:45)
- `lib/store.ts`: in-memory store on `globalThis`.
- `lib/rank.ts`: filter by category and availability; score with `finalScore` from the plan.
- Real routes with status checks: `draft > inviting > asked > confirmed > restarted`.
- On invite, add sample replies for A and C after a few seconds (`sample: true`), using preset parts.
- Test: seed data ranks B 82, C 61, A 55. Test that a wrong technician cannot accept.
Done when: the tests pass and the lead screens can create and read a real case.

## Step 4. Technician screen (by 12:45)
- `app/tech/[techId]`: poll every 2 s; show Tamil question above English.
- Voice reply via `/api/transcribe` (stop at 28 s), editable text, arrival minutes, send.
- When asked: Accept button. Show a clear waiting, sent and confirmed state.
- Use Karthikeyan's theme variables.
Done when: a reply from this screen appears ranked on the lead screen.

## Step 5. Full run (13:00)
Run report to restart with the team on a real phone. Fix your bugs first.

## Step 6. Follow-up question (13:15 to 14:00)
- Available only if the top two scores are within 10 points.
- `follow-up` calls `makeFollowUp`; both technicians answer.
- Rescore with `scoreReply` on the original reply plus the follow-up answer.
- Show the question on your technician screen. Tell Karthikeyan when the route is ready for his button.
- Add `GET /api/cases/:id/brief` calling `makeBrief`, only for the chosen technician's case.

## Step 7. Finish
14:00 freeze. Fix bugs, then record the backup video of one full run by 14:50.

## Starter prompt
> I am Kabilan. Read CLAUDE.md, reverse-interview-plan.md and KABILAN.md. Show a short plan for step 1, then do it. Stop after each step so I can review.

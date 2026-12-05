# CLAUDE.md: Reverse Interview (AITHON '26, Coimbatore, 5 Dec)

Shared rules and team flow. Claude Code loads this automatically.
Product, design, Sarvam details, seed data and prompts are in `reverse-interview-plan.md`.
Where the two differ, this file and the personal files win.

## Who is working?

Before any change, know which person you are helping and read that file. If unknown, ask.

| Person | File | Owns (only they edit) |
|---|---|---|
| Kabilan (frontend, React) | `KABILAN.md` | `lib/types.ts`, `lib/store.ts`, `lib/rank.ts`, `lib/seed.ts`, `app/api/**` except `transcribe` and `speak`, `app/tech/**` |
| Karthikeyan (full stack, UI) | `KARTHIKEYAN.md` | `app/(lead)/**`, `components/**`, `app/globals.css`, `app/layout.tsx`, theme config |
| Vishnu (cloud, DevSecOps) | `VISHNU.md` | `lib/ai/**`, `app/api/transcribe/**`, `app/api/speak/**`, `scripts/**`, `evals/**`, `Dockerfile`, CI |

## Flow

| Time | Kabilan | Karthikeyan | Vishnu | Handoff |
|---|---|---|---|---|
| now to 10:40 | Scaffold and push | Design tokens and wireframes on paper or scratch files | Prove Sarvam calls in `scripts/` | Kabilan pushes; others pull |
| 10:40 to 10:55 | Types, stubs, seed | Theme in repo | Check AI signatures | **Contract agreed by all three** |
| 10:55 to 11:45 | Store, ranking, routes | Floor and report screens | Real `lib/ai` and transcribe | Merge: lead can create a real case |
| 11:45 to 12:45 | Technician screen | Case screen and ranked list | HTTPS hosting | Merge: replies show up ranked |
| 13:00 | Test | Test | Test | **Full run on a real phone. No enhancements until it passes** |
| 13:15 to 14:00 | Follow-up question | QR, arrival brief view, thread animation | Brief prompt, read-aloud, scoring evaluation | Merge each when it works |
| 14:00 | | | | **Feature freeze** |
| 14:00 to 14:20 | Fix bugs | Polish at 380 px | Test with API key removed | Final deploy |
| 14:20 to 14:50 | Record backup video | Pitch and rehearsal | Safety and evaluation slide | Rehearse twice |

If 13:00 fails, drop all enhancements and fix the core run.

## Contract

Types live in `lib/types.ts`:

```ts
export type Status = 'draft' | 'inviting' | 'asked' | 'confirmed' | 'restarted';
export type TechId = 'A' | 'B' | 'C';
export interface Tech { id: TechId; name: string; area: string; category: string;
  available: boolean; years: number; held: number; jobs: number }
export interface Parts { causes: number; firstCheck: number; safety: number; toolsParts: number }
export interface Reply { techId: TechId; text: string; etaMin: number; parts: Parts;
  reasons: string[]; cached: boolean; sample: boolean; followUpText?: string }
export interface Case { id: string; machine: string; transcript: string; summary: string;
  question: string; questionTa: string; photo?: string; urgency: 'high' | 'normal';
  stoppedAt: number; status: Status; invited: TechId[]; replies: Reply[];
  followUp?: { question: string; questionTa: string; techIds: TechId[] };
  chosen?: TechId; restartedAt?: number; cached: boolean }
export interface Ranked { techId: TechId; score: number; interview: number; etaMin: number }
export interface Brief { fault: string; answers: string[]; toBring: string[]; cached: boolean }
```

API (errors are `{ error: string }` with 400, 404 or 409):

| Endpoint | Body | Returns |
|---|---|---|
| `POST /api/transcribe` | multipart `audio` | `{ text, cached }` |
| `POST /api/cases` | `{ machine, transcript, urgency, photo? }` | `{ case }` |
| `GET /api/cases/current` | | `{ case \| null }` |
| `GET /api/cases/:id` | | `{ case, ranking, techs }` |
| `POST /api/cases/:id/invite` | | `{ case }` |
| `GET /api/tech/:techId/invite` | | `{ case \| null }` |
| `POST /api/cases/:id/replies` | `{ techId, text, etaMin }` | `{ case, ranking }` |
| `POST /api/cases/:id/engage` | `{ techId }` | `{ case }` |
| `POST /api/cases/:id/accept` | `{ techId }` | `{ case }` |
| `POST /api/cases/:id/restart` | | `{ case }` |
| `POST /api/reset` | | `{ ok: true }` |
| `POST /api/cases/:id/follow-up` | | `{ case }` |
| `POST /api/cases/:id/follow-up-replies` | `{ techId, text }` | `{ case, ranking }` |
| `GET /api/cases/:id/brief` | | `{ brief }` |
| `POST /api/speak` | `{ text }` | audio file |

A technician's `GET` must not expose other technicians' replies or scores.

AI functions, exported from `lib/ai/index.ts`:

```ts
transcribe(audio: Blob): Promise<{ text: string; cached: boolean }>
makeQuestion(transcript: string): Promise<{ summary: string; question: string; questionTa: string; cached: boolean }>
scoreReply(c: Case, reply: string): Promise<{ parts: Parts; reasons: string[]; cached: boolean }>
makeFollowUp(c: Case): Promise<{ question: string; questionTa: string; cached: boolean }>
makeBrief(c: Case, techId: TechId): Promise<Brief>
speak(text: string): Promise<{ audio: ArrayBuffer; mime: string }>
```

Changing the contract needs a yes from all three.

## Rules for Claude

- Edit only the current person's files. If another file needs a change, write the request as a message for its owner.
- Shared files (`package.json`, lock file, this file): announce in team chat before editing.
- Give a short plan before large changes. Build in small steps and run them.
- Never print, log or commit `SARVAM_API_KEY`. `.env.local` stays in `.gitignore`.
- All operational data is synthetic. Label sample replies, cached results and simulated history in the UI.
- The AI ranks; the lead decides. The app gives operators no repair steps.
- Do not claim something works until you have run it.

## Git

- Branches: `kabilan/*`, `karthi/*`, `vishnu/*`.
- Commit small. Before merging: pull `main`, rebase, `npm run build`, then merge.
- Merge at every handoff. `main` must always build.
- Add one line to `AI-LOG.md` per notable prompt: person, ask, result, what you corrected.

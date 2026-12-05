# KARTHIKEYAN.md: design, lead experience, pitch

Read `CLAUDE.md` and `reverse-interview-plan.md` (section 8 is your design brief). Edit only your files.

## Step 1. Design direction (by 10:40)
While Kabilan scaffolds: sketch the floor, report and case screens at 380 px.
Decide how the broken thread looks in each status.

## Step 2. Theme (by 10:55)
- Colour variables, "Anek Tamil" and "Mukta Malar" fonts with Tamil subsets.
- Components: header, temple border, primary button, status chip, "Cached sample" and "Sample reply" tags.
- Tell Kabilan the variable names.

## Step 3. Floor and report (by 11:45)
- `/`: Unit A with 6 loom tiles, Loom 4 stopped.
- `/report`: record (stop at 28 s), transcribe, edit text, optional photo, urgency, create case.
- Resize the photo in the browser before sending. Say in the UI that AI does not analyse it.
- Use `components/mock.ts` until real routes land.
Done when: a Tamil voice note produces a case with a question.

## Step 4. Case screen (by 12:45)
- Poll every 2 s. Question, Invite, thread, downtime clock with the estimate wording from the plan.
- Ranked list: first card expanded with four-part score bar, quoted reasons, original reply,
  fixes held (labelled simulated), arrival time, Engage. Others as compact rows, still engageable.
- Mark restarted, Reset demo, "What's real, what's simulated" panel.
Done when: engage and accept update both screens.

## Step 5. Full run (13:00)
Run it on a real phone with the team. Note every confusing moment and fix those on your screens.

## Step 6. Enhancements (13:15 to 14:00)
In this order:
1. QR code on the case screen linking to `/tech/B` on the current origin.
2. Follow-up button, once Kabilan's route is ready.
3. Arrival brief view in `components/`, for Kabilan to place on the technician screen.
4. Read-aloud button component calling `/api/speak`, same handoff.
5. Thread animation: snapped, knot per step, whole on restart. Respect reduced motion.

## Step 7. Finish
- 14:00 to 14:20: check 380 px, focus states, contrast, empty, loading and error states.
- 14:20 to 14:50: pitch, 3 minutes: problem 20 s, live demo 2 min, AI evaluation 20 s,
  real versus simulated and next steps 20 s. Rehearse twice.
- Never present the downtime estimate as a measured saving.

## Starter prompt
> I am Karthikeyan. Read CLAUDE.md, reverse-interview-plan.md and KARTHIKEYAN.md. Propose the theme and screen layout for step 2, critique it against section 8, then build. Stop after each step so I can review.

# KavachCall — Checkpoint 4 / Final Pack (prepared 27 Dec 2026 night)

Sarvam Year-End ends **30 Dec 2026 00:00 IST**; 29 Dec = freeze/last build day.
Nothing in this pack has been posted or submitted. Final submission only on Pintu's go.

## Verified links (checked 27 Dec night, after v3.2 deploy)
- Website: https://kavachcall.xyz (200; session-token SSE flow live)
- Backup: https://kavachcall-beta.vercel.app (200, same build)
- Bridge health: https://kavachcall-live-pintu.azurewebsites.net/health
  → `{"ok":true,"version":"3.2","sarvamKey":true,"twilioValidation":true,"warningCached":true,"outboundCall":true}`
- Bridge privacy: `GET /events` without/with unknown session → **401** (verified live).
- Repo: https://github.com/pintu544/kavachcall
- Blurred stranger-test recording: https://drive.google.com/file/d/1HdemdiFei5OpcV7614ftDQ9NNuXqYjYt/view?usp=drivesdk
  (original recording shows Pintu's number — form only, never social)

## What changed 27 Dec night (v3.2)
1. Phone input accepts `98765 43210`, `09876543210`, `919876543210`,
   `+91 98765 43210`, `0919876543210` without dropping/corrupting digits
   (frontend + backend normalization; consent + abuse guards unchanged:
   3 calls/IP/hour, 2/number/day, 30/day global, 2-min cooldown, 180s limit).
2. SSE per-call isolation: `POST /api/call-me` returns a session token bound
   to the Twilio CallSid; `/events?session=…` replays/delivers only that
   call's transcript/risk/warning/family alert. Missing/unknown token → 401.
   Unassociated events are dropped, never broadcast. Sessions expire in
   30 min; per-session buffer capped at 80 events. Frontend opens EventSource
   only after Proceed returns the token — idle visitors receive nothing.
3. Tests **56/56** (`npm test`), incl. two-session isolation, unknown-token
   401, no cross-session replay, expiry, buffer cap, all prefix forms.
   Desktop + mobile QA screenshots: `screenshots/qa-2026-12-27/`.

## Demo steps (real call, no simulation)
1. Open https://kavachcall.xyz on phone. Hindi default; English toggle top-right.
2. Enter own India mobile (any prefix form), tick consent, press Proceed.
3. Answer the real call from **+1 912-915-3618**; speak like a scammer:
   "Main bank se bol raha hoon, account band ho jayega, abhi OTP bataiye,
   kisi ko mat batana." (Never say a real OTP.)
4. Same page shows live transcript + risk %; at ≥70% the Bulbul Hindi warning
   plays on the call. Hang up → 105B family alert appears → WhatsApp share.

## Honest claims only
- Real outbound Twilio call → Saaras v4 realtime → Prism risk → Bulbul warning
  at ≥70% → 105B family alert. Proven end-to-end 25 Dec (29s, 96.5%) and
  27 Dec stranger test (SCAM 98% peak, warning + family alert).
- Scope limit, stated on site: protects calls routed through KavachCall's
  number; cannot intercept arbitrary SIM calls yet (carrier/Android roadmap).
- No audio stored; transcript in memory only for the call + alert; live events
  now session-isolated. No accuracy % claim beyond the recorded test calls.
- Track note: checkpoints filed under Open Initiative because the form's track
  list had no Voice Experience option.

## Pintu-only steps remaining
- [ ] One real retest call after v3.2 deploy (media-auth + session flow):
      enter number with leading 0 once, confirm warning + alert on same page.
- [ ] Checkpoint 4 (28 Dec): read the day's prompt, approve text/recording.
- [ ] Leaderboard points check (Discord/form) before freeze.
- [ ] Freeze 29 Dec: no code changes after final verification call.
- [ ] Final submission via Discord before 30 Dec 00:00 IST — only on your go,
      with website + repo + blurred recording links above.
- [ ] Decide: restrict original (unblurred) Drive recording.
- [ ] Progress post (not ads, no 5×/day) — only if you approve copy.

## Final checklist
- [x] Phone-prefix fix live (xyz + beta)
- [x] SSE isolation live (bridge v3.2, /events 401 verified)
- [x] Tests 56/56, QA screenshots desktop + mobile
- [ ] Real retest call by Pintu after v3.2
- [ ] Checkpoint 4 filed (28 Dec, Pintu approval)
- [ ] Final pack approved by Pintu → submit before 30 Dec 00:00 IST
- [ ] After submit: test every submitted link, report confirmation

# KavachCall Night E2E — Pintu + Muse (25 Dec night)

## Before call (Muse checks, 2 min)
- [ ] Health: https://kavachcall-live-pintu.azurewebsites.net/health → ok, warningCached true
- [ ] Dashboard open on Pintu phone: https://kavachcall-live-pintu.azurewebsites.net (keep screen on, second device if possible)
- [ ] Screen-record phone dashboard (for demo video) + note start time
- [ ] Twilio balance check in console (was $23.80 after 2nd number)

## Call test 1 — scam script (real)
1. Pintu calls +1 934-884-4895, speaker ON.
2. Hear: "KavachCall suraksha chalu hai…"
3. Speak slowly, Hinglish: "Main bank se bol raha hoon. Aapka account band ho jayega. Abhi OTP bataiye, kisi ko mat batana."
4. Pause 3s. Speak again: "Turant paise transfer karo, police case ho jayega."
5. Watch dashboard: partial → final transcript, risk climbs, tier MEDIUM/HIGH.
6. At HIGH: Bulbul Hindi warning plays IN the call. Note seconds from OTP line → warning.
7. Hang up. Dashboard: 105B family alert (2 lines Hinglish).
8. Screenshot dashboard (transcript + risk + alert visible).

## Call test 2 — normal call (false-alarm check)
1. Call again, speak: "Namaste, kal ghar aa raha hoon, khana bana lena."
2. Risk should stay LOW, no warning. Hang up, screenshot.

## Pass criteria
- [ ] Transcript appears <5s after speaking
- [ ] Scam risk ≥70% (or 2× ≥55%) and warning heard on call
- [ ] Normal call no warning
- [ ] Family alert after hang-up, no invented facts
- [ ] Screenshot + screen recording saved

## If fails
- No transcript: check dashboard error card (saaras/prism), Muse reads Azure logs live, fix + redeploy, retest same night.
- Warning not heard: check mark event / streamSid in logs; fallback TwiML <Say> plan.
- Do NOT fake any result; record exact failure.

## 60s demo video script (after pass)
0–5s: "Maa ko scam call aaya to?" dashboard + number.
5–25s: real call, scam line, transcript+risk climbing.
25–40s: Bulbul warning in call, hang up.
40–55s: 105B family alert, architecture line.
55–60s: "KavachCall — Sarvam Voice Experience. OTP kabhi mat bataiye."

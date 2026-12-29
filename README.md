# KavachCall — Maa ko scam call se bachao

**Sarvam Year-End Hackathon · Open Initiative** (checkpoints filed under Open Initiative; final track per Discord form)

A real phone-call shield for Indian families. When a suspicious call comes in, KavachCall listens live, transcribes code-mixed speech, scores coercion risk, speaks a warning *during the call*, and sends the family a plain-language alert after hang-up. No dummy data in the live flow.

## Try it (real call, no simulation)
1. Open https://kavachcall.xyz (or https://kavachcall-beta.vercel.app) and follow the step-by-step guide.
2. Enter your 10-digit India mobile number, tick consent, press **Proceed**. KavachCall places a real outbound Twilio call to you from **+1 912-915-3618** — you pay nothing.
3. Answer and speak like a scammer (Hinglish works): demand an OTP, threaten account closure, tell the listener not to tell anyone.
4. Watch the same page: live transcript → Prism risk % → at ≥70% a Bulbul warning in your selected language plays back on the call → hang up and a family alert appears (Sarvam 105B writes it, Mayura translates it into your selected language).
- Live dashboard: https://kavachcall-live-pintu.azurewebsites.net
- Recorded real-call proof: 29s outbound test, Prism 96.5%, Bulbul warning played, 105B family alert, 25 Dec.
- **Blurred stranger-test recording (27 Dec):** https://drive.google.com/file/d/1HdemdiFei5OpcV7614ftDQ9NNuXqYjYt/view?usp=drivesdk — peak risk shown was 98% in that one test (an observed score, not an accuracy claim).
- Judges need an India mobile number to receive the outbound test call. The family alert appears on the page; forwarding it to family (e.g. WhatsApp share button) is manual today — no automatic family message is sent.

> Honest scope: KavachCall protects calls routed through its Twilio number. It cannot intercept arbitrary calls on a personal SIM — that needs carrier/Android call-screening integration, which is the roadmap.

## Build log — v3.2 retest evidence (28 Dec 2026)
- **Real retest call passed on 28 Dec 2026:** a leading-`0` India mobile number was entered on kavachcall.xyz, a real outbound call was received, a suspicious bank/OTP script was spoken, and the live page showed risk **above 93%** with the warning and family-alert flow working as expected. This was a real call, not a simulation.
- **Phone prefix fix:** plain 10-digit, `0`, `91`, `+91`, and `091` forms are normalised in both the website and the bridge without dropping digits. Consent and abuse guards are unchanged.
- **Per-call SSE isolation:** `POST /api/call-me` returns a session token bound to that call; `/events?session=…` replays and delivers only that call's transcript, risk, warning, and alert. Missing or unknown tokens return 401, so idle visitors and other callers receive no call events.
- **Tests at v3.2:** `npm test` — **56/56 passing** (now 84/84 at v3.4, see Languages), including prefix forms, two-session SSE isolation, unknown/missing-token 401, no cross-session replay, session expiry, and buffer cap.

## Languages — v3.3 (28 Dec 2026), Mayura alert translation v3.4 (29 Dec 2026)
Warning language selector on kavachcall.xyz: **Hindi, English, Marathi, Bengali, Tamil, Telugu, Gujarati, Kannada, Punjabi, Malayalam, Odia** (10 Indian languages + English). The selected language is sent with the call request, used for the greeting, both Bulbul warnings (v4 Flash; v3 for Malayalam/Odia), and the family alert. Saaras realtime transcription stays on auto language detection. Every language's warning text was verified live against the Bulbul API (HTTP 200 with audio) on 28 Dec 2026. Tests: **84/84** at v3.4.

**v3.4 Mayura (29 Dec 2026):** Sarvam 105B writes the family alert in English, then **Mayura (`mayura:v1`, modern-colloquial, fully-native script)** translates it into the selected language; English skips translation and any Mayura failure falls back to the English alert, so the alert is never lost. A real non-English retest call is the final proof step today — until it passes, treat Mayura as deployed-in-code, not yet call-proven.

## How it works
```
Caller ──► Twilio number ──► POST /twiml (signature-validated)
                              └─ <Connect><Stream> μ-law 8 kHz
                                   │
                                   ▼
                         Saaras v4 realtime ASR (auto language, codemix)
                                   │ final transcript window
                                   ▼
                         Sarvam Prism coercion score (0–1)
                                   │ risk ≥ 0.70
                                   ▼
                         Bulbul warning in selected language ──► played on the call
Hang-up ──► Sarvam 105B alert ──► Mayura translation (selected language) ──► own session only (SSE /events?session=…)
```

Sarvam products used in the live flow: **Saaras v4** (realtime STT), **Prism** (decisions), **Bulbul v4 Flash / v3** (TTS warning), **Sarvam 105B** (family alert), **Mayura** (alert translation into the selected language, English fallback). Telephony: Twilio Media Streams.

## Code
- `live/server.mjs` — real Twilio bridge: TwiML + signature validation, Media Streams ⇄ Saaras WS, Prism scoring, Bulbul warning injection (WAV→μ-law 8 kHz), per-call session-isolated SSE (token bound to CallSid, unknown token 401, no cross-call replay), rate limit.
- `public/index.html` — website (Vercel): step-by-step guide, consent + number form, Proceed calls `POST /api/call-me` on the live bridge, live transcript/risk/alert over session-isolated SSE opened only after Proceed.
- `POST /api/call-me` (live bridge) — real outbound Twilio call: India-mobile validation, explicit consent, abuse guard (3 calls/IP/hour, 2/number/day, 30/day global, 2-min cooldown), 180s time limit, masked number in events.
- `live/test.mjs` — tests: μ-law encode, WAV conversion, TwiML, Twilio signature valid/invalid.

## Run
```bash
cd live && npm ci
SARVAM_API_KEY=... TWILIO_ACCOUNT_SID=... TWILIO_AUTH_TOKEN=... TWILIO_FROM_NUMBER=+1... PORT=8787 npm start
npm test   # 84/84
```
Point a Twilio number's voice webhook (HTTP POST) at `https://<your-host>/twiml`.

## Privacy & safety
- No raw audio stored; transcript window kept in memory only for the call + alert.
- Caller number masked; live transcript/risk/alert are delivered only to the session that started that call (30-min expiry, capped buffer). Idle visitors receive no call events.
- Twilio signature validation on; unsigned requests get 403.
- Warning threshold 70% with hysteresis, max 3 warnings per call, 60s cooldown.
- Outbound test calls only with explicit consent to the entered India number; rate/abuse caps above.

## Roadmap
Android CallScreening companion, trusted-contact WhatsApp alert, carrier partnership for SIM-level protection.

Built by Pintu Kumar for the Sarvam Year-End Hackathon (25–30 Dec 2026).

# KavachCall — Maa ko scam call se bachao

**Sarvam Year-End Hackathon · Voice Experience track**

A real phone-call shield for Indian families. When a suspicious call comes in, KavachCall listens live, transcribes code-mixed speech, scores coercion risk, speaks a warning *during the call*, and sends the family a plain-language alert after hang-up. No dummy data in the live flow.

## Try it (real call)
- Live dashboard: https://kavachcall-live-pintu.azurewebsites.net
- Call **+1 912-915-3618** and speak like a scammer (Hinglish works): demand an OTP, threaten account closure, tell the listener not to tell anyone.
- International number — if your plan cannot call US numbers, use the recorded real-call proof instead (29s outbound test, Prism 96.5%, Bulbul warning played, 105B family alert, 25 Dec). Watch the dashboard: live transcript → Prism risk % → at ≥70% a Bulbul Hindi warning plays back on the call → hang up and a Sarvam 105B family alert appears.
- Web demo (simulated incoming-call screen, live Prism/Bulbul/105B APIs): https://kavachcall-beta.vercel.app

> Honest scope: KavachCall protects calls routed through its Twilio number. It cannot intercept arbitrary calls on a personal SIM — that needs carrier/Android call-screening integration, which is the roadmap.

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
                         Bulbul v4 Flash Hindi warning ──► played on the call
Hang-up ──► Sarvam 105B family alert ──► live dashboard (SSE /events)
```

Sarvam products used: **Saaras v4** (realtime STT), **Prism** (decisions), **Bulbul v4 Flash** (TTS warning), **Sarvam 105B** (family alert). Telephony: Twilio Media Streams.

## Code
- `live/server.mjs` — real Twilio bridge: TwiML + signature validation, Media Streams ⇄ Saaras WS, Prism scoring, Bulbul warning injection (WAV→μ-law 8 kHz), SSE dashboard, rate limit 30/min/IP.
- `public/index.html` + `api/[...path].js` — web demo (Vercel): simulated call screen wired to live Prism/Bulbul/105B endpoints, keys server-side only.
- `live/test.mjs` — tests: μ-law encode, WAV conversion, TwiML, Twilio signature valid/invalid.

## Run
```bash
cd live && npm ci
SARVAM_API_KEY=... TWILIO_AUTH_TOKEN=... PORT=8787 npm start
npm test   # 5/5
```
Point a Twilio number's voice webhook (HTTP POST) at `https://<your-host>/twiml`.

## Privacy & safety
- No raw audio stored; transcript window kept in memory only for the call + alert.
- Caller number masked on the dashboard.
- Twilio signature validation on; unsigned requests get 403.
- Warning threshold 70% with one warning per call (no nagging loop).

## Roadmap
Android CallScreening companion, trusted-contact WhatsApp alert, per-language warning voice (Tamil/Telugu/Bengali), carrier partnership for SIM-level protection.

Built by Pintu Kumar for the Sarvam Year-End Hackathon (25–30 Dec 2026).

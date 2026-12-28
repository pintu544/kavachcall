# KavachCall Architecture (real, no dummy)

```mermaid
flowchart LR
  A[Real phone call<br/>+1 912-915-3618] -->|Twilio Media Streams<br/>mulaw 8kHz| B[Azure Node bridge<br/>kavachcall-live-pintu]
  B -->|WebSocket codemix| C[Saaras v4 realtime<br/>partial + final transcript]
  C --> D[Rolling 45s window<br/>+ signal pre-screen]
  D -->|every ≥2s, throttled| E[Prism coercion score]
  E -->|high ≥70% or<br/>2x medium >=55%| F[Bulbul v4 Flash<br/>warning in selected language (11 languages)]
  F -->|mulaw back on call| A
  E --> G[Live dashboard SSE<br/>risk meter + transcript]
  B -->|hang-up| H[Sarvam 105B<br/>family alert in selected language]
  H --> G
```

## Latency choices
- Bulbul warning audio pre-generated at server start and cached as mulaw8k — warning plays without a TTS round-trip.
- Keyword signal pre-screen (OTP/PIN/UPI/bank/police/urgency…) triggers Prism on partial transcript, not only final.
- Prism throttled to 1 call / 2s per call, 5s timeout; transcript still shown if Prism is throttled/fails.
- Media frames buffered (max 250) until Saaras WS opens; one automatic Saaras reconnect.

## Risk policy (hysteresis)
- Low <45% · Medium 45–69% · High ≥70%.
- Warn immediately at ≥70%, or after 2 consecutive scores ≥55%.
- Max 3 warnings per call, 60s cooldown — no warning spam.
- Honest scope: protects calls routed through the KavachCall number. SIM/carrier-level interception is roadmap (Android CallScreening / carrier), not claimed today. Saaras realtime has no diarization; demo does not claim speaker separation.

## Security
- Twilio signature validation (HMAC-SHA1, timing-safe) on POST /twiml; unsigned = 403.
- Rate limit 60/min/IP, 64KB body cap, security headers, secrets only in Azure app settings / Doppler, never in repo.
- Caller number masked on dashboard; no raw audio stored.

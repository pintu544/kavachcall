# KavachCall Live Bridge v3.4
Real call: Twilio +1 912-915-3618 -> Media Streams mulaw8k -> Saaras v4 realtime codemix -> rolling 45s window + signal pre-screen -> Prism coercion (throttled 2s, hysteresis warn >=70% or 2x>=55%, max 3, 60s cooldown) -> Bulbul warning in selected language (11 languages: 10 Indian + English; v4 Flash, v3 for Malayalam/Odia) back on call -> hang-up 105B family alert -> Mayura translation into selected language (English fallback). Dashboard SSE risk meter/transcript/alert. Sahayak separate number +1 920-795-7764, no conflict.
Live: https://kavachcall-live-pintu.azurewebsites.net  Health /health  TwiML POST /twiml (signature validated)
Tests: node test.mjs (84/84 at v3.4). Architecture: ARCHITECTURE.md. Night e2e: NIGHT-E2E-CHECKLIST.md.
Secrets in Azure app settings only. No raw audio stored, caller masked.

# KavachCall Live Bridge v2
Real call: Twilio +1 934-884-4895 -> Media Streams mulaw8k -> Saaras v4 realtime codemix -> rolling 45s window + signal pre-screen -> Prism coercion (throttled 2s, hysteresis warn >=70% or 2x>=55%, max 2, 60s cooldown) -> pre-cached Bulbul v4 Flash Hindi warning back on call -> hang-up 105B family alert. Dashboard SSE risk meter/transcript/alert. Sahayak separate number +1 920-795-7764, no conflict.
Live: https://kavachcall-live-pintu.azurewebsites.net  Health /health  TwiML POST /twiml (signature validated)
Tests: node test.mjs (17/17). Architecture: ARCHITECTURE.md. Night e2e: NIGHT-E2E-CHECKLIST.md.
Secrets in Azure app settings only. No raw audio stored, caller masked.

# KavachCall Live Bridge
Twilio `<Connect><Stream>` μ-law/8kHz -> Saaras v4 realtime WS (encoding=mulaw, sample_rate=8000, auto, codemix) -> Prism risk on final transcript -> >=70% Bulbul v4 Flash warning converted WAV->μ-law 8kHz, played back on the same call. Hang-up -> Sarvam 105B family alert. Dashboard: GET / (SSE /events). TwiML: POST /twiml (Twilio signature validated). Health: /health.
Run/tests: see ../README.md. Needs a public HTTPS host with WebSockets; set SARVAM_API_KEY and TWILIO_AUTH_TOKEN as host env vars, never in code.

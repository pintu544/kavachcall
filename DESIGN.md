# KavachCall — visual language (redesign 27 Dec 2026)

Audience: Indian parents/families, Hinglish (aap-form), scam fear, low trust in
unknown sites asking for a phone number. Daylight phone use, often outdoors.

Direction (all-7-seat review 27 Dec 2026 — Muse, Codex, Kiro, Cursor, Grok,
Devin agreed; Antigravity quota-blocked; impeccable + ui-ux-pro-max):
PhonePe/GPay light trust cards + Truecaller verdict colours + WhatsApp
simplicity. Dark WhatsApp-clone phone column killed: it read as phishing and
buried the form below a 4-step guide.

- Light bg #f3f6f4, white cards, ink #12201a, navy #0b3a5b header band,
  brand green #0b6e4f, verdict green #0b7a3b / amber #b45309 / red #c1121f.
- Large type, floor 15px: H1 34/44px, sub/body 17.5–18px, consent 16.5px,
  phone digits 24px, Proceed 20px/60px tall, live risk 40px word+% (never
  colour alone; "Abhi kam khatra", never false "Safe").
- Form first (number + consent + Proceed above the fold on mobile), guide
  after. Caller ID +1 912-915-3618 and "koi paisa nahi lagega" prominent
  before the button; trust chips: asli call, free, audio save nahi, OTP
  kabhi nahi maangenge. Honest scope line under the form: only calls routed
  through KavachCall's number, SIM calls not yet covered.
- Live panel hidden until own Proceed (idle visitors see no one else's
  transcript; SSE events ignored client-side until own call — backend
  per-call isolation still owed). Family alert appears only after hang-up,
  read-first, then WhatsApp share.
- Desktop: 1120px two columns (form/guide left, sticky live right), no phone
  bezel. System Roboto stack = authentic Android, zero font download on slow
  networks. No simulation, no fake transcript, no invented claims.

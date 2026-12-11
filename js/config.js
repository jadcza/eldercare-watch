/* ===========================================================
   ElderCare Watch – main configuration
   Change the app name, thresholds, SMS provider and defaults here.
   (Everything in Admin > Settings is saved on top of these defaults.)
   =========================================================== */
window.APP_CONFIG = {
  appName: "ElderCare Watch",
  tagline: "Smartwatch health monitoring & medication care",
  country: "Ghana",
  mapCenter: [6.6885, -1.6244],      // Kumasi. Accra is [5.6037, -0.1870]
  mapZoom: 8,

  // How often the (simulated) watch sends a reading, in milliseconds
  telemetryIntervalMs: 3000,

  // Default language for voice messages: "tw" (Twi) or "en" (English)
  defaultVoiceLang: "tw",

  // Medication: minutes after the dose time before a dose counts as MISSED
  missedDoseGraceMinutes: 30,

  // Don't repeat the same alert for the same patient within this many minutes
  alertCooldownMinutes: 3,

  // Default vital-sign thresholds (each patient can override these in Admin)
  thresholds: {
    hr:      { low: 50,   high: 110,  critLow: 40,  critHigh: 130 },  // beats/min
    spo2:    { low: 94,   critLow: 90 },                              // %
    temp:    { low: 35.5, high: 37.8, critHigh: 39.0 },               // °C
    bpSys:   { high: 150, critHigh: 180, low: 90 },                   // mmHg
    battery: { low: 20 }                                              // %
  },

  // SMS provider. mode "simulate" never sends real SMS – it only writes to the SMS Outbox.
  // Change in Admin > SMS settings (saved in the browser). For real use, send SMS from a
  // server so API keys are never exposed in the browser – see docs/DEVICE_API.md.
  sms: {
    mode: "simulate",          // "simulate" | "live"
    provider: "arkesel",       // "arkesel" | "hubtel" | "twilio"
    senderId: "ElderCare",
    arkesel: { apiKey: "" },
    hubtel:  { clientId: "", clientSecret: "" },
    twilio:  { accountSid: "", authToken: "", fromNumber: "" },
    notifyCaretakerOn: ["red", "amber"],
    notifyClinicianOn: ["red"],
    clinicianPhone: "0200000099"   // SAMPLE number (on-call nurse line)
  },

  // Simulated smartwatches (turn off when real watches send data)
  simulatorOn: true,
  // Optional: poll a backend that returns the latest real watch readings (see docs/DEVICE_API.md)
  deviceFeed: { enabled: false, url: "", intervalMs: 5000 }
};

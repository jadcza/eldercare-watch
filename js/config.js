/* ===========================================================
   ElderCare Watch – Post-Discharge edition – main configuration
   The HOSPITAL controls the app. Everything in Hospital Admin
   (hospital profile, thresholds, SMS, devices) is saved on top
   of these defaults.
   =========================================================== */
window.APP_CONFIG = {
  appName: "ElderCare Watch",
  tagline: "Hospital post-discharge monitoring watch",
  country: "Ghana",
  mapCenter: [6.6885, -1.6244],      // Kumasi. Accra is [5.6037, -0.1870]
  mapZoom: 8,

  // Hospital profile – set by Hospital Admin > Hospital profile.
  // DEFAULT IS A FICTIONAL DEMO HOSPITAL (fake phone numbers).
  hospital: {
    name: "Sankofa Demo Teaching Hospital",
    short: "SDTH",
    department: "Post-Discharge Remote Monitoring Unit",
    phone: "0300000100",            // FAKE demo number – ward / monitoring desk
    emergencyLine: "0300000199",    // FAKE demo number – 24h hospital emergency line
    address: "1 Demo Avenue, Kumasi (fictional)",
    location: { lat: 6.6955, lng: -1.6290 },
    color: "#0f766e"
  },

  // National emergency numbers (Ghana, Ministry of the Interior list, mint.gov.gh/emergency):
  // Ambulance 193, Police 191 / 18555, Fire 192, General emergency 112.
  emergencyNumbers: { ambulance: "193", general: "112", police: "191", fire: "192" },

  // How often the (simulated) watch sends a reading, in milliseconds
  telemetryIntervalMs: 3000,
  // Watch counts as OFFLINE when no reading arrives for this many minutes
  offlineMinutes: 2,
  // Default monitoring period options (days)
  monitoringPeriods: [14, 30, 60, 90],
  // Caretaker daily check-in: remind after this time if not done
  checkinReminderTime: "10:00",

  // Default language for voice messages: "tw" (Twi), "kus" (Kusaal) or "en" (English)
  defaultVoiceLang: "tw",

  // Medication: minutes after the dose time before a dose counts as MISSED
  missedDoseGraceMinutes: 30,

  // Don't repeat the same alert for the same patient within this many minutes
  alertCooldownMinutes: 3,

  // Hospital-wide default vital-sign thresholds. Condition templates and
  // per-patient settings (set by the hospital) override these.
  // ⚠ Demo values only – real thresholds must be set by clinicians.
  thresholds: {
    hr:      { low: 50,   high: 110,  critLow: 40,  critHigh: 130 },  // beats/min
    spo2:    { low: 94,   critLow: 90 },                              // %
    temp:    { low: 35.5, high: 37.8, critHigh: 39.0 },               // °C
    bpSys:   { high: 150, critHigh: 180, low: 90 },                   // mmHg
    battery: { low: 20 }                                              // %
  },

  // SMS provider. mode "simulate" never sends real SMS – it only writes to the SMS Outbox.
  sms: {
    mode: "simulate",          // "simulate" | "live"
    provider: "arkesel",       // "arkesel" | "hubtel" | "twilio"
    senderId: "SDTH-Care",
    arkesel: { apiKey: "" },
    hubtel:  { clientId: "", clientSecret: "" },
    twilio:  { accountSid: "", authToken: "", fromNumber: "" },
    notifyCaretakerOn: ["red", "amber"],
    notifyClinicianOn: ["red"],
    clinicianPhone: "0300000101"   // FAKE demo number (on-call monitoring nurse)
  },

  // Simulated smartwatches (turn off when real watches send data)
  simulatorOn: true,
  // Optional: poll a backend that returns the latest real watch readings (see docs/DEVICE_API.md)
  deviceFeed: { enabled: false, url: "", intervalMs: 5000 }
};

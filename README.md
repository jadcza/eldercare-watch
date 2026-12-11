# ElderCare Watch – hospital-managed post-discharge monitoring (demo)

**Live demo:** https://jadcza.github.io/eldercare-watch/  ·  previous version (v1): git tag `v1-eldercare` / branch `v1`

ElderCare Watch is a **hospital-recommended smartwatch programme for patients sent home after discharge**. The hospital enrols each patient and pairs a watch. It sets the monitoring period, alert limits, medicines, follow-up visits and the first-aid cards the family sees. The **caretaker** at home gets a simple, picture-first screen. It shows big icons, colour plus a symbol, one "what to do now" action and a voice message in Twi, Kusaal or English. Every alarm opens the matching **first-aid card** with tap-to-call buttons.

It is a static web app with no build step and relative paths. Open `index.html` through any web server (GitHub Pages works).

> ⚠️ **Demo / prototype only. This is not a certified medical device.** All patients, staff, phone numbers and the hospital ("Sankofa Demo Teaching Hospital") are fictional. The first-aid cards are general guidance and do not replace emergency services or professional training.

## Roles (demo, tap a name, no passwords)
| Role | What they can do |
|---|---|
| **Hospital Admin** | Hospital dashboard (risk, day X of N, device status), enrol and discharge patients, pair and unpair watches, watch inventory, hospital profile and phone numbers, staff and caretaker accounts, condition templates, default alert limits, SMS provider, voice phrases, device feed, audit log, CSV exports, reset demo |
| **Discharge Coordinator** (nurse) | Enrol patients, monitoring plan, pair watches, caretakers, first-aid cards, consent, medicines and appointments, end monitoring, exports. Clinical alert limits are locked for this role. |
| **Clinician** (doctor / nurse) | Triage by readmission risk, alert queue (acknowledge, attend, resolve), caretaker check-in review, patient record (discharge summary, vitals charts, map, medicines, appointments, notes), per-patient alert limits, end-of-monitoring report |
| **Caretaker** (family) | "My people" screen with one big *what to do now*, alarms with voice and a first-aid card, a daily picture check-in, a simple care plan (danger signs, wound, activity, diet, medicines, visits), the first-aid library (cards chosen by the hospital), and Call 193 / hospital buttons |

Caretakers cannot open the full clinical record or any management page.

## Post-discharge model
* **Discharge record**: admission and discharge dates, ward, diagnosis, summary, responsible doctor.
* **Monitoring plan**: 14, 30, 60 or 90 days, shown as "Day X of N". Ending monitoring unpairs the watch, sends it to *cleaning*, closes the alerts, sends SMS to caretakers and produces a printable **end-of-monitoring report**.
* **Condition templates** (`js/conditions.js`): post-surgery, heart failure, stroke, diabetes, hypertension, COPD and post-delivery. Each pre-fills the alert limits, danger signs, wound, activity and diet advice, and first-aid cards.
* **Medicines** with reminders (Taken / Missed), and **follow-up appointments** with automatic reminders the day before (after 08:00) and on the day. Attended and missed visits are recorded.
* **Daily caretaker check-in**: 6 picture questions (pain faces, breathing, wound, eating, walking, mood). Worrying answers raise an amber or red alert, always SMS the clinician, and show the right first-aid card.
* **Readmission risk flag** (demo score, not validated): condition, age, recent red alerts, adherence, missed visits and worrying check-ins.
* **Device status**: battery, last sync, worn or not worn, offline after `offlineMinutes` with no data.
* **Consent record** and an **audit log** of every hospital action. **CSV export** covers patients, alerts, check-ins, appointments, audit and readings.

## First-aid cards (`js/firstaid.js`)
There are 12 cards, each with an inline SVG pictogram per step, "do not" points and Call buttons (**Ghana: Ambulance 193, General emergency 112, Police 191, Fire 192**, from mint.gov.gh/emergency).

| Card | Source basis |
|---|---|
| CPR (hands-only) | American Heart Association & American Red Cross |
| Fall | St John Ambulance & American Red Cross |
| Choking | American Red Cross & St John Ambulance |
| Chest pain | American Heart Association & St John Ambulance |
| Stroke (FAST) | American Red Cross, stroke FAST messaging (WHO) |
| Collapse / fainting | St John Ambulance & American Red Cross |
| Low blood sugar | St John Ambulance (hypoglycaemia) |
| Fever | American Red Cross & St John Ambulance |
| Severe bleeding / wound | American Red Cross & St John Ambulance |
| Breathing difficulty | American Red Cross & St John Ambulance |
| Seizure | St John Ambulance & American Red Cross |
| Burns | American Red Cross & St John Ambulance |

Alarm to card mapping: fall → Fall, SOS / low heart rate → Collapse, high heart rate → Chest pain, low SpO₂ → Breathing, fever → Fever, very high BP → Stroke. An alarm always shows its card. The library shows only the cards the hospital chose for that patient. **The step text is English. A clinician or first-aid trainer must review the cards before real use. Twi and Kusaal titles and lines are drafts.**

## What is simulated
* Smartwatch readings: `Engine.simTick()` (js/engine.js), every 3 s for each *active, paired* patient. Clinicians can trigger scenarios (fall, SOS, high HR, low SpO₂, fever, high BP, wandering, low battery, **not worn**, **offline**) from the patient page.
* SMS: `sms.mode: "simulate"` writes to the outbox only.
* Logins: these are demo profiles. Data lives in browser localStorage (prefix `ecw_v2_`, schema 2). Admin → Data → *Reset demo* restores the seed data.

## Where to configure
| What | File / place |
|---|---|
| Hospital name, phones, address, colour | `js/config.js → hospital` (or Admin → Hospital profile) |
| Emergency numbers | `js/config.js → emergencyNumbers` |
| Monitoring periods, offline minutes, check-in time | `js/config.js` |
| Condition templates | `js/conditions.js` (or Admin → Templates to view) |
| First-aid cards and pictograms | `js/firstaid.js` |
| Default alert limits | `js/config.js` (or Admin → Thresholds); per patient: Manage → Alert limits (clinician / admin) |
| SMS provider (Arkesel / Hubtel / Twilio) | `js/config.js → sms` (or Admin → SMS provider). Code: `js/sms.js` |
| Voice phrases | `js/phrases.js`; audio is in `audio/<lang>/<key>.mp3` |
| Real watch data | `docs/DEVICE_API.md`, Admin → Device feed |

Code layout: `store.js` (data), `engine.js` (rules, simulator, reminders, risk), `ui-core.js` (shared UI, router, alarms), `ui-care.js` (caretaker), `ui-clinic.js` (clinician), `ui-admin.js` (hospital admin).

## ⚠️ Language check needed
The **Twi** and especially the **Kusaal** phrases are drafts. **Native speakers must check `js/phrases.js` and the first-aid titles in `js/firstaid.js`.** Ideally they should record each message as `audio/<lang>/<key>.mp3`.
The current mp3 files are machine-generated with Meta MMS-TTS (`facebook/mms-tts-aka`, `mms-tts-kus`, `mms-tts-eng`). That model is licensed **CC-BY-NC 4.0**, so it is for non-commercial demo use only. To regenerate, run `/workspace/tools/ttsenv/bin/python tools/make_audio.py tw kus en` (existing files are skipped; set `FORCE=1` to redo them). If a file is missing, the browser falls back to speechSynthesis.

## Sound language (for caretakers who can't read)
* 🚨 Red: siren, then the voice message ×3, then the first-aid card
* ⚠️ Amber: beep-boop, then the voice message ×2
* 💊 Medicine / 📅 appointment: chime, then the voice message
* ✅ OK: two soft notes

## Before real (non-demo) use
This demo has **no authentication and no server**. Anyone with the link can open any role, and the data stays in one browser. Real hospital use needs all of the following:
* A backend with real accounts (hospital SSO or passwords plus 2FA) and role-based access enforced on the server
* An encrypted database and secure device ingest (see docs/DEVICE_API.md)
* Server-side SMS
* Backups and compliance with **Ghana's Data Protection Act, 2012 (Act 843)**
* Clinically approved alert limits and risk rules
* First-aid content reviewed by a qualified trainer
* Regulatory review (Ghana FDA) if it is marketed as a medical device

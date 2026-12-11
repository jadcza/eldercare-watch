# ElderCare Watch – IoT elderly health monitoring & medication adherence (demo)

This is a static web app with no build step. Open `index.html` through any web server.

## Roles (demo, no passwords)
* **Caretaker (family)**: big icons and colours, a loud alarm, and a voice message in **Twi, Kusaal or English** (chosen per caretaker). Also shows the map, Taken/Missed buttons and a Call-nurse button.
* **Doctor / Nurse**: triage (🟢🟡🔴), alert queue (acknowledge / attend / resolve), charts, notes, visit requests and the SMS log.
* **Admin**: patients, watches, medication, caretakers (language, phone), thresholds, SMS provider, voice phrases, device feed, and resetting the data.

## What is simulated
* Smartwatch readings: `js/engine.js` → `simTick()`. Every 3 s per patient. You can trigger emergencies from the patient page.
* SMS: `sms.mode: "simulate"` writes to the outbox only.
* Logins: these are demo profiles.
* Data: stored in browser localStorage (`js/store.js`; swap `LocalAdapter` for an API adapter).

## Where to configure
| What | File / place |
|---|---|
| App name, map centre, thresholds, timings | `js/config.js` (or Admin → Thresholds) |
| SMS provider (Arkesel / Hubtel / Twilio) | `js/config.js → sms` (or Admin → SMS provider). Code: `js/sms.js` |
| Voice phrases (Twi / Kusaal / English) | `js/phrases.js`, a single editable file |
| Voice audio | `audio/<lang>/<key>.mp3` (e.g. `audio/kus/fall.mp3`) |
| Real watch data | `docs/DEVICE_API.md`, Admin → Devices |

## ⚠️ Language check needed
The **Twi** and especially the **Kusaal (Kusaasi)** phrases are drafts. The Kusaal ones were assembled from dictionary words. **Have native speakers check and correct `js/phrases.js` before any real use.** Ideally they should also record each message and save it as `audio/<lang>/<key>.mp3`, using the same file names, to replace the machine voice.

The current mp3 files are machine-generated with Meta MMS-TTS (`facebook/mms-tts-aka`, `mms-tts-kus`, `mms-tts-eng`). That model is licensed **CC-BY-NC 4.0**, so it is for non-commercial demo use only. To regenerate after editing phrases, run:
`/workspace/tools/ttsenv/bin/python tools/make_audio.py tw kus en`
If an audio file is missing, the browser reads the text aloud with speechSynthesis. No real Twi/Kusaal browser voices exist, so this fallback sounds approximate.

## Sound language (for caretakers who can't read)
* 🚨 Red: siren, then the voice message ×3
* ⚠️ Amber: beep-boop, then the voice message ×2
* 💊 Medicine: 3-note chime, then the voice message
* ✅ OK: two soft notes

## Before real (non-demo) use
Add a backend (auth, database, server-side SMS, device API). Clinical thresholds must be set by clinicians.

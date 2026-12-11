# ElderCare Watch – Smartwatch ↔ Web App interface

## 1. Reading payload (JSON, one per 3–10 s)

```json
{
  "device_id": "EW-1001",
  "ts": "2026-11-04T10:15:00Z",
  "hr": 74, "spo2": 97, "temp": 36.6,
  "bp_sys": 128, "bp_dia": 82,
  "steps": 1520, "battery": 84,
  "fall": false, "sos": false, "worn": true,
  "lat": 6.6669, "lng": -1.6160, "gps_acc": 8
}
```

| Field | Type | Notes |
|---|---|---|
| device_id | string | **required**; the watch must be **paired** to an *active* monitored patient (Admin → Watches / Manage → Watch). Data from unpaired watches or ended patients is rejected. |
| ts | ISO-8601 | optional, defaults to receive time |
| hr | bpm | heart rate |
| spo2 | % | blood oxygen |
| temp | °C | skin/body temperature |
| bp_sys / bp_dia | mmHg | optional |
| steps | int | steps today |
| battery | % | watch battery |
| fall | bool | true once when a fall is detected (accelerometer) |
| sos | bool | true once when the SOS button is pressed |
| lat / lng / gps_acc | deg / deg / m | GPS fix |
| worn | bool | optional, default true. `false` = watch off the wrist (skin sensor). HR/SpO₂ can be null; raises an amber **not worn** alert |

Inside the web app every payload goes through `Engine.ingest(payload)` (js/engine.js). The simulator uses the same function, and it pauses for any watch that sent real data in the last 30 s.

### Pairing, offline and not-worn rules
* A watch is paired by the hospital at enrolment (or Manage → Watch). Ending monitoring unpairs it and marks it *cleaning*. Watch states: available, paired, cleaning, maintenance.
* **Offline:** if a paired watch sends nothing for `offlineMinutes` (js/config.js, default 2 in the demo; use around 15–30 in real life), an amber *Watch offline* alert is raised. It closes automatically when data arrives again.
* **Not worn:** `worn:false` raises an amber alert that closes when the watch is worn again.
* Every alarm carries `faCard` (first-aid card id). The caretaker screen opens that card.

## 2. Production design (needs a small backend; not in this static demo)

```
POST /api/v1/telemetry
Content-Type: application/json
X-Device-Key: <per-device secret>
<payload>
→ 202 {"ok":true}
```
or MQTT: topic `eldercare/<device_id>/telemetry`, QoS 1, same JSON.

The backend stores readings, runs the same threshold rules, sends SMS **server-side** (keeps API keys secret), and exposes:

```
GET /api/v1/latest   →  [ <newest payload per watch>, ... ]
```

Admin → Devices → "Poll" this URL, and the web app will display the real data. CORS must allow the web app's origin.

## 3. Example firmware (ESP32, Arduino)

```cpp
#include <WiFi.h>
#include <HTTPClient.h>
// sensors: MAX30102 (HR/SpO2), MLX90614 (temp), MPU6050 (fall), NEO-6M (GPS); or SIM800L for GSM
void sendReading(int hr, int spo2, float temp, bool fall, bool sos, double lat, double lng, int batt) {
  HTTPClient http;
  http.begin("https://your-server/api/v1/telemetry");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Key", DEVICE_KEY);
  char body[300];
  snprintf(body, sizeof(body),
    "{\"device_id\":\"EW-1001\",\"hr\":%d,\"spo2\":%d,\"temp\":%.1f,\"fall\":%s,\"sos\":%s,"
    "\"lat\":%.6f,\"lng\":%.6f,\"battery\":%d}",
    hr, spo2, temp, fall ? "true" : "false", sos ? "true" : "false", lat, lng, batt);
  http.POST(body);
  http.end();
}
```

## 4. Medication reminders on the watch
The schedule lives in the web app (Admin → Medication). In production, the backend pushes the next doses to the watch (e.g. `GET /api/v1/devices/<id>/schedule`), so the watch can vibrate, beep, and play the voice message even when offline. One press on ✓ sends `{"device_id":"EW-1001","dose_taken":"<dose id>"}`.

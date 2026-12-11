/* ===========================================================
   Engine: device ingest, alert rules, medication scheduler,
   smartwatch SIMULATOR and optional real device feed polling.
   Only one browser tab (the "leader") runs the engine so that
   several open tabs don't duplicate readings, alerts or SMS.
   =========================================================== */
(function () {
  const TAB = Math.random().toString(36).slice(2);
  const LEADER_KEY = Store.db.prefix + "leader";
  const lastReal = {};          // device_id -> time of last real (non-simulated) reading
  const sim = {};               // per patient simulator state (memory)

  /* ---------- helpers ---------- */
  const R = 6371000, toRad = d => d * Math.PI / 180;
  function distM(a, b) { const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const jitter = (v, s) => v + (Math.random() - 0.5) * 2 * s;
  const hhmm = (d) => d.toTimeString().slice(0, 5);
  function thresholdsFor(p) { const base = JSON.parse(JSON.stringify(Store.getSettings().thresholds)); const o = p.thresholds || {};
    Object.keys(o).forEach(k => base[k] = Object.assign(base[k] || {}, o[k])); return base; }

  /* ---------- leader election ---------- */
  function isLeader() {
    let cur = null; try { cur = JSON.parse(localStorage.getItem(LEADER_KEY)); } catch (e) {}
    const now = Date.now();
    if (!cur || cur.tab === TAB || now - cur.ts > 6000) { localStorage.setItem(LEADER_KEY, JSON.stringify({ tab: TAB, ts: now })); return true; }
    return false;
  }
  window.addEventListener("beforeunload", () => { try { const c = JSON.parse(localStorage.getItem(LEADER_KEY)); if (c && c.tab === TAB) localStorage.removeItem(LEADER_KEY); } catch (e) {} });

  /* ---------- DEVICE INGEST (the single entry point for watch data) ----------
     Payload format: see docs/DEVICE_API.md
     { "device_id":"EW-1001", "ts":"2026-11-04T10:15:00Z", "hr":74, "spo2":97, "temp":36.6,
       "bp_sys":128, "bp_dia":82, "steps":1520, "battery":84, "fall":false, "sos":false,
       "lat":6.6666, "lng":-1.6163, "gps_acc":8 }                                     */
  function ingest(payload, opts) {
    opts = opts || {};
    if (!payload || !payload.device_id) throw new Error("device_id is required");
    const p = Store.getPatientByDevice(payload.device_id);
    if (!p) throw new Error("Unknown device_id " + payload.device_id + " – link it to a patient in Admin");
    const num = (v) => (v === null || v === undefined || v === "" ? null : Number(v));
    const r = { ts: payload.ts || new Date().toISOString(), hr: num(payload.hr), spo2: num(payload.spo2), temp: num(payload.temp),
      bpSys: num(payload.bp_sys), bpDia: num(payload.bp_dia), steps: num(payload.steps), battery: num(payload.battery),
      fall: !!payload.fall, sos: !!payload.sos, lat: num(payload.lat), lng: num(payload.lng), acc: num(payload.gps_acc),
      source: opts.simulated ? "sim" : "device" };
    if (!opts.simulated) lastReal[payload.device_id] = Date.now();
    Store.addReading(p.id, r);
    evaluate(p, r);
    return { ok: true, patient: p.name };
  }

  /* ---------- ALERT RULES ---------- */
  function evaluate(p, r) {
    const t = thresholdsFor(p), hits = [];
    if (r.sos) hits.push(["sos", "red", "SOS button pressed on watch"]);
    if (r.fall) hits.push(["fall", "red", "Fall detected by watch"]);
    if (r.hr != null) {
      if (r.hr >= t.hr.critHigh) hits.push(["high_hr", "red", `Heart rate very high: ${r.hr} bpm`]);
      else if (r.hr > t.hr.high) hits.push(["high_hr", "amber", `Heart rate high: ${r.hr} bpm`]);
      else if (r.hr <= t.hr.critLow) hits.push(["low_hr", "red", `Heart rate very low: ${r.hr} bpm`]);
      else if (r.hr < t.hr.low) hits.push(["low_hr", "amber", `Heart rate low: ${r.hr} bpm`]);
    }
    if (r.spo2 != null) {
      if (r.spo2 <= t.spo2.critLow) hits.push(["low_spo2", "red", `Oxygen (SpO₂) very low: ${r.spo2}%`]);
      else if (r.spo2 < t.spo2.low) hits.push(["low_spo2", "amber", `Oxygen (SpO₂) low: ${r.spo2}%`]);
    }
    if (r.temp != null) {
      if (r.temp >= t.temp.critHigh) hits.push(["fever", "red", `High fever: ${r.temp} °C`]);
      else if (r.temp > t.temp.high) hits.push(["fever", "amber", `Temperature raised: ${r.temp} °C`]);
    }
    if (r.bpSys != null) {
      if (r.bpSys >= t.bpSys.critHigh) hits.push(["high_bp", "red", `Blood pressure very high: ${r.bpSys}/${r.bpDia}`]);
      else if (r.bpSys > t.bpSys.high) hits.push(["high_bp", "amber", `Blood pressure high: ${r.bpSys}/${r.bpDia}`]);
    }
    if (r.battery != null && r.battery < t.battery.low) hits.push(["low_battery", "amber", `Watch battery low: ${r.battery}%`]);
    if (r.lat != null && p.home && p.safeRadius && p.geofenceOn !== false) {
      const d = distM(p.home, r);
      if (d > p.safeRadius) hits.push(["geofence", "amber", `Left safe zone – ${Math.round(d)} m from home`]);
    }
    hits.forEach(([type, level, msg]) => raise(p, type, level, msg, r));
  }

  function raise(p, type, level, msg, r) {
    const cool = Store.getSettings().alertCooldownMinutes * 60000;
    const recent = Store.getAlerts().find(a => a.patientId === p.id && a.type === type &&
      (a.status === "open" || a.status === "attending" || Date.now() - new Date(a.ts).getTime() < cool));
    if (recent && !(recent.level === "amber" && level === "red" && recent.status !== "resolved")) return null;
    if (recent && recent.level === "amber" && level === "red") Store.updateAlert(recent.id, { status: "resolved" }, "system", "escalated to red");
    const loc = r && r.lat != null ? { lat: r.lat, lng: r.lng } : null;
    const al = Store.addAlert({ patientId: p.id, type, level, msg, loc });
    notify(p, al);
    return al;
  }

  function notify(p, al) {
    const s = Store.getSettings(), cfg = s.sms;
    const time = new Date(al.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const map = al.loc ? ` Map: https://maps.google.com/?q=${al.loc.lat.toFixed(5)},${al.loc.lng.toFixed(5)}` : "";
    const label = al.level === "red" ? "EMERGENCY" : al.level === "amber" ? "WARNING" : "INFO";
    const text = `[${s.appName}] ${label}: ${p.name} – ${al.msg} at ${time}.${map}`;
    if (cfg.notifyCaretakerOn.includes(al.level)) {
      Store.getUsers().filter(u => u.role === "caretaker" && (u.patients || []).includes(p.id)).forEach(u => {
        const ph = window.PHRASES[al.type]; const local = ph && ph[u.lang || "tw"] && u.lang !== "en" ? " / " + ph[u.lang || "tw"] : "";
        SMS.send(u.phone, text + local, { alertId: al.id, patientId: p.id, toName: u.name + " (caretaker)" });
      });
    }
    if (cfg.notifyClinicianOn.includes(al.level)) {
      const doc = Store.getUser(p.clinicianId);
      if (doc) SMS.send(doc.phone, text, { alertId: al.id, patientId: p.id, toName: doc.name });
      if (cfg.clinicianPhone) SMS.send(cfg.clinicianPhone, text, { alertId: al.id, patientId: p.id, toName: "On-call line" });
    }
  }

  /* ---------- MEDICATION SCHEDULER ---------- */
  function medTick() {
    const s = Store.getSettings(), grace = s.missedDoseGraceMinutes * 60000;
    const now = new Date(), date = Store.today();
    Store.getMeds().filter(m => m.active !== false).forEach(m => {
      const p = Store.getPatient(m.patientId); if (!p) return;
      m.times.forEach(t => {
        const due = new Date(date + "T" + t + ":00"); if (now < due) return;
        let d = Store.findDose(m.id, date, t);
        if (!d) {
          if (now - due < grace) { d = { id: Store.uid("dose"), medId: m.id, patientId: p.id, date, time: t, status: "due", remindedAt: now.toISOString() }; Store.saveDose(d); remind(p, m, d); }
          else Store.saveDose({ id: Store.uid("dose"), medId: m.id, patientId: p.id, date, time: t, status: "missed", silent: true });
        } else if (d.status === "due" && now - due >= grace) markMissed(d);
      });
    });
    // ad-hoc demo doses
    Store.getDoseLogs().filter(d => d.status === "due" && d.adhoc && Date.now() - new Date(d.remindedAt).getTime() >= grace).forEach(markMissed);
  }
  function remind(p, m, d) {
    Store.addAlert({ patientId: p.id, type: "med_reminder", level: "info", msg: `Medication due: ${m.drug} ${m.dose} (${d.time})`, doseId: d.id });
  }
  function markMissed(d) {
    d.status = "missed"; Store.saveDose(d);
    const m = Store.getMeds().find(x => x.id === d.medId), p = Store.getPatient(d.patientId);
    closeReminder(d.id, "missed");
    if (p && m) { const al = Store.addAlert({ patientId: p.id, type: "missed_dose", level: "amber", msg: `Missed dose: ${m.drug} ${m.dose} (${d.time})`, doseId: d.id }); notify(p, al); }
  }
  function closeReminder(doseId, why) { Store.getAlerts().filter(a => a.doseId === doseId && a.type === "med_reminder" && a.status !== "resolved").forEach(a => Store.updateAlert(a.id, { status: "resolved" }, "system", why)); }
  function markTaken(doseId, by) {
    const d = Store.getDoseLogs().find(x => x.id === doseId); if (!d) return;
    d.status = "taken"; d.at = new Date().toISOString(); d.by = by || "caretaker"; Store.saveDose(d); closeReminder(d.id, "taken");
    Store.getAlerts().filter(a => a.doseId === doseId && a.type === "missed_dose" && a.status !== "resolved").forEach(a => Store.updateAlert(a.id, { status: "resolved" }, by, "dose taken late"));
  }
  function triggerReminderNow(medId) {
    const m = Store.getMeds().find(x => x.id === medId), p = Store.getPatient(m.patientId);
    const d = { id: Store.uid("dose"), medId, patientId: p.id, date: Store.today(), time: hhmm(new Date()), status: "due", adhoc: true, remindedAt: new Date().toISOString() };
    Store.saveDose(d); remind(p, m, d); return d;
  }

  /* ---------- SMARTWATCH SIMULATOR ---------- */
  function setScenario(pid, scenario) { Store.db.set("scen_" + pid, { scenario, ts: Date.now() }); Store.emit("scenario"); }
  function getScenario(pid) { const s = Store.db.get("scen_" + pid, null); if (!s) return null; const dur = s.scenario === "wander" ? 60000 : 25000; return Date.now() - s.ts < dur ? s : null; }

  function simTick() {
    Store.getPatients().forEach(p => {
      if (lastReal[p.deviceId] && Date.now() - lastReal[p.deviceId] < 30000) return; // real device is sending – skip sim
      const b = p.baseline || { hr: 75, spo2: 97, temp: 36.6, bpSys: 130, bpDia: 82 };
      const st = sim[p.id] || (sim[p.id] = { pos: { lat: p.home.lat + jitter(0, 0.0004), lng: p.home.lng + jitter(0, 0.0004) },
        hr: b.hr, spo2: b.spo2, temp: b.temp, bpSys: b.bpSys, bpDia: b.bpDia, steps: Math.round(800 + Math.random() * 1500),
        battery: 55 + Math.round(Math.random() * 40), heading: Math.random() * 6.28, lastScenTs: 0 });
      const sc = getScenario(p.id); const mode = sc ? sc.scenario : "normal"; const fresh = sc && sc.ts !== st.lastScenTs; if (sc) st.lastScenTs = sc.ts;
      // vitals random walk toward baseline (or scenario target)
      const target = { hr: b.hr, spo2: b.spo2, temp: b.temp, bpSys: b.bpSys };
      if (mode === "high_hr") target.hr = 142; if (mode === "low_spo2") target.spo2 = 86; if (mode === "fever") target.temp = 39.3;
      if (mode === "fall" || mode === "sos") target.hr = b.hr + 30; if (mode === "high_bp") target.bpSys = 185;
      const k = sc ? 0.55 : 0.15;
      st.hr = clamp(jitter(st.hr + (target.hr - st.hr) * k, 2), 35, 180);
      st.spo2 = clamp(jitter(st.spo2 + (target.spo2 - st.spo2) * k, 0.4), 80, 100);
      st.temp = clamp(jitter(st.temp + (target.temp - st.temp) * k, 0.05), 34.5, 41);
      st.bpSys = clamp(jitter(st.bpSys + (target.bpSys - st.bpSys) * k, 2), 85, 200); st.bpDia = clamp(jitter(b.bpDia + (st.bpSys - b.bpSys) * 0.45, 1.5), 50, 120);
      if (mode === "low_battery") st.battery = 12; else st.battery = Math.max(5, st.battery - (Math.random() < 0.05 ? 1 : 0));
      // movement
      const dHome = distM(p.home, st.pos);
      if (mode === "wander") { const ang = Math.atan2(st.pos.lat - p.home.lat, st.pos.lng - p.home.lng) + jitter(0, 0.2); st.pos.lat += Math.sin(ang) * 0.00035; st.pos.lng += Math.cos(ang) * 0.00035; st.steps += 25; }
      else if (mode === "fall") { /* lying still */ }
      else { if (dHome > p.safeRadius * 0.5) { st.pos.lat += (p.home.lat - st.pos.lat) * 0.2; st.pos.lng += (p.home.lng - st.pos.lng) * 0.2; }
        else if (Math.random() < 0.35) { st.heading += jitter(0, 0.8); st.pos.lat += Math.sin(st.heading) * 0.00006; st.pos.lng += Math.cos(st.heading) * 0.00006; st.steps += Math.round(Math.random() * 12); } }
      const payload = { device_id: p.deviceId, ts: new Date().toISOString(), hr: Math.round(st.hr), spo2: Math.round(st.spo2), temp: +st.temp.toFixed(1),
        bp_sys: Math.round(st.bpSys), bp_dia: Math.round(st.bpDia), steps: st.steps, battery: st.battery,
        fall: mode === "fall" && fresh, sos: mode === "sos" && fresh, lat: +st.pos.lat.toFixed(6), lng: +st.pos.lng.toFixed(6), gps_acc: 6 + Math.round(Math.random() * 8) };
      try { ingest(payload, { simulated: true }); } catch (e) { console.warn(e.message); }
    });
  }

  /* ---------- optional REAL device feed (poll a backend URL) ---------- */
  let lastFeed = 0;
  async function feedTick() {
    const f = Store.getSettings().deviceFeed; if (!f || !f.enabled || !f.url) return;
    if (Date.now() - lastFeed < (f.intervalMs || 5000)) return; lastFeed = Date.now();
    try { const res = await fetch(f.url, { cache: "no-store" }); const data = await res.json(); (Array.isArray(data) ? data : [data]).forEach(x => { try { ingest(x); } catch (e) { console.warn(e.message); } });
      Store.db.set("feed_status", { ok: true, ts: Date.now() }); }
    catch (e) { Store.db.set("feed_status", { ok: false, ts: Date.now(), error: String(e.message || e) }); }
  }

  /* ---------- main loop ---------- */
  let lastSim = 0, lastMed = 0;
  function loop() {
    if (!isLeader()) return;
    const s = Store.getSettings();
    if (s.simulatorOn !== false && Date.now() - lastSim >= s.telemetryIntervalMs) { lastSim = Date.now(); simTick(); }
    if (Date.now() - lastMed >= 5000) { lastMed = Date.now(); medTick(); }
    feedTick();
  }
  setInterval(loop, 1000);

  window.Engine = { ingest, evaluate, raise, markTaken, markMissed, triggerReminderNow, setScenario, getScenario, distM, thresholdsFor, isLeader, notify, simTick, medTick };
})();

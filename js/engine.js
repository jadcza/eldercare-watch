/* ===========================================================
   Engine: device ingest, alert rules, medication scheduler,
   appointment reminders, caretaker check-in escalation,
   device offline / not-worn detection, readmission-risk score,
   hospital actions (pair / unpair watch, end monitoring),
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
  // hospital default thresholds, overridden by the patient's own (condition template + clinician changes)
  function thresholdsFor(p) { const base = JSON.parse(JSON.stringify(Store.getSettings().thresholds)); const o = (p && p.thresholds) || {};
    Object.keys(o).forEach(k => base[k] = Object.assign(base[k] || {}, o[k])); return base; }
  const isActive = (p) => p && p.status === "active";
  const T0 = Date.now();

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
    if (!p) throw new Error("Unknown or unpaired device_id " + payload.device_id + " – the hospital must pair it to an enrolled patient first");
    const num = (v) => (v === null || v === undefined || v === "" ? null : Number(v));
    const r = { ts: payload.ts || new Date().toISOString(), hr: num(payload.hr), spo2: num(payload.spo2), temp: num(payload.temp),
      bpSys: num(payload.bp_sys), bpDia: num(payload.bp_dia), steps: num(payload.steps), battery: num(payload.battery),
      fall: !!payload.fall, sos: !!payload.sos, worn: payload.worn !== false, lat: num(payload.lat), lng: num(payload.lng), acc: num(payload.gps_acc),
      source: opts.simulated ? "sim" : "device" };
    if (!opts.simulated) lastReal[payload.device_id] = Date.now();
    Store.addReading(p.id, r);
    evaluate(p, r);
    return { ok: true, patient: p.name };
  }

  /* ---------- ALERT RULES ---------- */
  function evaluate(p, r) {
    const t = thresholdsFor(p), hits = [];
    // a fresh reading clears "offline"; a worn reading clears "not worn"
    Store.getAlerts().filter(a => a.patientId === p.id && a.status !== "resolved" && (a.type === "device_offline" || (a.type === "not_worn" && r.worn))).forEach(a => Store.updateAlert(a.id, { status: "resolved" }, "system", "watch back online / worn"));
    if (!r.worn) { raise(p, "not_worn", "amber", "Watch not being worn (no pulse contact)", r); return; }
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
    const al = Store.addAlert({ patientId: p.id, type, level, msg, loc, faCard: (window.FirstAid && FirstAid.FOR_ALERT[type]) || null });
    notify(p, al);
    return al;
  }

  function notify(p, al) {
    const s = Store.getSettings(), cfg = s.sms;
    const time = new Date(al.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const map = al.loc ? ` Map: https://maps.google.com/?q=${al.loc.lat.toFixed(5)},${al.loc.lng.toFixed(5)}` : "";
    const label = al.level === "red" ? "EMERGENCY" : al.level === "amber" ? "WARNING" : "INFO";
    const H = s.hospital || {};
    const text = `[${H.short || s.appName}] ${label}: ${p.name} – ${al.msg} at ${time}.${map} Hospital: ${H.emergencyLine || ""} Ambulance: ${(s.emergencyNumbers || {}).ambulance || "193"}`;
    if (cfg.notifyCaretakerOn.includes(al.level) && al.type !== "checkin_alert") {
      Store.getUsers().filter(u => u.role === "caretaker" && (u.patients || []).includes(p.id)).forEach(u => {
        const ph = window.PHRASES[al.type]; const local = ph && ph[u.lang || "tw"] && u.lang !== "en" ? " / " + ph[u.lang || "tw"] : "";
        SMS.send(u.phone, text + local, { alertId: al.id, patientId: p.id, toName: u.name + " (caretaker)" });
      });
    }
    if (cfg.notifyClinicianOn.includes(al.level) || al.type === "checkin_alert") {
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
      const p = Store.getPatient(m.patientId); if (!isActive(p)) return;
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
  function getScenario(pid) { const s = Store.db.get("scen_" + pid, null); if (!s) return null; const dur = s.scenario === "wander" ? 60000 : s.scenario === "offline" ? (Store.getSettings().offlineMinutes * 60000 + 20000) : 25000; return Date.now() - s.ts < dur ? s : null; }

  function simTick() {
    Store.activePatients().filter(p => p.deviceId).forEach(p => {
      if (lastReal[p.deviceId] && Date.now() - lastReal[p.deviceId] < 30000) return; // real device is sending – skip sim
      const b = p.baseline || { hr: 75, spo2: 97, temp: 36.6, bpSys: 130, bpDia: 82 };
      const st = sim[p.id] || (sim[p.id] = { pos: { lat: p.home.lat + jitter(0, 0.0004), lng: p.home.lng + jitter(0, 0.0004) },
        hr: b.hr, spo2: b.spo2, temp: b.temp, bpSys: b.bpSys, bpDia: b.bpDia, steps: Math.round(800 + Math.random() * 1500),
        battery: 55 + Math.round(Math.random() * 40), heading: Math.random() * 6.28, lastScenTs: 0 });
      const sc = getScenario(p.id); const mode = sc ? sc.scenario : "normal";
      if (mode === "offline") return; // watch stops sending (switched off / no signal)
      const fresh = sc && sc.ts !== st.lastScenTs; if (sc) st.lastScenTs = sc.ts;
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
      const worn = mode !== "not_worn";
      const payload = { device_id: p.deviceId, ts: new Date().toISOString(), worn, hr: worn ? Math.round(st.hr) : null, spo2: worn ? Math.round(st.spo2) : null, temp: +st.temp.toFixed(1),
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

  /* ---------- DEVICE OFFLINE check ---------- */
  function offlineTick() {
    if (Date.now() - T0 < 20000) return; // give the watches a moment after the page opens
    const mins = Store.getSettings().offlineMinutes || 2;
    Store.activePatients().filter(p => p.deviceId).forEach(p => {
      const r = Store.latest(p.id); const age = r ? Date.now() - new Date(r.ts).getTime() : Infinity;
      if (age > mins * 60000) raise(p, "device_offline", "amber", `Watch ${p.deviceId} offline – no data for ${r ? Math.round(age / 60000) + " min" : "a long time"}`, null);
    });
  }

  /* ---------- APPOINTMENT reminders (day before + same day) ---------- */
  const APPT_TYPES = { clinic: "Clinic review", lab: "Lab test", wound: "Wound dressing", physio: "Physiotherapy", other: "Appointment" };
  function apptReminder(a, kind) {
    const p = Store.getPatient(a.patientId); if (!isActive(p)) return;
    const when = kind === "sameDay" ? "TODAY" : "tomorrow";
    const msg = `${APPT_TYPES[a.type] || "Appointment"} ${when} at ${a.time} – ${a.place}`;
    const al = Store.addAlert({ patientId: p.id, type: "appointment", level: "info", msg, apptId: a.id });
    const H = Store.hospital();
    Store.caretakersOf(p.id).forEach(u => SMS.send(u.phone, `[${H.short}] Reminder: ${p.name} – ${msg}. Call ${H.phone} to change.`, { patientId: p.id, toName: u.name + " (caretaker)", alertId: al.id }));
    a.reminders = a.reminders || {}; a.reminders[kind] = new Date().toISOString(); Store.saveAppointment(a);
    return al;
  }
  function apptTick() {
    const T = Store.today(), tomorrow = Store.addDays(T, 1), hr = new Date().getHours();
    Store.getAppointments().filter(a => a.status === "scheduled").forEach(a => {
      const rem = a.reminders || {};
      if (a.date === tomorrow && !rem.dayBefore && hr >= 8) apptReminder(a, "dayBefore");
      else if (a.date === T && !rem.sameDay && (a.time > new Date().toTimeString().slice(0, 5))) apptReminder(a, "sameDay");
    });
  }

  /* ---------- CARETAKER DAILY CHECK-IN ---------- */
  // answers: pain 0-4, wound ok|red|bleeding|none, ate yes|little|no, walked yes|little|no, mood good|ok|low|confused, breathing normal|bit|hard
  function scoreCheckin(p, a) {
    const red = [], amber = [];
    if (a.breathing === "hard") red.push("Breathing very hard"); else if (a.breathing === "bit") amber.push("Breathing a bit hard");
    if (a.pain >= 4) red.push("Worst pain"); else if (a.pain === 3) amber.push("Bad pain");
    if (a.wound === "bleeding") red.push("Wound bleeding / pus"); else if (a.wound === "red") amber.push("Wound red or swollen");
    if (a.mood === "confused") red.push("Confused or very sleepy"); else if (a.mood === "low") amber.push("Low mood / not themselves");
    if (a.ate === "no") amber.push("Did not eat"); else if (a.ate === "little") amber.push("Ate only a little");
    if (a.walked === "no") amber.push("Did not walk / stayed in bed"); else if (a.walked === "little") amber.push("Walked only a little");
    const level = red.length ? "red" : (amber.length >= 2 || amber.some(x => /Breathing|pain|Wound/.test(x))) ? "amber" : "green";
    let card = null;
    if (a.breathing === "hard" || a.breathing === "bit") card = "breathing";
    else if (a.wound === "bleeding" || a.wound === "red") card = "bleeding";
    else if (a.mood === "confused") card = p.condition === "diabetes" ? "low_sugar" : "stroke";
    else if (a.pain >= 4 && (p.condition === "heart_failure" || p.condition === "hypertension")) card = "chest_pain";
    return { level, reasons: red.concat(amber), card };
  }
  function submitCheckin(pid, answers, by) {
    const p = Store.getPatient(pid); if (!p) throw new Error("no patient");
    const sc = scoreCheckin(p, answers);
    const c = Store.addCheckin({ patientId: pid, by, answers, level: sc.level, reasons: sc.reasons, faCard: sc.card, reviewed: sc.level === "green" });
    Store.getAlerts().filter(a => a.patientId === pid && a.type === "checkin_due" && a.status !== "resolved").forEach(a => Store.updateAlert(a.id, { status: "resolved" }, by, "check-in done"));
    if (sc.level !== "green") {
      const al = Store.addAlert({ patientId: pid, type: "checkin_alert", level: sc.level, msg: "Check-in: " + sc.reasons.join(", "), checkinId: c.id, faCard: sc.card });
      notify(p, al); Store.updateCheckin(c.id, { alertId: al.id }); c.alertId = al.id;
    }
    return c;
  }
  function checkinTick() {
    const s = Store.getSettings(), T = Store.today(), hm = new Date().toTimeString().slice(0, 5);
    if (hm < (s.checkinReminderTime || "10:00")) return;
    Store.activePatients().forEach(p => {
      if (Store.getCheckins(p.id).some(c => c.date === T)) return;
      if (Store.getAlerts().some(a => a.patientId === p.id && a.type === "checkin_due" && ymd(new Date(a.ts)) === T)) return;
      Store.addAlert({ patientId: p.id, type: "checkin_due", level: "info", msg: "Daily check-in not done yet" });
    });
  }

  /* ---------- READMISSION RISK (simple demo score – NOT a validated clinical tool) ---------- */
  function riskFor(p) {
    let score = 0; const why = [];
    const add = (n, w) => { score += n; why.push(w); };
    if (!isActive(p)) return { level: "grey", score: 0, why: ["Monitoring ended"] };
    const tmpl = (window.CONDITIONS || {})[p.condition]; if (tmpl && tmpl.risk >= 2) add(1, "High-risk condition (" + tmpl.label + ")");
    if (p.age >= 75) add(1, "Age 75+");
    const dsd = Store.daysBetween(p.discharge.dischargeDate, Store.today()); if (dsd <= 7) add(1, "First week after discharge");
    const open = Store.getAlerts().filter(a => a.patientId === p.id && a.status !== "resolved");
    if (open.some(a => a.level === "red")) add(3, "Open red alert");
    else if (open.some(a => a.level === "amber" && !["device_offline", "not_worn", "low_battery", "geofence"].includes(a.type))) add(1, "Open amber alert");
    const recent = Store.getAlerts().filter(a => a.patientId === p.id && a.level === "red" && Date.now() - new Date(a.ts) < 48 * 3600000 && a.status === "resolved").length;
    if (recent) add(1, recent + " red alert(s) in last 48 h");
    const cis = Store.getCheckins(p.id).filter(c => Store.daysBetween(c.date, Store.today()) <= 2);
    if (cis.some(c => c.level === "red")) add(3, "Red check-in (last 48 h)"); else if (cis.some(c => c.level === "amber")) add(1, "Amber check-in (last 48 h)");
    const logs = Store.getDoseLogs(p.id).filter(d => Store.daysBetween(d.date, Store.today()) <= 7 && (d.status === "taken" || d.status === "missed"));
    if (logs.length) { const pct = Math.round(logs.filter(d => d.status === "taken").length / logs.length * 100); if (pct < 80) add(2, "Medicine adherence " + pct + "% (7 days)"); }
    const ap = Store.getAppointments(p.id);
    if (ap.some(a => a.status === "missed" || (a.status === "scheduled" && a.date < Store.today()))) add(2, "Missed follow-up appointment");
    const r = Store.latest(p.id); if (p.deviceId && r && Date.now() - new Date(r.ts) > (Store.getSettings().offlineMinutes || 2) * 60000 * 3) add(1, "Watch data missing");
    return { level: score >= 5 ? "red" : score >= 3 ? "amber" : "green", score, why };
  }

  /* ---------- HOSPITAL ACTIONS ---------- */
  function pairDevice(pid, devId) {
    const p = Store.getPatient(pid), d = Store.getDevice(devId); if (!p || !d) throw new Error("patient or watch not found");
    if (d.status === "paired" && d.patientId !== pid) throw new Error("Watch " + devId + " is already paired to another patient");
    if (p.deviceId && p.deviceId !== devId) unpairDevice(pid, "replaced");
    d.status = "paired"; d.patientId = pid; d.pairedAt = new Date().toISOString(); Store.saveDevice(d);
    const q = Store.getPatient(pid); q.deviceId = devId; Store.savePatient(q); Store.audit("Watch paired", devId + " → " + q.name, pid);
  }
  function unpairDevice(pid, why) {
    const p = Store.getPatient(pid); if (!p || !p.deviceId) return;
    const d = Store.getDevice(p.deviceId); if (d) { d.status = "cleaning"; d.patientId = null; d.notes = "Returned by " + p.name + " – clean & charge"; Store.saveDevice(d); }
    p.monitoring.lastDevice = p.deviceId; Store.audit("Watch unpaired", p.deviceId + " from " + p.name + (why ? " (" + why + ")" : ""), pid);
    p.deviceId = null; Store.savePatient(p);
  }
  function endMonitoring(pid, outcome, summary) {
    const p = Store.getPatient(pid); if (!p) return; const u = Store.currentUser();
    unpairDevice(pid, "monitoring ended");
    const q = Store.getPatient(pid);
    q.status = "ended"; q.monitoring = Object.assign(q.monitoring || {}, { endedAt: new Date().toISOString(), outcome, endSummary: summary || "", endedBy: u ? u.name : "system" });
    Store.savePatient(q);
    Store.getAlerts().filter(a => a.patientId === pid && a.status !== "resolved").forEach(a => Store.updateAlert(a.id, { status: "resolved" }, u ? u.name : "system", "monitoring ended"));
    Store.audit("Monitoring ended", q.name + " · " + outcome, pid);
    Store.caretakersOf(pid).forEach(c => SMS.send(c.phone, `[${Store.hospital().short}] Home monitoring for ${q.name} has ended (${outcome}). Please return the watch to ${Store.hospital().name}. Thank you.`, { patientId: pid, toName: c.name + " (caretaker)" }));
  }

  /* ---------- main loop ---------- */
  let lastSim = 0, lastMed = 0;
  function loop() {
    if (!isLeader()) return;
    const s = Store.getSettings();
    if (s.simulatorOn !== false && Date.now() - lastSim >= s.telemetryIntervalMs) { lastSim = Date.now(); simTick(); }
    if (Date.now() - lastMed >= 5000) { lastMed = Date.now(); medTick(); apptTick(); checkinTick(); offlineTick(); }
    feedTick();
  }
  setInterval(loop, 1000);

  window.Engine = { ingest, evaluate, raise, markTaken, markMissed, triggerReminderNow, setScenario, getScenario, distM, thresholdsFor, isLeader, notify, simTick, medTick,
    apptTick, apptReminder, offlineTick, checkinTick, scoreCheckin, submitCheckin, riskFor, pairDevice, unpairDevice, endMonitoring, APPT_TYPES };
})();

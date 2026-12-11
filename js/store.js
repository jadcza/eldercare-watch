/* ===========================================================
   Data layer.
   All app data goes through `Store`. Today it uses the browser's
   localStorage (LocalAdapter). To move to a real backend, write an
   adapter with the same get/set interface that calls your REST API
   (or subscribe to MQTT for telemetry) and pass it to createStore().
   =========================================================== */
(function () {
  const PREFIX = "ecw_v1_";

  const LocalAdapter = {
    get(key, fallback) {
      try { const v = localStorage.getItem(PREFIX + key); return v ? JSON.parse(v) : fallback; }
      catch (e) { return fallback; }
    },
    set(key, value) { localStorage.setItem(PREFIX + key, JSON.stringify(value)); },
    remove(key) { localStorage.removeItem(PREFIX + key); },
    clearAll() { Object.keys(localStorage).filter(k => k.startsWith(PREFIX)).forEach(k => localStorage.removeItem(k)); },
    prefix: PREFIX
  };

  const uid = (p) => (p || "id") + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const ymd = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const today = () => ymd(new Date());
  window.ymd = ymd;
  const MAX_READINGS = 400, MAX_LOCS = 250;

  function createStore(db) {
    const listeners = new Set();
    const emit = (what) => listeners.forEach(fn => { try { fn(what); } catch (e) { console.warn(e); } });

    const S = {
      db, uid, today,
      onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      emit,

      // ---------- settings ----------
      getSettings() {
        const saved = db.get("settings", {});
        const base = JSON.parse(JSON.stringify(window.APP_CONFIG));
        return deepMerge(base, saved);
      },
      saveSettings(patch) { db.set("settings", deepMerge(db.get("settings", {}), patch)); emit("settings"); },

      // ---------- users (demo only) ----------
      getUsers() { return db.get("users", []); },
      getUser(id) { return S.getUsers().find(u => u.id === id); },
      saveUser(u) { const list = S.getUsers(); const i = list.findIndex(x => x.id === u.id); if (i >= 0) list[i] = u; else list.push(u); db.set("users", list); emit("users"); },
      currentUser() { const id = sessionStorage.getItem(PREFIX + "session"); return id ? S.getUser(id) : null; },
      login(id) { sessionStorage.setItem(PREFIX + "session", id); emit("session"); },
      logout() { sessionStorage.removeItem(PREFIX + "session"); emit("session"); },

      // ---------- patients ----------
      getPatients() { return db.get("patients", []); },
      getPatient(id) { return S.getPatients().find(p => p.id === id); },
      getPatientByDevice(deviceId) { return S.getPatients().find(p => p.deviceId === deviceId); },
      savePatient(p) { const list = S.getPatients(); const i = list.findIndex(x => x.id === p.id); if (i >= 0) list[i] = p; else list.push(p); db.set("patients", list); emit("patients"); },
      deletePatient(id) { db.set("patients", S.getPatients().filter(p => p.id !== id)); emit("patients"); },

      // ---------- telemetry ----------
      getReadings(pid) { return db.get("readings_" + pid, []); },
      latest(pid) { const r = S.getReadings(pid); return r[r.length - 1] || null; },
      addReading(pid, r) {
        const list = S.getReadings(pid); list.push(r);
        if (list.length > MAX_READINGS) list.splice(0, list.length - MAX_READINGS);
        db.set("readings_" + pid, list);
        const locs = S.getLocations(pid);
        if (r.lat != null) {
          const last = locs[locs.length - 1];
          if (!last || Math.abs(last.lat - r.lat) > 0.00003 || Math.abs(last.lng - r.lng) > 0.00003) {
            locs.push({ lat: r.lat, lng: r.lng, ts: r.ts });
            if (locs.length > MAX_LOCS) locs.splice(0, locs.length - MAX_LOCS);
            db.set("locs_" + pid, locs);
          }
        }
        emit("readings");
      },
      getLocations(pid) { return db.get("locs_" + pid, []); },

      // ---------- alerts ----------
      getAlerts() { return db.get("alerts", []); },
      addAlert(a) { const list = S.getAlerts(); const al = Object.assign({ id: uid("al"), ts: new Date().toISOString(), status: "open", history: [] }, a); list.unshift(al); if (list.length > 300) list.length = 300; db.set("alerts", list); emit("alerts"); return al; },
      updateAlert(id, patch, actor, action) {
        const list = S.getAlerts(); const a = list.find(x => x.id === id); if (!a) return;
        Object.assign(a, patch); a.history = a.history || [];
        if (action) a.history.push({ ts: new Date().toISOString(), by: actor, action });
        db.set("alerts", list); emit("alerts");
      },

      // ---------- medications ----------
      getMeds(pid) { const all = db.get("meds", []); return pid ? all.filter(m => m.patientId === pid) : all; },
      saveMed(m) { const list = db.get("meds", []); const i = list.findIndex(x => x.id === m.id); if (i >= 0) list[i] = m; else list.push(m); db.set("meds", list); emit("meds"); },
      deleteMed(id) { db.set("meds", db.get("meds", []).filter(m => m.id !== id)); emit("meds"); },
      getDoseLogs(pid) { const all = db.get("doses", []); return pid ? all.filter(d => d.patientId === pid) : all; },
      findDose(medId, date, time) { return db.get("doses", []).find(d => d.medId === medId && d.date === date && d.time === time); },
      saveDose(d) {
        const list = db.get("doses", []); const i = list.findIndex(x => x.id === d.id);
        if (i >= 0) list[i] = d; else list.push(d);
        if (list.length > 2000) list.splice(0, list.length - 2000);
        db.set("doses", list); emit("doses");
      },

      // ---------- SMS outbox ----------
      getSms() { return db.get("sms", []); },
      addSms(s) { const list = S.getSms(); list.unshift(Object.assign({ id: uid("sms"), ts: new Date().toISOString() }, s)); if (list.length > 300) list.length = 300; db.set("sms", list); emit("sms"); },

      // ---------- clinical notes ----------
      getNotes(pid) { return db.get("notes", []).filter(n => n.patientId === pid); },
      addNote(n) { const list = db.get("notes", []); list.unshift(Object.assign({ id: uid("note"), ts: new Date().toISOString() }, n)); db.set("notes", list); emit("notes"); },

      // ---------- visit / consult requests ----------
      getRequests() { return db.get("requests", []); },
      addRequest(r) { const list = S.getRequests(); const rq = Object.assign({ id: uid("rq"), ts: new Date().toISOString(), status: "pending" }, r); list.unshift(rq); db.set("requests", list); emit("requests"); return rq; },
      updateRequest(id, patch) { const list = S.getRequests(); const r = list.find(x => x.id === id); if (r) Object.assign(r, patch); db.set("requests", list); emit("requests"); },

      // ---------- demo data ----------
      isSeeded() { return !!db.get("seeded", false); },
      resetDemo() { db.clearAll(); seed(S); }
    };
    return S;
  }

  function deepMerge(a, b) {
    if (!b || typeof b !== "object") return a;
    for (const k of Object.keys(b)) {
      if (b[k] && typeof b[k] === "object" && !Array.isArray(b[k]) && a[k] && typeof a[k] === "object") a[k] = deepMerge(a[k], b[k]);
      else a[k] = b[k];
    }
    return a;
  }

  /* ---------------- SAMPLE DATA (fictional people, fake phone numbers) ---------------- */
  function seed(S) {
    const db = S.db;
    db.set("users", [
      { id: "u_care1", role: "caretaker", name: "Ama Mensah", phone: "0200000001", relation: "Granddaughter", patients: ["p1", "p2"], lang: "tw" },
      { id: "u_care2", role: "caretaker", name: "Kojo Owusu", phone: "0200000002", relation: "Son", patients: ["p3", "p4"], lang: "tw" },
      { id: "u_care3", role: "caretaker", name: "Atanga Akudugu", phone: "0200000003", relation: "Home helper (Kusaasi)", patients: ["p4"], lang: "kus" },
      { id: "u_doc1", role: "clinician", name: "Dr. Abena Asare", title: "Doctor (GP)", phone: "0200000011", facility: "Komfo Anokye Teaching Hospital (sample)" },
      { id: "u_nurse1", role: "clinician", name: "Nurse Efua Darko", title: "Community Health Nurse", phone: "0200000012", facility: "Osu Polyclinic (sample)" },
      { id: "u_admin", role: "admin", name: "System Admin", phone: "0200000000" }
    ]);
    db.set("patients", [
      { id: "p1", name: "Nana Akosua Mensah", age: 78, sex: "F", town: "Asokwa, Kumasi", deviceId: "EW-1001",
        home: { lat: 6.6666, lng: -1.6163 }, safeRadius: 400, conditions: ["Hypertension", "Type 2 diabetes"],
        caretakerId: "u_care1", clinicianId: "u_doc1", baseline: { hr: 76, spo2: 97, temp: 36.6, bpSys: 138, bpDia: 86 }, thresholds: {} },
      { id: "p2", name: "Opanin Kwame Boateng", age: 82, sex: "M", town: "Bantama, Kumasi", deviceId: "EW-1002",
        home: { lat: 6.7046, lng: -1.6311 }, safeRadius: 350, conditions: ["Heart failure", "Arthritis"],
        caretakerId: "u_care1", clinicianId: "u_doc1", baseline: { hr: 82, spo2: 95, temp: 36.7, bpSys: 128, bpDia: 80 }, thresholds: {} },
      { id: "p3", name: "Maame Esi Owusu", age: 74, sex: "F", town: "Osu, Accra", deviceId: "EW-1003",
        home: { lat: 5.5560, lng: -0.1820 }, safeRadius: 400, conditions: ["COPD", "Hypertension"],
        caretakerId: "u_care2", clinicianId: "u_nurse1", baseline: { hr: 80, spo2: 94.5, temp: 36.8, bpSys: 142, bpDia: 88 }, thresholds: { spo2: { low: 92, critLow: 88 } } },
      { id: "p4", name: "Papa Kofi Asante", age: 80, sex: "M", town: "Madina, Accra", deviceId: "EW-1004",
        home: { lat: 5.6690, lng: -0.1660 }, safeRadius: 250, conditions: ["Early dementia (may wander)", "Hypertension"],
        caretakerId: "u_care2", clinicianId: "u_nurse1", baseline: { hr: 72, spo2: 97, temp: 36.5, bpSys: 135, bpDia: 84 }, thresholds: {} }
    ]);
    const meds = [
      ["p1", "Amlodipine", "5 mg tablet", ["08:00"], "Blood pressure"],
      ["p1", "Metformin", "500 mg tablet", ["08:00", "20:00"], "With food"],
      ["p2", "Furosemide", "40 mg tablet", ["07:00"], "Water pill – morning only"],
      ["p2", "Bisoprolol", "2.5 mg tablet", ["08:00"], "Heart"],
      ["p2", "Paracetamol", "1 g", ["08:00", "14:00", "20:00"], "Joint pain"],
      ["p3", "Salbutamol inhaler", "2 puffs", ["08:00", "20:00"], "Breathing"],
      ["p3", "Lisinopril", "10 mg tablet", ["09:00"], "Blood pressure"],
      ["p4", "Losartan", "50 mg tablet", ["08:00"], "Blood pressure"],
      ["p4", "Donepezil", "5 mg tablet", ["21:00"], "Memory – at bedtime"]
    ].map((m, i) => ({ id: "m" + (i + 1), patientId: m[0], drug: m[1], dose: m[2], times: m[3], notes: m[4], active: true }));
    db.set("meds", meds);

    // 7 days of past dose history so adherence charts have data
    const doses = []; const missRate = { p1: 0.08, p2: 0.15, p3: 0.1, p4: 0.3 };
    const now = new Date();
    for (let d = 7; d >= 1; d--) {
      const day = new Date(now); day.setDate(now.getDate() - d); const ds = ymd(day);
      meds.forEach(m => m.times.forEach(t => {
        const missed = Math.random() < missRate[m.patientId];
        doses.push({ id: uid("dose"), medId: m.id, patientId: m.patientId, date: ds, time: t, status: missed ? "missed" : "taken",
          at: missed ? null : ds + "T" + t + ":00", by: missed ? null : "watch" });
      }));
    }
    // earlier today: mark past doses as taken so the demo starts calm
    const ds = ymd(now), hm = now.toTimeString().slice(0, 5);
    meds.forEach(m => m.times.forEach(t => { if (t < hm) doses.push({ id: uid("dose"), medId: m.id, patientId: m.patientId, date: ds, time: t, status: "taken", at: ds + "T" + t + ":00", by: "watch" }); }));
    db.set("doses", doses);

    db.set("notes", [
      { id: uid("note"), patientId: "p2", author: "Dr. Abena Asare", text: "Ankle swelling reduced. Continue furosemide 40 mg. Review weight weekly. (sample note)", ts: new Date(Date.now() - 86400000 * 2).toISOString() },
      { id: uid("note"), patientId: "p4", author: "Nurse Efua Darko", text: "Family reports evening wandering. Safe-zone set to 250 m around home. (sample note)", ts: new Date(Date.now() - 86400000).toISOString() }
    ]);
    db.set("requests", [
      { id: uid("rq"), patientId: "p3", from: "Kojo Owusu", reason: "Breathing harder at night, please review", type: "visit", status: "pending", ts: new Date(Date.now() - 3600000 * 3).toISOString() }
    ]);
    db.set("sms", []); db.set("alerts", []);
    db.set("seeded", true);
    S.emit("all");
  }

  window.Store = createStore(LocalAdapter);
  window.seedDemoData = () => seed(window.Store);
  if (!window.Store.isSeeded()) seed(window.Store);
})();

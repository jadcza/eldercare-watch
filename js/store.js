/* ===========================================================
   Data layer (schema v2 – hospital post-discharge model).
   All app data goes through `Store`. Today it uses the browser's
   localStorage (LocalAdapter). To move to a real backend, write an
   adapter with the same get/set interface that calls your REST API
   and pass it to createStore(). v1 data (prefix ecw_v1_) is ignored.
   =========================================================== */
(function () {
  const PREFIX = "ecw_v2_";
  const SCHEMA = 2;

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
  const addDays = (ds, n) => { const d = new Date(ds + "T12:00:00"); d.setDate(d.getDate() + n); return ymd(d); };
  const daysBetween = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 86400000);
  window.ymd = ymd; window.addDays = addDays; window.daysBetween = daysBetween;
  const MAX_READINGS = 400, MAX_LOCS = 250;

  function createStore(db) {
    const listeners = new Set();
    const emit = (what) => listeners.forEach(fn => { try { fn(what); } catch (e) { console.warn(e); } });
    const list = (k) => db.get(k, []);
    const upsert = (k, obj, evt) => { const l = list(k); const i = l.findIndex(x => x.id === obj.id); if (i >= 0) l[i] = obj; else l.push(obj); db.set(k, l); emit(evt || k); return obj; };

    const S = {
      db, uid, today, addDays, daysBetween, SCHEMA,
      onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      emit,

      // ---------- settings (incl. hospital profile) ----------
      getSettings() {
        const saved = db.get("settings", {});
        const base = JSON.parse(JSON.stringify(window.APP_CONFIG));
        return deepMerge(base, saved);
      },
      saveSettings(patch) { db.set("settings", deepMerge(db.get("settings", {}), patch)); emit("settings"); },
      hospital() { return S.getSettings().hospital; },

      // ---------- users (demo only – no passwords) ----------
      getUsers() { return list("users"); },
      getUser(id) { return S.getUsers().find(u => u.id === id); },
      saveUser(u) { upsert("users", u); },
      currentUser() { const id = sessionStorage.getItem(PREFIX + "session"); return id ? S.getUser(id) : null; },
      login(id) { sessionStorage.setItem(PREFIX + "session", id); emit("session"); },
      logout() { sessionStorage.removeItem(PREFIX + "session"); emit("session"); },
      caretakersOf(pid) { return S.getUsers().filter(u => u.role === "caretaker" && (u.patients || []).includes(pid)); },

      // ---------- patients ----------
      getPatients(all) { const ps = list("patients"); return all === "all" ? ps : ps; },
      activePatients() { return list("patients").filter(p => p.status === "active"); },
      getPatient(id) { return list("patients").find(p => p.id === id); },
      getPatientByDevice(deviceId) { return list("patients").find(p => p.deviceId === deviceId && p.status === "active"); },
      savePatient(p) { upsert("patients", p, "patients"); },
      deletePatient(id) { db.set("patients", list("patients").filter(p => p.id !== id)); emit("patients"); },
      nextMrn() { const n = list("patients").length + 1; return S.hospital().short + "-" + String(240000 + n * 7 + Math.floor(Math.random() * 6)).padStart(6, "0"); },

      // ---------- devices (watch inventory, owned by the hospital) ----------
      getDevices() { return list("devices"); },
      getDevice(id) { return list("devices").find(d => d.id === id); },
      saveDevice(d) { upsert("devices", d, "devices"); },

      // ---------- telemetry ----------
      getReadings(pid) { return db.get("readings_" + pid, []); },
      latest(pid) { const r = S.getReadings(pid); return r[r.length - 1] || null; },
      addReading(pid, r) {
        const l = S.getReadings(pid); l.push(r);
        if (l.length > MAX_READINGS) l.splice(0, l.length - MAX_READINGS);
        db.set("readings_" + pid, l);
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
      getAlerts() { return list("alerts"); },
      addAlert(a) { const l = S.getAlerts(); const al = Object.assign({ id: uid("al"), ts: new Date().toISOString(), status: "open", history: [] }, a); l.unshift(al); if (l.length > 400) l.length = 400; db.set("alerts", l); emit("alerts"); return al; },
      updateAlert(id, patch, actor, action) {
        const l = S.getAlerts(); const a = l.find(x => x.id === id); if (!a) return;
        Object.assign(a, patch); a.history = a.history || [];
        if (action) a.history.push({ ts: new Date().toISOString(), by: actor, action });
        db.set("alerts", l); emit("alerts");
      },

      // ---------- medications (from the discharge prescription) ----------
      getMeds(pid) { const all = list("meds"); return pid ? all.filter(m => m.patientId === pid) : all; },
      saveMed(m) { upsert("meds", m); },
      deleteMed(id) { db.set("meds", list("meds").filter(m => m.id !== id)); emit("meds"); },
      getDoseLogs(pid) { const all = list("doses"); return pid ? all.filter(d => d.patientId === pid) : all; },
      findDose(medId, date, time) { return list("doses").find(d => d.medId === medId && d.date === date && d.time === time); },
      saveDose(d) {
        const l = list("doses"); const i = l.findIndex(x => x.id === d.id);
        if (i >= 0) l[i] = d; else l.push(d);
        if (l.length > 3000) l.splice(0, l.length - 3000);
        db.set("doses", l); emit("doses");
      },

      // ---------- follow-up appointments ----------
      getAppointments(pid) { const all = list("appts"); return (pid ? all.filter(a => a.patientId === pid) : all).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)); },
      saveAppointment(a) { upsert("appts", a, "appts"); },

      // ---------- caretaker daily check-ins ----------
      getCheckins(pid) { const all = list("checkins"); return (pid ? all.filter(c => c.patientId === pid) : all).sort((a, b) => b.ts.localeCompare(a.ts)); },
      addCheckin(c) { const l = list("checkins"); const x = Object.assign({ id: uid("ci"), ts: new Date().toISOString(), date: today() }, c); l.push(x); db.set("checkins", l); emit("checkins"); return x; },
      updateCheckin(id, patch) { const l = list("checkins"); const c = l.find(x => x.id === id); if (c) Object.assign(c, patch); db.set("checkins", l); emit("checkins"); },

      // ---------- SMS outbox ----------
      getSms() { return list("sms"); },
      addSms(s) { const l = S.getSms(); l.unshift(Object.assign({ id: uid("sms"), ts: new Date().toISOString() }, s)); if (l.length > 400) l.length = 400; db.set("sms", l); emit("sms"); },

      // ---------- clinical notes ----------
      getNotes(pid) { return list("notes").filter(n => n.patientId === pid); },
      addNote(n) { const l = list("notes"); l.unshift(Object.assign({ id: uid("note"), ts: new Date().toISOString() }, n)); db.set("notes", l); emit("notes"); },

      // ---------- visit / call-back requests ----------
      getRequests() { return list("requests"); },
      addRequest(r) { const l = S.getRequests(); const rq = Object.assign({ id: uid("rq"), ts: new Date().toISOString(), status: "pending" }, r); l.unshift(rq); db.set("requests", l); emit("requests"); return rq; },
      updateRequest(id, patch) { const l = S.getRequests(); const r = l.find(x => x.id === id); if (r) Object.assign(r, patch); db.set("requests", l); emit("requests"); },

      // ---------- AUDIT LOG (admin / clinician / coordinator actions) ----------
      getAudit() { return list("audit"); },
      audit(action, detail, patientId, actor) {
        const u = actor || S.currentUser(); const l = list("audit");
        l.unshift({ id: uid("au"), ts: new Date().toISOString(), by: u ? u.name : "system", role: u ? u.role : "system", action, detail: detail || "", patientId: patientId || null });
        if (l.length > 1500) l.length = 1500; db.set("audit", l); emit("audit");
      },

      // ---------- demo data ----------
      isSeeded() { return db.get("schema", 0) === SCHEMA; },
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

  /* ---------------- SAMPLE DATA (fictional hospital, people and phone numbers) ---------------- */
  function seed(S) {
    const db = S.db, T = today(), C = window.CONDITIONS;
    const ago = (n) => addDays(T, -n), ahead = (n) => addDays(T, n);
    db.set("users", [
      { id: "u_admin", role: "admin", name: "Mrs. Comfort Adjei", title: "Hospital Administrator", phone: "0300000110" },
      { id: "u_coord", role: "coordinator", name: "Nurse Gifty Boakye", title: "Discharge Coordinator (Ward nurse)", phone: "0300000111" },
      { id: "u_doc1", role: "clinician", name: "Dr. Abena Asare", title: "Physician", phone: "0300000112" },
      { id: "u_nurse1", role: "clinician", name: "Nurse Efua Darko", title: "Remote Monitoring Nurse", phone: "0300000113" },
      { id: "u_care1", role: "caretaker", name: "Ama Mensah", phone: "0200000001", relation: "Granddaughter", patients: ["p1", "p2"], lang: "tw" },
      { id: "u_care2", role: "caretaker", name: "Kojo Owusu", phone: "0200000002", relation: "Son", patients: ["p3", "p4"], lang: "tw" },
      { id: "u_care3", role: "caretaker", name: "Atanga Akudugu", phone: "0200000003", relation: "Home helper (Kusaasi)", patients: ["p4"], lang: "kus" },
      { id: "u_care4", role: "caretaker", name: "Yaw Sarpong", phone: "0200000004", relation: "Husband", patients: ["p5"], lang: "en" },
      { id: "u_care5", role: "caretaker", name: "Akua Darko", phone: "0200000005", relation: "Daughter", patients: ["p6"], lang: "tw" }
    ]);
    const tmpl = (c) => JSON.parse(JSON.stringify(C[c]));
    const mk = (o) => {
      const t = tmpl(o.condition);
      return Object.assign({ status: "active", geofenceOn: true, safeRadius: 400, thresholds: JSON.parse(JSON.stringify(t.thresholds)), firstAidCards: t.cards.slice() }, o, {
        discharge: Object.assign({ warningSigns: t.warningSigns.slice(), wound: t.wound, activity: t.activity, diet: t.diet }, o.discharge),
        monitoring: Object.assign({ start: o.discharge.dischargeDate, days: o.days || t.days, end: addDays(o.discharge.dischargeDate, o.days || t.days) }, o.monitoring || {})
      });
    };
    const consent = (by, rel, date) => ({ by, relation: rel, date, method: "Written (signed form, demo)", witness: "Nurse Gifty Boakye", recordedBy: "Nurse Gifty Boakye", dataSharing: true, smsConsent: true });
    const patients = [
      mk({ id: "p1", mrn: "SDTH-240011", name: "Nana Akosua Mensah", age: 78, sex: "F", town: "Asokwa, Kumasi", deviceId: "EW-1001", condition: "diabetes", conditions: ["Type 2 diabetes", "Hypertension"],
        home: { lat: 6.6666, lng: -1.6163 }, caretakerId: "u_care1", clinicianId: "u_doc1", baseline: { hr: 76, spo2: 97, temp: 36.6, bpSys: 138, bpDia: 86 },
        discharge: { admissionDate: ago(10), dischargeDate: ago(4), ward: "Female Medical Ward B", diagnosis: "Hypoglycaemia; infected left foot ulcer (treated)", doctor: "Dr. Abena Asare",
          summary: "Admitted with low blood sugar and foot ulcer. Insulin stopped, metformin continued. Ulcer cleaned, antibiotics completed. Needs dressing every 3 days." },
        consent: consent("Ama Mensah", "Granddaughter", ago(4)) }),
      mk({ id: "p2", mrn: "SDTH-240018", name: "Opanin Kwame Boateng", age: 82, sex: "M", town: "Bantama, Kumasi", deviceId: "EW-1002", condition: "heart_failure", conditions: ["Heart failure", "Arthritis"],
        home: { lat: 6.7046, lng: -1.6311 }, safeRadius: 350, caretakerId: "u_care1", clinicianId: "u_doc1", baseline: { hr: 82, spo2: 95, temp: 36.7, bpSys: 128, bpDia: 80 },
        discharge: { admissionDate: ago(16), dischargeDate: ago(9), ward: "Cardiology Ward", diagnosis: "Acute decompensated heart failure", doctor: "Dr. Abena Asare",
          summary: "Fluid overload treated with IV furosemide (5 kg lost). Discharged on oral furosemide and bisoprolol. Daily weight; fluid limit 1.5 L/day." },
        consent: consent("Ama Mensah", "Granddaughter", ago(9)) }),
      mk({ id: "p3", mrn: "SDTH-240025", name: "Maame Esi Owusu", age: 74, sex: "F", town: "Osu, Accra", deviceId: "EW-1003", condition: "copd", conditions: ["COPD", "Hypertension"],
        home: { lat: 5.5560, lng: -0.1820 }, caretakerId: "u_care2", clinicianId: "u_nurse1", baseline: { hr: 80, spo2: 94.5, temp: 36.8, bpSys: 142, bpDia: 88 },
        thresholds: { spo2: { low: 92, critLow: 88 }, hr: { high: 110, critHigh: 130 } },
        discharge: { admissionDate: ago(8), dischargeDate: ago(2), ward: "Chest Ward", diagnosis: "COPD exacerbation (chest infection)", doctor: "Dr. Kwesi Ofori (sample)",
          summary: "Treated with nebulisers, steroids and antibiotics. Target SpO₂ 88–92%. Inhaler technique taught to patient and son." },
        consent: consent("Maame Esi Owusu (patient)", "Self", ago(2)) }),
      mk({ id: "p4", mrn: "SDTH-240031", name: "Papa Kofi Asante", age: 80, sex: "M", town: "Madina, Accra", deviceId: "EW-1004", condition: "stroke", conditions: ["Ischaemic stroke (left side weak)", "Early dementia (may wander)", "Hypertension"],
        home: { lat: 5.6690, lng: -0.1660 }, safeRadius: 250, caretakerId: "u_care2", clinicianId: "u_nurse1", baseline: { hr: 72, spo2: 97, temp: 36.5, bpSys: 135, bpDia: 84 },
        firstAidCards: ["stroke", "fall", "choking", "seizure", "collapse", "cpr"], days: 90,
        discharge: { admissionDate: ago(25), dischargeDate: ago(12), ward: "Stroke Unit", diagnosis: "Ischaemic stroke – left arm/leg weakness", doctor: "Dr. Abena Asare",
          summary: "Thrombolysis not given (late arrival). Aspirin and atorvastatin started. Walks with a stick. Soft diet; swallow assessed OK with supervision." },
        consent: consent("Kojo Owusu", "Son", ago(12)) }),
      mk({ id: "p5", mrn: "SDTH-240040", name: "Adwoa Sarpong", age: 31, sex: "F", town: "Kwadaso, Kumasi", deviceId: "EW-1005", condition: "post_delivery", conditions: ["Caesarean section", "Pre-eclampsia (treated)"],
        home: { lat: 6.6950, lng: -1.6700 }, caretakerId: "u_care4", clinicianId: "u_nurse1", baseline: { hr: 84, spo2: 98, temp: 36.7, bpSys: 132, bpDia: 86 },
        discharge: { admissionDate: ago(6), dischargeDate: ago(3), ward: "Maternity Ward", diagnosis: "Emergency C-section for pre-eclampsia; healthy baby girl", doctor: "Dr. Abena Asare",
          summary: "BP controlled on nifedipine. Wound clean. Watch for headache, blurred vision, fits, heavy bleeding." },
        consent: consent("Adwoa Sarpong (patient)", "Self", ago(3)) }),
      mk({ id: "p6", mrn: "SDTH-239977", name: "Mr. Yaw Darko", age: 67, sex: "M", town: "Suame, Kumasi", deviceId: null, condition: "post_surgery", conditions: ["Right hip replacement"], status: "ended",
        home: { lat: 6.7200, lng: -1.6300 }, caretakerId: "u_care5", clinicianId: "u_doc1", baseline: { hr: 74, spo2: 97, temp: 36.6, bpSys: 130, bpDia: 82 }, days: 30,
        discharge: { admissionDate: ago(38), dischargeDate: ago(32), ward: "Orthopaedic Ward", diagnosis: "Right total hip replacement (osteoarthritis)", doctor: "Dr. Abena Asare",
          summary: "Uncomplicated surgery. Walking with frame. Blood thinner for 28 days." },
        monitoring: { endedAt: new Date(Date.now() - 2 * 86400000).toISOString(), outcome: "Completed – no readmission", endedBy: "Mrs. Comfort Adjei", lastDevice: "EW-1006",
          endSummary: "30 days completed. Wound healed. Walking with a stick. Follow-up at orthopaedic clinic in 6 weeks." },
        consent: consent("Akua Darko", "Daughter", ago(32)) })
    ];
    patients.find(p => p.id === "p6").monitoring.end = ago(2);
    db.set("patients", patients);
    db.set("devices", [
      ...["EW-1001", "EW-1002", "EW-1003", "EW-1004", "EW-1005"].map((id, i) => ({ id, model: "ElderCare Watch v2 (demo)", serial: "SN-77" + (4410 + i), status: "paired", patientId: "p" + (i + 1), pairedAt: patients[i].discharge.dischargeDate })),
      { id: "EW-1006", model: "ElderCare Watch v2 (demo)", serial: "SN-774415", status: "cleaning", patientId: null, notes: "Returned by Mr. Yaw Darko – clean & charge" },
      { id: "EW-1007", model: "ElderCare Watch v2 (demo)", serial: "SN-774416", status: "available", patientId: null },
      { id: "EW-1008", model: "ElderCare Watch v2 (demo)", serial: "SN-774417", status: "available", patientId: null }
    ]);
    const meds = [
      ["p1", "Metformin", "500 mg tablet", ["08:00", "20:00"], "With food"],
      ["p1", "Amlodipine", "5 mg tablet", ["08:00"], "Blood pressure"],
      ["p2", "Furosemide", "40 mg tablet", ["07:00"], "Water pill – morning only"],
      ["p2", "Bisoprolol", "2.5 mg tablet", ["08:00"], "Heart"],
      ["p3", "Tiotropium inhaler", "1 puff", ["08:00"], "Breathing – daily"],
      ["p3", "Prednisolone", "30 mg", ["09:00"], "Steroid – 3 more days"],
      ["p4", "Aspirin", "75 mg tablet", ["08:00"], "Stroke prevention"],
      ["p4", "Atorvastatin", "40 mg tablet", ["21:00"], "Cholesterol – bedtime"],
      ["p5", "Nifedipine", "20 mg tablet", ["08:00", "20:00"], "Blood pressure"],
      ["p5", "Ferrous sulphate", "200 mg", ["13:00"], "Iron"],
      ["p6", "Enoxaparin", "40 mg injection", ["18:00"], "Blood thinner (completed)"]
    ].map((m, i) => ({ id: "m" + (i + 1), patientId: m[0], drug: m[1], dose: m[2], times: m[3], notes: m[4], active: m[0] !== "p6" }));
    db.set("meds", meds);

    const doses = []; const missRate = { p1: 0.08, p2: 0.15, p3: 0.1, p4: 0.3, p5: 0.05, p6: 0.03 };
    const now = new Date();
    meds.forEach(m => { const p = patients.find(x => x.id === m.patientId); const since = daysBetween(p.discharge.dischargeDate, T); const to = p.status === "ended" ? 2 : 1;
      for (let d = Math.min(since, 30); d >= to; d--) { const ds = ago(d);
        m.times.forEach(t => { const missed = Math.random() < missRate[m.patientId];
          doses.push({ id: uid("dose"), medId: m.id, patientId: m.patientId, date: ds, time: t, status: missed ? "missed" : "taken", at: missed ? null : ds + "T" + t + ":00", by: missed ? null : "watch" }); }); } });
    const hm = now.toTimeString().slice(0, 5);
    meds.filter(m => m.active).forEach(m => m.times.forEach(t => { if (t < hm) doses.push({ id: uid("dose"), medId: m.id, patientId: m.patientId, date: T, time: t, status: "taken", at: T + "T" + t + ":00", by: "watch" }); }));
    db.set("doses", doses);

    // follow-up appointments
    const ap = (pid, type, date, time, place, status, notes) => ({ id: uid("ap"), patientId: pid, type, date, time, place, status: status || "scheduled", notes: notes || "", reminders: {} });
    db.set("appts", [
      ap("p1", "wound", ahead(1), "10:00", "Dressing Clinic, Room 4", null, "Foot ulcer dressing"),
      ap("p1", "clinic", ahead(10), "09:00", "Diabetes Clinic"),
      ap("p2", "lab", ahead(2), "08:00", "Laboratory", null, "Kidney function & electrolytes (fasting not needed)"),
      ap("p2", "clinic", ahead(5), "09:30", "Cardiology Clinic"),
      ap("p3", "clinic", ahead(7), "10:30", "Chest Clinic"),
      ap("p4", "physio", ago(3), "11:00", "Physiotherapy Dept", "missed"),
      ap("p4", "physio", ahead(4), "11:00", "Physiotherapy Dept"),
      ap("p5", "wound", T, "15:00", "Maternity Clinic", null, "C-section wound check"),
      ap("p5", "clinic", ahead(4), "09:00", "Postnatal Clinic", null, "BP check, baby weight"),
      ap("p6", "clinic", ago(8), "09:00", "Orthopaedic Clinic", "attended")
    ]);

    // caretaker daily check-ins (history) – today's not done yet
    const ci = (pid, d, by, a, level, reasons) => { const ts = new Date(Date.now() - d * 86400000 - 3600000 * 3); return { id: uid("ci"), patientId: pid, date: ymd(ts), ts: ts.toISOString(), by, answers: a, level, reasons: reasons || [], reviewed: true }; };
    const ok = { pain: 1, wound: "ok", ate: "yes", walked: "yes", mood: "good", breathing: "normal" };
    const cis = [];
    [["p1", "Ama Mensah"], ["p2", "Ama Mensah"], ["p3", "Kojo Owusu"], ["p4", "Kojo Owusu"], ["p5", "Yaw Sarpong"]].forEach(([pid, by]) => {
      const p = patients.find(x => x.id === pid); const n = Math.min(daysBetween(p.discharge.dischargeDate, T), 4);
      for (let d = n; d >= 1; d--) if (!(pid === "p2" && d === 1)) cis.push(ci(pid, d, by, Object.assign({}, ok, pid === "p2" || pid === "p3" || pid === "p4" ? { wound: "none" } : {}), "green"));
    });
    cis.push(Object.assign(ci("p2", 1, "Ama Mensah", { pain: 1, wound: "none", ate: "little", walked: "little", mood: "ok", breathing: "bit" }, "amber", ["Breathing a bit hard", "Ate only a little", "Walked only a little"]), { reviewed: false }));
    for (let d = 30; d >= 3; d -= 1) cis.push(ci("p6", d, "Akua Darko", { pain: d > 20 ? 2 : 1, wound: "ok", ate: "yes", walked: d > 24 ? "little" : "yes", mood: "good", breathing: "normal" }, "green"));
    db.set("checkins", cis);

    // a little vitals history for the ended patient (for the report)
    const rd = [];
    for (let h = 30 * 24; h >= 2 * 24; h -= 12) rd.push({ ts: new Date(Date.now() - h * 3600000).toISOString(), hr: 70 + Math.round(Math.random() * 12), spo2: 96 + Math.round(Math.random() * 2), temp: +(36.4 + Math.random() * 0.6).toFixed(1), bpSys: 124 + Math.round(Math.random() * 14), bpDia: 78 + Math.round(Math.random() * 8), steps: 800 + Math.round((30 * 24 - h) * 4), battery: 70, source: "sim" });
    db.set("readings_p6", rd);

    db.set("notes", [
      { id: uid("note"), patientId: "p2", author: "Dr. Abena Asare", text: "Day 7 call: weight stable at 68 kg. Continue furosemide 40 mg. (sample note)", ts: new Date(Date.now() - 86400000 * 2).toISOString() },
      { id: uid("note"), patientId: "p4", author: "Nurse Efua Darko", text: "Missed physio – family had no transport. Rebooked. Safe-zone 250 m because of evening wandering. (sample note)", ts: new Date(Date.now() - 86400000).toISOString() }
    ]);
    db.set("requests", [
      { id: uid("rq"), patientId: "p3", from: "Kojo Owusu", reason: "Breathing harder at night, please call back", type: "callback", status: "pending", ts: new Date(Date.now() - 3600000 * 3).toISOString() }
    ]);
    const au = [];
    patients.forEach(p => { au.push({ id: uid("au"), ts: new Date(p.discharge.dischargeDate + "T11:00:00").toISOString(), by: "Nurse Gifty Boakye", role: "coordinator", action: "Enrolled patient", detail: p.name + " · " + C[p.condition].label + " · " + p.monitoring.days + " days", patientId: p.id });
      au.push({ id: uid("au"), ts: new Date(p.discharge.dischargeDate + "T11:05:00").toISOString(), by: "Nurse Gifty Boakye", role: "coordinator", action: "Consent recorded", detail: "by " + p.consent.by, patientId: p.id });
      au.push({ id: uid("au"), ts: new Date(p.discharge.dischargeDate + "T11:10:00").toISOString(), by: "Nurse Gifty Boakye", role: "coordinator", action: "Watch paired", detail: (p.deviceId || p.monitoring.lastDevice), patientId: p.id }); });
    au.push({ id: uid("au"), ts: patients[5].monitoring.endedAt, by: "Mrs. Comfort Adjei", role: "admin", action: "Monitoring ended", detail: "Mr. Yaw Darko · Completed – no readmission · watch EW-1006 unpaired", patientId: "p6" });
    au.sort((a, b) => b.ts.localeCompare(a.ts));
    db.set("audit", au);
    db.set("sms", []); db.set("alerts", []);
    db.set("schema", 2);
    S.emit("all");
  }

  window.Store = createStore(LocalAdapter);
  window.seedDemoData = () => seed(window.Store);
  // remove v1 demo data so it cannot confuse the new app
  try { Object.keys(localStorage).filter(k => k.startsWith("ecw_v1_")).forEach(k => localStorage.removeItem(k)); } catch (e) {}
  if (!window.Store.isSeeded()) { window.Store.db.clearAll(); seed(window.Store); }
})();

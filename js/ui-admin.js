/* ===========================================================
   Hospital management views: hospital dashboard, patient
   enrolment, manage patient (plan, watch, caretakers, first-aid
   cards, thresholds, medicines, consent, end monitoring) and the
   admin area (profile, devices, staff, templates, thresholds, SMS,
   voice, audit log, data exports).
   =========================================================== */
(function () {
  const U = window.UI, { $, $$, esc, fmtT, fmtDT, fmtD, ago, S, H, user, toast, fld, area } = U, V = U.V;
  const FA = window.FirstAid, C = window.CONDITIONS;
  const lock = (perm) => U.can(perm) ? "" : "disabled";
  const lockNote = (perm, who) => U.can(perm) ? "" : `<div class="locknote">🔒 Only ${who || "Hospital Admin / Discharge Coordinator"} can change this.</div>`;

  /* ---------- CSV exports ---------- */
  const csv = {
    patients: () => U.toCSV(Store.getPatients(), [["MRN", p => p.mrn], ["Name", p => p.name], ["Age", p => p.age], ["Sex", p => p.sex], ["Town", p => p.town], ["Condition template", p => U.condLabel(p)], ["Diagnosis", p => p.discharge.diagnosis], ["Ward", p => p.discharge.ward],
      ["Admission date", p => p.discharge.admissionDate], ["Discharge date", p => p.discharge.dischargeDate], ["Monitoring start", p => p.monitoring.start], ["Monitoring end", p => p.monitoring.end], ["Days", p => p.monitoring.days],
      ["Status", p => p.status], ["Day", p => p.status === "active" ? U.dayInfo(p).day : ""], ["Outcome", p => p.monitoring.outcome || ""], ["Watch", p => p.deviceId || p.monitoring.lastDevice || ""],
      ["Readmission risk", p => Engine.riskFor(p).level], ["Risk score", p => Engine.riskFor(p).score], ["Adherence 7d %", p => U.adherence(p.id).pct ?? ""],
      ["Open alerts", p => U.openAlerts(p.id).filter(a => a.level !== "info").length], ["Caretakers", p => Store.caretakersOf(p.id).map(c => c.name).join("; ")], ["Clinician", p => (Store.getUser(p.clinicianId) || {}).name || ""],
      ["Consent by", p => p.consent ? p.consent.by : ""], ["Consent date", p => p.consent ? p.consent.date : ""]]),
    alerts: () => U.toCSV(Store.getAlerts(), [["Time", a => a.ts], ["MRN", a => (Store.getPatient(a.patientId) || {}).mrn], ["Patient", a => (Store.getPatient(a.patientId) || {}).name], ["Type", a => a.type], ["Level", a => a.level], ["Message", a => a.msg], ["Status", a => a.status], ["First-aid card", a => a.faCard || ""], ["Ack by", a => a.ackBy || ""], ["Attended by", a => a.attendedBy || ""], ["Resolved by", a => a.resolvedBy || ""]]),
    checkins: () => U.toCSV(Store.getCheckins(), [["Time", c => c.ts], ["MRN", c => (Store.getPatient(c.patientId) || {}).mrn], ["Patient", c => (Store.getPatient(c.patientId) || {}).name], ["By", c => c.by], ["Level", c => c.level], ["Pain 0-4", c => c.answers.pain], ["Breathing", c => c.answers.breathing], ["Wound", c => c.answers.wound], ["Ate", c => c.answers.ate], ["Walked", c => c.answers.walked], ["Mood", c => c.answers.mood], ["Reasons", c => (c.reasons || []).join("; ")], ["Reviewed", c => c.reviewed ? "yes" : "no"], ["Reviewed by", c => c.reviewedBy || ""]]),
    appointments: () => U.toCSV(Store.getAppointments(), [["Date", a => a.date], ["Time", a => a.time], ["MRN", a => (Store.getPatient(a.patientId) || {}).mrn], ["Patient", a => (Store.getPatient(a.patientId) || {}).name], ["Type", a => Engine.APPT_TYPES[a.type] || a.type], ["Place", a => a.place], ["Status", a => a.status], ["Notes", a => a.notes]]),
    audit: () => U.toCSV(Store.getAudit(), [["Time", a => a.ts], ["User", a => a.by], ["Role", a => U.ROLE_NAME[a.role] || a.role], ["Action", a => a.action], ["Detail", a => a.detail], ["Patient", a => a.patientId ? (Store.getPatient(a.patientId) || {}).name : ""]]),
    readings: (pid) => U.toCSV(Store.getReadings(pid), [["Time", r => r.ts], ["Worn", r => r.worn === false ? "no" : "yes"], ["HR", r => r.hr], ["SpO2", r => r.spo2], ["Temp", r => r.temp], ["BP sys", r => r.bpSys], ["BP dia", r => r.bpDia], ["Steps", r => r.steps], ["Battery", r => r.battery], ["Fall", r => r.fall ? 1 : 0], ["SOS", r => r.sos ? 1 : 0], ["Lat", r => r.lat], ["Lng", r => r.lng], ["Source", r => r.source]])
  };
  U.csv = csv;
  function exportCSV(kind, pid) { const name = (H().short + "-" + kind + (pid ? "-" + pid : "") + "-" + Store.today() + ".csv").toLowerCase(); U.download(name, csv[kind](pid)); Store.audit("Data exported (CSV)", kind + (pid ? " " + pid : "")); toast("⬇ " + name); }
  U.exportCSV = exportCSV;
  const exportBtns = () => `<div class="row">${[["patients", "👥 Patients"], ["alerts", "🔔 Alerts"], ["checkins", "📝 Check-ins"], ["appointments", "📅 Appointments"], ["audit", "🧾 Audit log"]].map(([k, l]) => `<button class="btn sm" data-csv="${k}">⬇ ${l} CSV</button>`).join("")}</div>`;
  const bindExport = (root) => $$("[data-csv]", root).forEach(b => b.onclick = () => exportCSV(b.dataset.csv));

  /* ---------- HOSPITAL DASHBOARD ---------- */
  function hospStats() {
    const ps = Store.activePatients(), rk = ps.map(p => Engine.riskFor(p).level), c = (l) => rk.filter(x => x === l).length;
    const oa = Store.getAlerts().filter(a => a.status !== "resolved" && a.level !== "info").length;
    const noCi = ps.filter(p => !Store.getCheckins(p.id).some(x => x.date === Store.today())).length;
    const apToday = Store.getAppointments().filter(a => a.date === Store.today() && a.status === "scheduled").length;
    const devIssue = ps.filter(p => ["Offline", "Not worn", "Low battery"].includes(U.deviceStatus(p).txt)).length;
    const ending = ps.filter(p => U.dayInfo(p).left <= 3).length;
    const box = (n, l, href) => `<a class="card stat" href="${href || "#/hospital"}"><div class="n">${n}</div><div class="small mut">${l}</div></a>`;
    return box(ps.length, "⌚ Being monitored") + box(c("red"), "🔴 High readmission risk") + box(c("amber"), "🟡 Medium risk") + box(oa, "🔔 Open alerts", "#/alerts") + box(noCi, "📝 Check-in not done today", "#/checkins") + box(apToday, "📅 Appointments today") + box(devIssue, "📵 Watch problems") + box(ending, "⏳ Ending ≤ 3 days");
  }
  function hospRows() {
    const ord = { red: 0, amber: 1, green: 2 };
    return Store.activePatients().map(p => ({ p, r: Engine.riskFor(p) })).sort((a, b) => ord[a.r.level] - ord[b.r.level] || b.r.score - a.r.score).map(({ p, r }) => {
      const ci = U.lastCheckin(p.id), na = U.nextAppt(p.id), ct = Store.caretakersOf(p.id);
      return `<tr><td>${U.riskPill(p)}<div class="tiny mut">${esc(r.why.slice(0, 2).join(" · "))}</div></td><td><a href="#/patient/${p.id}"><b>${esc(p.name)}</b></a><div class="tiny mut">${esc(p.mrn)} · ${esc(U.condLabel(p))}</div></td><td>${U.dayBadge(p)}</td><td>${U.deviceCell(p)}</td>
        <td>${ci ? `<span class="pill st-${ci.level}">${U.lvlIcon[ci.level]} ${ci.date === Store.today() ? "today" : ago(ci.ts)}</span>` : "–"}</td><td class="small">${na ? fmtD(na.date) + " " + na.time + "<div class='tiny mut'>" + esc(Engine.APPT_TYPES[na.type]) + "</div>" : "–"}</td>
        <td class="small">${ct.map(c => esc(c.name)).join(", ")}</td><td class="nowrap"><a class="btn sm" href="#/patient/${p.id}">Open</a> <a class="btn sm primary" href="#/manage/${p.id}">Manage</a></td></tr>`; }).join("") || '<tr><td colspan="8" class="mut">No patients being monitored. <a href="#/enrol">Enrol one →</a></td></tr>';
  }
  V.hospital = {
    render() {
      const h = H(), ended = Store.getPatients().filter(p => p.status !== "active"), devs = Store.getDevices(), dc = (s) => devs.filter(d => d.status === s).length;
      return `${U.soundGate()}<div class="row between"><div class="row">${U.hospitalBadge(h, 52)}<div><h1 style="margin:0">Hospital dashboard</h1><div class="small mut">${esc(h.name)} · ${esc(h.department)}</div></div></div><a class="btn primary" href="#/enrol">➕ Enrol a discharged patient</a></div>
      <div class="grid stats" id="hp-stats" style="margin-top:12px">${hospStats()}</div>
      <div class="card scroll-x" style="margin-top:16px"><div class="row between"><h2>Post-discharge patients · readmission risk</h2><span class="tiny mut">Demo risk score – not a validated clinical tool</span></div>
        <table class="wide"><thead><tr><th>Risk</th><th>Patient</th><th>Monitoring</th><th>Watch</th><th>Last check-in</th><th>Next appointment</th><th>Caretaker(s)</th><th></th></tr></thead><tbody id="hp-rows">${hospRows()}</tbody></table></div>
      <div class="grid g2" style="margin-top:16px">
        <div class="card"><h2>⏹ Monitoring ended</h2>${ended.map(p => `<div class="row between" style="border-bottom:1px solid var(--line);padding:6px 0"><div><b>${esc(p.name)}</b><div class="tiny mut">${esc(p.mrn)} · ended ${fmtD((p.monitoring.endedAt || "").slice(0, 10))} · ${esc(p.monitoring.outcome || "")}</div></div><a class="btn sm" href="#/report/${p.id}">🖨 Report</a></div>`).join("") || '<p class="mut">None yet</p>'}</div>
        <div class="card"><h2>⌚ Watch inventory</h2><div class="row"><span class="pill st-green">Paired ${dc("paired")}</span><span class="pill st-info">Available ${dc("available")}</span><span class="pill st-amber">Cleaning/charging ${dc("cleaning")}</span><span class="pill st-grey">Maintenance ${dc("maintenance")}</span></div>
          <p class="small"><a href="#/admin/devices">Manage watches →</a></p><h3>Exports for hospital records</h3><div id="hp-exp">${U.can("export") ? exportBtns() : '<p class="small mut">Admin / coordinator only</p>'}</div></div>
      </div>`;
    },
    after() { U.bindSoundGate(); bindExport($("#hp-exp")); },
    update() { $("#hp-stats").innerHTML = hospStats(); $("#hp-rows").innerHTML = hospRows(); }
  };

  /* ---------- shared form pieces ---------- */
  const cardPicker = (sel, dis) => `<div class="fa-pick">${FA.list().map(c => `<label class="fa-pk ${sel.includes(c.id) ? "on" : ""}"><input type="checkbox" data-fa="${c.id}" ${sel.includes(c.id) ? "checked" : ""} ${dis || ""}>${FA.icon(c.symbol, 40)}<span>${esc(c.title.en)}</span></label>`).join("")}</div>`;
  const bindPicker = (root) => $$("[data-fa]", root).forEach(i => i.onchange = () => i.parentNode.classList.toggle("on", i.checked));
  const pickedCards = (root) => $$("[data-fa]", root).filter(i => i.checked).map(i => i.dataset.fa);
  const langSel = (id, v) => `<select id="${id}">${Object.keys(U.LANGS()).map(l => `<option value="${l}" ${v === l ? "selected" : ""}>${esc(U.LANGS()[l])}</option>`).join("")}</select>`;
  const lines = (s) => s.split("\n").map(x => x.trim()).filter(Boolean);
  function showErr(el, errs) { el.innerHTML = errs.length ? "<b>Not saved – please fix:</b><ul>" + errs.map(m => "<li>" + esc(m) + "</li>").join("") + "</ul>" : ""; el.style.display = errs.length ? "block" : "none"; if (errs.length) el.scrollIntoView({ block: "center" }); }

  /* ---------- ENROL A DISCHARGED PATIENT ---------- */
  V.enrol = {
    render() {
      const h = H(), T = Store.today(), avail = Store.getDevices().filter(d => d.status === "available"), cls = Store.getUsers().filter(u => u.role === "clinician"), cts = Store.getUsers().filter(u => u.role === "caretaker");
      const t0 = "post_surgery", t = C[t0];
      return `<h1>➕ Enrol a discharged patient</h1><p class="small mut">Fill this in before the patient leaves the ward. The hospital sets everything; the caretaker only sees the result.</p>
      <div class="grid g2">
      <div class="card"><h2>1 · Patient</h2>${fld("en-name", "Full name *", "")}<div class="row">${fld("en-age", "Age *", "", "number", 'min="0" max="120"')}<div class="field"><label for="en-sex">Sex</label><select id="en-sex"><option>F</option><option>M</option></select></div>${fld("en-mrn", "Hospital number (MRN)", Store.nextMrn())}</div>
        ${fld("en-town", "Town / area", "")}${fld("en-cond", "Other conditions (comma separated)", "")}
        <div class="row">${fld("en-lat", "Home latitude", (h.location.lat + 0.01).toFixed(4), "number", 'step="any"')}${fld("en-lng", "Home longitude", (h.location.lng + 0.01).toFixed(4), "number", 'step="any"')}${fld("en-rad", "Safe zone (m)", 400, "number")}</div></div>
      <div class="card"><h2>2 · Discharge record</h2><div class="row">${fld("en-adm", "Admission date *", Store.addDays(T, -5), "date")}${fld("en-dis", "Discharge date *", T, "date")}</div>
        ${fld("en-ward", "Ward", "Surgical Ward A")}${fld("en-dx", "Diagnosis / procedure *", "")}${fld("en-doc", "Discharging doctor", "Dr. Abena Asare")}${area("en-sum", "Discharge summary", "", 3)}</div>
      <div class="card"><h2>3 · Condition template & monitoring plan</h2>
        <div class="row"><div class="field" style="flex:1"><label for="en-tmpl">Template (sets limits, cards & advice)</label><select id="en-tmpl">${Object.entries(C).map(([k, c]) => `<option value="${k}" ${k === t0 ? "selected" : ""}>${esc(c.label)}</option>`).join("")}</select></div>
        <div class="field"><label for="en-days">Monitoring period</label><select id="en-days">${S().monitoringPeriods.map(d => `<option value="${d}" ${d === t.days ? "selected" : ""}>${d} days</option>`).join("")}</select></div></div>
        ${area("en-warn", "Warning signs (one per line)", t.warningSigns.join("\n"), 4)}${area("en-wound", "Wound care", t.wound, 2)}${area("en-act", "Activity", t.activity, 2)}${area("en-diet", "Diet", t.diet, 2)}</div>
      <div class="card"><h2>4 · Hospital watch & care team</h2>
        <div class="field"><label for="en-dev">Watch to pair (available watches) *</label><select id="en-dev"><option value="">– choose –</option>${avail.map(d => `<option value="${d.id}">${esc(d.id)} · ${esc(d.serial)}</option>`).join("")}</select>${avail.length ? "" : '<div class="tiny" style="color:#b91c1c">No watch available – mark one as cleaned in Admin → Watches.</div>'}</div>
        <div class="field"><label for="en-cl">Responsible clinician</label><select id="en-cl">${cls.map(u => `<option value="${u.id}">${esc(u.name)} – ${esc(u.title)}</option>`).join("")}</select></div>
        <h3>Caretaker(s) *</h3><div class="small">Existing: ${cts.map(u => `<label class="row small" style="margin:0"><input type="checkbox" style="width:auto" data-ect="${u.id}"> ${esc(u.name)} (${esc(u.relation || "")})</label>`).join("")}</div>
        <div class="small mut" style="margin-top:6px">…or add a new caretaker:</div><div class="row">${fld("en-ctn", "Name", "")}${fld("en-ctp", "Phone (SMS)", "")}${fld("en-ctr", "Relation", "Daughter")}<div class="field"><label for="en-ctl">Voice language</label>${langSel("en-ctl", S().defaultVoiceLang)}</div></div></div>
      </div>
      <div class="card" style="margin-top:16px"><h2>5 · First-aid cards the caretaker will see</h2><p class="small mut">Pre-selected from the template. Alarm screens always open the matching card.</p><div id="en-cards">${cardPicker(t.cards)}</div></div>
      <div class="card" style="margin-top:16px"><h2>6 · Consent</h2><div class="row">${fld("en-cby", "Consent given by *", "")}${fld("en-crel", "Relation to patient", "Self")}${fld("en-cdate", "Date", T, "date")}<div class="field"><label for="en-cmeth">Method</label><select id="en-cmeth"><option>Written (signed form)</option><option>Verbal (witnessed)</option><option>Thumbprint (witnessed)</option></select></div>${fld("en-cwit", "Witness", user().name)}</div>
        <label class="row small"><input type="checkbox" id="en-cok" style="width:auto"> Patient / guardian agrees to wear the hospital watch and to share watch data, location and check-ins with the hospital care team and named caretakers for the monitoring period. *</label>
        <label class="row small"><input type="checkbox" id="en-csms" style="width:auto" checked> Agrees to receive SMS alerts and reminders.</label></div>
      <div id="en-err" class="form-err" role="alert" style="display:none"></div>
      <div class="row" style="margin:16px 0"><button class="btn primary huge" id="en-go" style="min-width:260px"><span class="e">✅</span>Enrol & start monitoring</button></div>`;
    },
    after() {
      bindPicker($("#en-cards"));
      $("#en-tmpl").onchange = () => { const t = C[$("#en-tmpl").value]; $("#en-warn").value = t.warningSigns.join("\n"); $("#en-wound").value = t.wound; $("#en-act").value = t.activity; $("#en-diet").value = t.diet;
        const ds = $("#en-days"); if (![...ds.options].some(o => +o.value === t.days)) ds.insertAdjacentHTML("beforeend", `<option value="${t.days}">${t.days} days</option>`); ds.value = String(t.days);
        $("#en-cards").innerHTML = cardPicker(t.cards); bindPicker($("#en-cards")); };
      $("#en-go").onclick = () => {
        const v = (id) => $(id).value.trim(), errs = [];
        const name = v("#en-name"), age = Number(v("#en-age")), dx = v("#en-dx"), dev = v("#en-dev"), cby = v("#en-cby");
        const existing = $$("[data-ect]").filter(i => i.checked).map(i => i.dataset.ect), newCt = v("#en-ctn");
        if (!name) errs.push("Patient name is required.");
        if (v("#en-age") === "" || !isFinite(age) || age < 0 || age > 120) errs.push("Age must be a number between 0 and 120.");
        if (!dx) errs.push("Diagnosis / procedure is required.");
        if (!v("#en-dis") || !v("#en-adm")) errs.push("Admission and discharge dates are required.");
        else if (v("#en-adm") > v("#en-dis")) errs.push("Admission date must be on or before the discharge date.");
        if (!dev) errs.push("Choose a watch to pair.");
        if (!existing.length && !newCt) errs.push("Assign at least one caretaker (tick one or add a new one).");
        if (newCt && !/^\+?\d[\d\s-]{6,}$/.test(v("#en-ctp"))) errs.push("New caretaker needs a valid phone number.");
        if (!cby) errs.push("Record who gave consent.");
        if (!$("#en-cok").checked) errs.push("Consent to monitoring and data sharing must be ticked.");
        const lat = Number(v("#en-lat")), lng = Number(v("#en-lng")), rad = Number(v("#en-rad"));
        if (!isFinite(lat) || lat < -90 || lat > 90 || !isFinite(lng) || lng < -180 || lng > 180) errs.push("Home location must be valid latitude / longitude.");
        if (!isFinite(rad) || rad < 10 || rad > 100000) errs.push("Safe zone must be 10–100000 m.");
        const cards = pickedCards($("#en-cards")); if (!cards.length) errs.push("Pick at least one first-aid card.");
        showErr($("#en-err"), errs); if (errs.length) return;
        const tk = $("#en-tmpl").value, t = C[tk], days = +$("#en-days").value, dis = v("#en-dis");
        const ctIds = existing.slice();
        if (newCt) { const nu = { id: Store.uid("u"), role: "caretaker", name: newCt, phone: v("#en-ctp"), relation: v("#en-ctr") || "Caretaker", lang: $("#en-ctl").value, patients: [] }; Store.saveUser(nu); ctIds.push(nu.id); Store.audit("Caretaker added", nu.name + " (" + nu.relation + ")"); }
        const p = { id: "p_" + Date.now().toString(36), mrn: v("#en-mrn") || Store.nextMrn(), name, age, sex: $("#en-sex").value, town: v("#en-town"), conditions: [dx].concat(v("#en-cond").split(",").map(s => s.trim()).filter(Boolean)),
          condition: tk, status: "active", deviceId: null, home: { lat, lng }, safeRadius: rad, geofenceOn: true, caretakerId: ctIds[0], clinicianId: $("#en-cl").value,
          baseline: { hr: 78, spo2: 97, temp: 36.7, bpSys: 130, bpDia: 82 }, thresholds: JSON.parse(JSON.stringify(t.thresholds)), firstAidCards: cards,
          discharge: { admissionDate: v("#en-adm"), dischargeDate: dis, ward: v("#en-ward"), diagnosis: dx, doctor: v("#en-doc"), summary: v("#en-sum"), warningSigns: lines($("#en-warn").value), wound: v("#en-wound"), activity: v("#en-act"), diet: v("#en-diet") },
          monitoring: { start: dis, days, end: Store.addDays(dis, days) },
          consent: { by: cby, relation: v("#en-crel"), date: v("#en-cdate"), method: $("#en-cmeth").value, witness: v("#en-cwit"), recordedBy: user().name, dataSharing: true, smsConsent: $("#en-csms").checked } };
        Store.savePatient(p);
        ctIds.forEach(id => { const u = Store.getUser(id); u.patients = Array.from(new Set((u.patients || []).concat(p.id))); Store.saveUser(u); });
        Store.audit("Enrolled patient", p.name + " · " + t.label + " · " + days + " days", p.id);
        Store.audit("Consent recorded", "by " + cby + " (" + p.consent.method + ")", p.id);
        Store.audit("Caretakers assigned", ctIds.map(id => Store.getUser(id).name).join(", "), p.id);
        Store.audit("First-aid cards chosen", cards.join(", "), p.id);
        Engine.pairDevice(p.id, dev);
        const h = H(); Store.caretakersOf(p.id).forEach(c => { if (p.consent.smsConsent) SMS.send(c.phone, `[${h.short}] ${p.name} is now on home watch monitoring for ${days} days (${fmtD(dis)} – ${fmtD(p.monitoring.end)}). Hospital: ${h.emergencyLine}. Ambulance: ${S().emergencyNumbers.ambulance}.`, { patientId: p.id, toName: c.name + " (caretaker)" }); });
        toast("✅ " + p.name + " enrolled – watch " + dev + " paired"); location.hash = "#/manage/" + p.id;
      };
    }
  };

  /* ---------- threshold validation (shared by hospital defaults & per patient) ---------- */
  const RANGES = { hr: { low: [30, 100], high: [80, 200], critLow: [20, 90], critHigh: [100, 250] }, spo2: { low: [70, 100], critLow: [50, 99] },
    temp: { low: [30, 38], high: [36, 42], critHigh: [37, 43] }, bpSys: { low: [50, 130], high: [100, 220], critHigh: [120, 300] }, battery: { low: [1, 90] } };
  const NAMES = { hr: "Heart rate", spo2: "SpO₂", temp: "Temperature", bpSys: "Systolic BP", battery: "Battery" };
  const LBL = { low: "low", high: "amber high", critLow: "red low", critHigh: "red high" };
  const parseNum = (el) => { const raw = el.value.trim(); if (raw === "" || !/^[-+]?(\d+\.?\d*|\.\d+)$/.test(raw)) return NaN; return Number(raw); };
  function thTable(t, dis) {
    const row = (k, label, keys) => `<tr><td><b>${label}</b></td>${keys.map(([kk, l]) => `<td>${l}<input type="number" step="any" data-th="${k}.${kk}" value="${t[k][kk]}" style="max-width:90px" ${dis || ""}></td>`).join("")}</tr>`;
    return `<div class="scroll-x"><table>${row("hr", "❤️ Heart rate (bpm)", [["low", "amber low"], ["high", "amber high"], ["critLow", "red low"], ["critHigh", "red high"]])}${row("spo2", "🫁 SpO₂ (%)", [["low", "amber below"], ["critLow", "red below"]])}
      ${row("temp", "🌡️ Temp (°C)", [["low", "low"], ["high", "amber above"], ["critHigh", "red above"]])}${row("bpSys", "🩸 Systolic BP", [["low", "low"], ["high", "amber above"], ["critHigh", "red above"]])}${row("battery", "🔋 Battery %", [["low", "amber below"]])}</table></div>`;
  }
  function readThresholds(root, base) {
    const errs = [], bad = [], th = JSON.parse(JSON.stringify(base));
    const fail = (el, msg) => { errs.push(msg); if (el) bad.push(el); };
    const q = (a, b) => $("[data-th='" + a + "." + b + "']", root);
    $$("[data-th]", root).forEach(i => { i.classList.remove("invalid"); const [a, b] = i.dataset.th.split("."); const v = parseNum(i); const name = NAMES[a] + " " + (a === "spo2" || a === "battery" ? (b === "critLow" ? "red below" : "amber below") : LBL[b] || b); const [lo, hi] = RANGES[a][b];
      if (Number.isNaN(v)) return fail(i, name + ": enter a number (it can't be blank).");
      if (v < lo || v > hi) return fail(i, name + ": must be between " + lo + " and " + hi + ".");
      th[a][b] = v; });
    if (!errs.length) {
      const ord = (a, keys, label) => { const t = th[a]; for (let k = 0; k < keys.length - 1; k++) if (!(t[keys[k]] < t[keys[k + 1]])) { fail(q(a, keys[k]), label + ": " + (LBL[keys[k]] || keys[k]) + " (" + t[keys[k]] + ") must be lower than " + (LBL[keys[k + 1]] || keys[k + 1]) + " (" + t[keys[k + 1]] + ")."); bad.push(q(a, keys[k + 1])); return; } };
      ord("hr", ["critLow", "low", "high", "critHigh"], "Heart rate");
      if (!(th.spo2.critLow < th.spo2.low)) { fail(q("spo2", "critLow"), "SpO₂: red below (" + th.spo2.critLow + ") must be lower than amber below (" + th.spo2.low + ")."); bad.push(q("spo2", "low")); }
      ord("temp", ["low", "high", "critHigh"], "Temperature"); ord("bpSys", ["low", "high", "critHigh"], "Systolic BP");
    }
    bad.forEach(i => i && i.classList.add("invalid"));
    return { errs, th, bad };
  }

  /* ---------- MANAGE PATIENT (hospital control) ---------- */
  V.manage = {
    render(pid) {
      const p = Store.getPatient(pid); if (!p) return `<div class="card">Patient not found. <a href="#/hospital">Back</a></div>`;
      const d = p.discharge, m = p.monitoring, active = p.status === "active", dv = p.deviceId ? Store.getDevice(p.deviceId) : null;
      const avail = Store.getDevices().filter(x => x.status === "available"), cts = Store.getUsers().filter(u => u.role === "caretaker"), th = Engine.thresholdsFor(p);
      const meds = Store.getMeds(pid);
      const sec = (id, title, body) => `<div class="card" id="${id}" style="margin-top:16px"><h2>${title}</h2>${body}</div>`;
      return `<a href="#/${U.user().role === "clinician" ? "patient/" + pid : "hospital"}" class="small">← Back</a><div class="row between"><div><h1 style="margin-bottom:2px">✏️ Manage · ${esc(p.name)}</h1><div class="small mut">${esc(p.mrn)} · ${esc(U.condLabel(p))} · ${U.dayBadge(p)} ${U.riskPill(p)}</div></div><div class="row"><a class="btn" href="#/patient/${pid}">📋 Patient record</a><a class="btn" href="#/report/${pid}">🖨 Report</a></div></div>
      ${!active ? `<div class="disclaimer" style="margin-top:12px">⏹ Monitoring ended ${fmtDT(m.endedAt)} – <b>${esc(m.outcome)}</b>. The record is read-only.</div>` : ""}
      <fieldset class="plain" ${active ? "" : "disabled"}>
      ${sec("mg-plan", "🏥 Discharge record & monitoring plan", `${lockNote("edit_plan")}<fieldset class="plain" ${lock("edit_plan")}><div class="grid g2"><div>
        <div class="row">${fld("mg-adm", "Admission", d.admissionDate, "date")}${fld("mg-dis", "Discharge", d.dischargeDate, "date")}</div>${fld("mg-ward", "Ward", d.ward)}${fld("mg-dx", "Diagnosis / procedure", d.diagnosis)}${fld("mg-doc", "Discharging doctor", d.doctor)}${area("mg-sum", "Discharge summary", d.summary, 3)}</div>
        <div><div class="row">${fld("mg-start", "Monitoring start", m.start, "date")}${fld("mg-end", "Monitoring end", m.end, "date")}</div><div class="row">${[7, 14, 30].map(n => `<button type="button" class="btn sm" data-extend="${n}">+${n} days</button>`).join("")}</div>
        ${area("mg-warn", "Warning signs (one per line)", (d.warningSigns || []).join("\n"), 4)}${area("mg-wound", "Wound care", d.wound, 2)}${area("mg-act", "Activity", d.activity, 2)}${area("mg-diet", "Diet", d.diet, 2)}</div></div>
        <div id="mg-plan-err" class="form-err" style="display:none"></div><button class="btn primary" id="mg-plan-save">Save plan</button></fieldset>`)}
      ${sec("mg-watch", "⌚ Hospital watch", `${lockNote("pair")}<fieldset class="plain" ${lock("pair")}><div class="row"><div>Paired: <b>${esc(p.deviceId || "none")}</b> ${dv ? esc(dv.serial) : ""}</div>${p.deviceId ? U.deviceCell(p) : ""}</div>
        <div class="row" style="margin-top:8px"><select id="mg-dev" style="max-width:240px"><option value="">– choose available watch –</option>${avail.map(x => `<option value="${x.id}">${esc(x.id)} · ${esc(x.serial)}</option>`).join("")}</select><button class="btn primary sm" id="mg-pair">${p.deviceId ? "Replace watch" : "Pair watch"}</button>${p.deviceId ? '<button class="btn sm" id="mg-unpair">Unpair (watch returned)</button>' : ""}</div></fieldset>`)}
      ${sec("mg-ct", "👪 Caretakers", `${lockNote("assign_caretaker")}<fieldset class="plain" ${lock("assign_caretaker")}><div class="grid g3 small">${cts.map(u => `<label class="row small" style="margin:0"><input type="checkbox" style="width:auto" data-mct="${u.id}" ${(u.patients || []).includes(pid) ? "checked" : ""}> ${esc(u.name)} <span class="mut">(${esc(u.relation || "")}, ${esc(U.LANGS()[u.lang] || u.lang)})</span></label>`).join("")}</div>
        <div class="row" style="margin-top:6px">${fld("mg-ctn", "New caretaker name", "")}${fld("mg-ctp", "Phone", "")}${fld("mg-ctr", "Relation", "")}<div class="field"><label for="mg-ctl">Voice</label>${langSel("mg-ctl", S().defaultVoiceLang)}</div></div><button class="btn primary sm" id="mg-ct-save">Save caretakers</button><p class="tiny mut">Caretakers see a simplified view and cannot change any clinical settings.</p></fieldset>`)}
      ${sec("mg-fa", "🩹 First-aid cards for the caretaker", `${lockNote("choose_cards")}<fieldset class="plain" ${lock("choose_cards")}><div id="mg-cards">${cardPicker(p.firstAidCards || [])}</div><button class="btn primary sm" id="mg-fa-save" style="margin-top:8px">Save cards</button></fieldset>`)}
      ${sec("mg-th", "📈 Alert limits for this patient", `${lockNote("thresholds", "Hospital Admin / clinicians")}<p class="small mut">Starts from the hospital defaults + the ${esc(U.condLabel(p))} template. ⚠ Must be set by a clinician.</p><fieldset class="plain" ${lock("thresholds")}><div id="mg-th-tbl">${thTable(th)}</div>
        <div class="row">${fld("mg-rad", "Safe zone (m)", p.safeRadius, "number")}<label class="row small" style="margin:0"><input type="checkbox" id="mg-gf" style="width:auto" ${p.geofenceOn !== false ? "checked" : ""}> Safe-zone alert on</label></div>
        <div id="mg-th-err" class="form-err" role="alert" style="display:none"></div><button class="btn primary sm" id="mg-th-save">Save limits</button> <button class="btn sm" id="mg-th-reset">Reset to template</button></fieldset>`)}
      ${sec("mg-meds", "💊 Discharge medicines", `${lockNote("meds", "the care team")}<fieldset class="plain" ${lock("meds")}><div class="scroll-x"><table><tr><th>Medicine</th><th>Dose</th><th>Times</th><th>Notes</th><th></th></tr>${meds.map(x => `<tr><td><b>${esc(x.drug)}</b></td><td>${esc(x.dose)}</td><td>${x.times.join(", ")}</td><td class="small">${esc(x.notes || "")}</td><td><button class="btn sm" data-mdel="${x.id}" aria-label="Remove">🗑</button></td></tr>`).join("") || '<tr><td colspan="5" class="mut">No medicines</td></tr>'}</table></div>
        <div class="row">${fld("md-drug", "Medicine", "")}${fld("md-dose", "Dose", "")}${fld("md-times", "Times (24h, comma separated)", "08:00, 20:00")}${fld("md-notes", "Notes", "")}</div><button class="btn primary sm" id="md-add">Add medicine</button></fieldset>
        <p class="small" style="margin-top:8px">📅 Follow-up appointments are managed on the <a href="#/patient/${pid}">patient record</a>.</p>`)}
      ${sec("mg-consent", "✍️ Consent & enrolment record", `<fieldset class="plain" ${lock("edit_plan")}><div class="row">${fld("mg-cby", "Consent by", p.consent.by)}${fld("mg-crel", "Relation", p.consent.relation)}${fld("mg-cdate", "Date", p.consent.date, "date")}${fld("mg-cmeth", "Method", p.consent.method)}${fld("mg-cwit", "Witness", p.consent.witness)}</div>
        <p class="small mut">Recorded by ${esc(p.consent.recordedBy || "–")} · data sharing: ${p.consent.dataSharing ? "yes" : "no"} · SMS: ${p.consent.smsConsent ? "yes" : "no"}</p><button class="btn sm" id="mg-c-save">Save consent record</button></fieldset>`)}
      ${sec("mg-endsec", "⏹ End monitoring", `${lockNote("end")}<fieldset class="plain" ${lock("end")}><p class="small">Stops all alarms and reminders, unpairs watch ${esc(p.deviceId || "")} (goes to cleaning), tells the caretaker by SMS and creates the end-of-monitoring report.</p>
        <div class="row"><div class="field"><label for="mg-out">Outcome</label><select id="mg-out">${["Completed – no readmission", "Readmitted to hospital", "Transferred to other care", "Patient/family withdrew consent", "Died", "Other"].map(o => `<option>${o}</option>`).join("")}</select></div></div>
        ${area("mg-endsum", "Closing summary", "", 3)}<button class="btn red" id="mg-end">⏹ End monitoring & unpair watch</button></fieldset>`)}
      </fieldset>`;
    },
    after(pid) {
      const p = () => Store.getPatient(pid); if (!p()) return; const P = p();
      bindPicker($("#mg-cards") || document.createElement("div"));
      const v = (id) => $(id).value.trim();
      $$("[data-extend]").forEach(b => b.onclick = () => { const cur = $("#mg-end").value || P.monitoring.end; $("#mg-end").value = Store.addDays(cur, +b.dataset.extend); });
      $("#mg-plan-save").onclick = () => { const errs = [];
        if (!v("#mg-dx")) errs.push("Diagnosis is required."); if (!v("#mg-start") || !v("#mg-end") || v("#mg-end") <= v("#mg-start")) errs.push("Monitoring end must be after the start.");
        if (v("#mg-adm") > v("#mg-dis")) errs.push("Admission must be on or before discharge.");
        showErr($("#mg-plan-err"), errs); if (errs.length) return;
        const q = p(); Object.assign(q.discharge, { admissionDate: v("#mg-adm"), dischargeDate: v("#mg-dis"), ward: v("#mg-ward"), diagnosis: v("#mg-dx"), doctor: v("#mg-doc"), summary: v("#mg-sum"), warningSigns: lines($("#mg-warn").value), wound: v("#mg-wound"), activity: v("#mg-act"), diet: v("#mg-diet") });
        const oldEnd = q.monitoring.end; q.monitoring.start = v("#mg-start"); q.monitoring.end = v("#mg-end"); q.monitoring.days = Store.daysBetween(q.monitoring.start, q.monitoring.end);
        Store.savePatient(q); Store.audit("Care plan updated", q.name + (oldEnd !== q.monitoring.end ? " · monitoring end " + oldEnd + " → " + q.monitoring.end : ""), pid); toast("Plan saved"); U.render(); };
      const pair = $("#mg-pair"); if (pair) pair.onclick = () => { const dev = $("#mg-dev").value; if (!dev) return toast("Choose a watch"); try { Engine.pairDevice(pid, dev); toast("⌚ " + dev + " paired"); U.render(); } catch (e) { toast("❌ " + e.message); } };
      const un = $("#mg-unpair"); if (un) un.onclick = () => { if (!confirm("Unpair this watch? Monitoring data will stop until a new watch is paired.")) return; Engine.unpairDevice(pid, "returned"); toast("Watch unpaired"); U.render(); };
      $("#mg-ct-save").onclick = () => { const ids = $$("[data-mct]").filter(i => i.checked).map(i => i.dataset.mct);
        if (v("#mg-ctn")) { if (!/^\+?\d[\d\s-]{6,}$/.test(v("#mg-ctp"))) return toast("New caretaker needs a valid phone"); const nu = { id: Store.uid("u"), role: "caretaker", name: v("#mg-ctn"), phone: v("#mg-ctp"), relation: v("#mg-ctr") || "Caretaker", lang: $("#mg-ctl").value, patients: [] }; Store.saveUser(nu); ids.push(nu.id); Store.audit("Caretaker added", nu.name); }
        if (!ids.length) return toast("At least one caretaker is required");
        Store.getUsers().filter(u => u.role === "caretaker").forEach(u => { const has = (u.patients || []).includes(pid), want = ids.includes(u.id); if (has !== want) { u.patients = want ? (u.patients || []).concat(pid) : u.patients.filter(x => x !== pid); Store.saveUser(u); } });
        const q = p(); q.caretakerId = ids[0]; Store.savePatient(q); Store.audit("Caretakers assigned", ids.map(id => Store.getUser(id).name).join(", "), pid); toast("Caretakers saved"); U.render(); };
      $("#mg-fa-save").onclick = () => { const cards = pickedCards($("#mg-cards")); if (!cards.length) return toast("Pick at least one card"); const q = p(); q.firstAidCards = cards; Store.savePatient(q); Store.audit("First-aid cards chosen", q.name + " · " + cards.join(", "), pid); toast("First-aid cards saved"); };
      $("#mg-th-save").onclick = () => { const res = readThresholds($("#mg-th-tbl"), Engine.thresholdsFor(p())); const rad = Number(v("#mg-rad")); if (!isFinite(rad) || rad < 10 || rad > 100000) { res.errs.push("Safe zone must be 10–100000 m."); $("#mg-rad").classList.add("invalid"); }
        showErr($("#mg-th-err"), res.errs); if (res.errs.length) return;
        const q = p(); q.thresholds = res.th; q.safeRadius = rad; q.geofenceOn = $("#mg-gf").checked; Store.savePatient(q); Store.audit("Patient alert limits changed", q.name + " · HR " + res.th.hr.low + "-" + res.th.hr.high + ", SpO₂<" + res.th.spo2.low + ", T>" + res.th.temp.high + ", SBP>" + res.th.bpSys.high, pid); toast("Limits saved"); };
      $("#mg-th-reset").onclick = () => { const q = p(); q.thresholds = JSON.parse(JSON.stringify(C[q.condition].thresholds)); Store.savePatient(q); Store.audit("Patient alert limits reset to template", q.name, pid); toast("Reset to template"); U.render(); };
      $$("[data-mdel]").forEach(b => b.onclick = () => { const md = Store.getMeds().find(x => x.id === b.dataset.mdel); Store.deleteMed(b.dataset.mdel); Store.audit("Medicine removed", p().name + " · " + (md ? md.drug : ""), pid); U.render(); });
      $("#md-add").onclick = () => { const drug = v("#md-drug"); const times = v("#md-times").split(",").map(s => s.trim()).filter(s => /^\d{2}:\d{2}$/.test(s)); if (!drug || !times.length) return toast("Medicine and valid times (HH:MM) needed");
        Store.saveMed({ id: Store.uid("m"), patientId: pid, drug, dose: v("#md-dose"), times, notes: v("#md-notes"), active: true }); Store.audit("Medicine added", p().name + " · " + drug + " " + v("#md-dose") + " @ " + times.join(","), pid); U.render(); };
      $("#mg-c-save").onclick = () => { const q = p(); Object.assign(q.consent, { by: v("#mg-cby"), relation: v("#mg-crel"), date: v("#mg-cdate"), method: v("#mg-cmeth"), witness: v("#mg-cwit") }); Store.savePatient(q); Store.audit("Consent record updated", q.name, pid); toast("Consent saved"); };
      $("#mg-end").onclick = () => { if (!confirm("End monitoring for " + p().name + "? Alarms stop and the watch is unpaired.")) return; Engine.endMonitoring(pid, $("#mg-out").value, v("#mg-endsum")); toast("⏹ Monitoring ended"); location.hash = "#/report/" + pid; };
    }
  };

  /* ---------- ADMIN AREA ---------- */
  const TABS = [["patients", "👥 Patients", "enrol"], ["devices", "⌚ Watches", "pair"], ["profile", "🏥 Hospital profile", "hospital_settings"], ["staff", "👪 Staff & caretakers", "hospital_settings"], ["templates", "🧩 Condition templates", "enrol"],
    ["thresholds", "📈 Default limits", "hospital_settings"], ["sms", "✉️ SMS", "hospital_settings"], ["voice", "🔊 Languages & voice", "hospital_settings"], ["device", "📡 Device API", "hospital_settings"], ["audit", "🧾 Audit log", "export"], ["data", "🗄 Data & export", "export"]];
  V.admin = {
    render(tab) {
      const tabs = TABS.filter(t => U.can(t[2])); tab = tabs.some(t => t[0] === tab) ? tab : tabs[0][0]; this.tab = tab;
      return `<h1>⚙️ ${U.user().role === "admin" ? "Hospital administration" : "Manage"}</h1><div class="tabs">${tabs.map(([k, l]) => `<a href="#/admin/${k}" class="${k === tab ? "on" : ""}">${l}</a>`).join("")}</div><div id="adm">${this["t_" + tab]()}</div>`;
    },
    after() { this.update = null; const f = this["b_" + this.tab]; if (f) f.call(this); },
    t_patients() {
      const ps = Store.getPatients();
      return `<div class="card scroll-x"><div class="row between"><h2>All enrolled patients</h2><a class="btn primary sm" href="#/enrol">➕ Enrol</a></div><table class="wide"><tr><th>Patient</th><th>Template</th><th>Monitoring</th><th>Watch</th><th>Caretakers</th><th>Status</th><th></th></tr>${ps.map(p => `<tr><td><b>${esc(p.name)}</b><div class="tiny mut">${esc(p.mrn)}</div></td><td class="small">${esc(U.condLabel(p))}</td><td>${U.dayBadge(p)}<div class="tiny mut">${fmtD(p.monitoring.start)} → ${fmtD(p.monitoring.end)}</div></td><td>${esc(p.deviceId || "–")}</td><td class="small">${Store.caretakersOf(p.id).map(c => esc(c.name)).join(", ")}</td><td>${p.status === "active" ? U.riskPill(p) : '<span class="pill st-grey">ended</span>'}</td><td class="nowrap"><a class="btn sm primary" href="#/manage/${p.id}">Manage</a> <a class="btn sm" href="#/report/${p.id}">Report</a></td></tr>`).join("")}</table></div>`;
    },
    t_devices() {
      const ds = Store.getDevices();
      return `<div class="card scroll-x"><h2>⌚ Hospital watch inventory</h2><p class="small mut">Watches belong to the hospital. They are paired at enrolment and come back for cleaning & charging when monitoring ends.</p>
        <table class="wide"><tr><th>Watch ID</th><th>Serial</th><th>Status</th><th>Patient</th><th>Live status</th><th></th></tr>${ds.map(d => { const p = d.patientId && Store.getPatient(d.patientId);
          return `<tr><td><b>${esc(d.id)}</b><div class="tiny mut">${esc(d.model || "")}</div></td><td class="small">${esc(d.serial || "")}</td><td><span class="pill ${d.status === "paired" ? "st-green" : d.status === "available" ? "st-info" : d.status === "cleaning" ? "st-amber" : "st-grey"}">${esc(d.status)}</span>${d.notes ? `<div class="tiny mut">${esc(d.notes)}</div>` : ""}</td>
          <td>${p ? `<a href="#/patient/${p.id}">${esc(p.name)}</a>` : "–"}</td><td>${p ? U.deviceCell(p) : ""}</td>
          <td class="nowrap">${d.status === "cleaning" || d.status === "maintenance" ? `<button class="btn sm" data-dv="available" data-id="${d.id}">✅ Cleaned & ready</button>` : ""}${d.status === "available" ? `<button class="btn sm" data-dv="maintenance" data-id="${d.id}">🔧 Maintenance</button>` : ""}${p ? `<a class="btn sm" href="#/manage/${p.id}">Manage</a>` : ""}</td></tr>`; }).join("")}</table>
        <h3 style="margin-top:12px">Register a new watch</h3><div class="row">${fld("dv-id", "Watch ID (device_id)", "EW-" + (1000 + ds.length + 1))}${fld("dv-sn", "Serial", "")}</div><button class="btn primary sm" id="dv-add">Add watch</button></div>`;
    },
    b_devices() {
      $$("[data-dv]").forEach(b => b.onclick = () => { const d = Store.getDevice(b.dataset.id); d.status = b.dataset.dv; d.notes = ""; Store.saveDevice(d); Store.audit("Watch status", d.id + " → " + d.status); U.render(); });
      $("#dv-add").onclick = () => { const id = $("#dv-id").value.trim(); if (!/^[A-Za-z0-9_-]{3,}$/.test(id)) return toast("Enter a valid watch ID"); if (Store.getDevice(id)) return toast("That watch ID already exists");
        Store.saveDevice({ id, serial: $("#dv-sn").value.trim(), model: "ElderCare Watch v2 (demo)", status: "available", patientId: null }); Store.audit("Watch registered", id); U.render(); };
    },
    t_profile() {
      const h = H(), s = S();
      return `<div class="grid g2"><div class="card"><h2>🏥 Hospital profile</h2><p class="small mut">Shown to every user, on SMS and on printed reports. Default is a fictional demo hospital.</p>
        ${fld("hp-name", "Hospital name", h.name)}<div class="row">${fld("hp-short", "Short name / logo initials (max 5)", h.short, "text", 'maxlength="5"')}${fld("hp-color", "Brand colour", h.color, "color", 'style="height:40px;padding:2px"')}</div>
        ${fld("hp-dept", "Department", h.department)}<div class="row">${fld("hp-phone", "Main / ward phone", h.phone, "tel")}${fld("hp-emerg", "24h emergency line", h.emergencyLine, "tel")}</div>${fld("hp-addr", "Address", h.address)}
        <div class="row">${fld("hp-lat", "Map latitude", h.location.lat, "number", 'step="any"')}${fld("hp-lng", "Map longitude", h.location.lng, "number", 'step="any"')}</div>
        <div class="row">${fld("hp-app", "App name", s.appName)}${fld("hp-off", "Watch offline after (min)", s.offlineMinutes, "number")}${fld("hp-ci", "Check-in reminder after", s.checkinReminderTime, "time")}</div>
        <div id="hp-err" class="form-err" style="display:none"></div><button class="btn primary" id="hp-save">Save hospital profile</button></div>
        <div class="card"><h2>📍 Location</h2><div id="hp-map" class="map"></div><p class="tiny mut">Click the map to move the hospital pin.</p><h3>National emergency numbers (Ghana)</h3><p class="small">Ambulance <b>193</b> · General emergency <b>112</b> · Police <b>191</b> / 18555 · Fire <b>192</b> (Ministry of the Interior list; National Ambulance Service also answers on 112). Set in <code>js/config.js</code>.</p></div></div>`;
    },
    b_profile() {
      const h = H(); const m = U.makeMap("hp-map", [h.location.lat, h.location.lng], 13); const mk = L.marker([h.location.lat, h.location.lng]).addTo(m);
      m.on("click", (e) => { mk.setLatLng(e.latlng); $("#hp-lat").value = e.latlng.lat.toFixed(5); $("#hp-lng").value = e.latlng.lng.toFixed(5); });
      $("#hp-save").onclick = () => { const v = (id) => $(id).value.trim(), errs = [];
        if (!v("#hp-name")) errs.push("Hospital name is required."); if (!/^[A-Za-z0-9]{1,5}$/.test(v("#hp-short"))) errs.push("Short name: 1–5 letters/digits.");
        if (!/^\+?\d[\d\s-]{2,}$/.test(v("#hp-phone")) || !/^\+?\d[\d\s-]{2,}$/.test(v("#hp-emerg"))) errs.push("Phone numbers must contain digits only (spaces/dashes allowed).");
        const lat = Number(v("#hp-lat")), lng = Number(v("#hp-lng")); if (!isFinite(lat) || Math.abs(lat) > 90 || !isFinite(lng) || Math.abs(lng) > 180) errs.push("Location must be valid latitude / longitude.");
        const off = Number(v("#hp-off")); if (!isFinite(off) || off < 0.2 || off > 240) errs.push("Offline minutes must be 0.2–240.");
        showErr($("#hp-err"), errs); if (errs.length) return;
        Store.saveSettings({ appName: v("#hp-app") || "ElderCare Watch", offlineMinutes: off, checkinReminderTime: v("#hp-ci") || "10:00", hospital: { name: v("#hp-name"), short: v("#hp-short").toUpperCase(), color: v("#hp-color"), department: v("#hp-dept"), phone: v("#hp-phone"), emergencyLine: v("#hp-emerg"), address: v("#hp-addr"), location: { lat, lng } } });
        Store.audit("Hospital profile saved", v("#hp-name")); toast("Hospital profile saved"); U.renderTop(); };
    },
    t_staff() {
      const us = Store.getUsers(), ps = Store.getPatients().filter(p => p.status === "active");
      const staff = (role, title) => `<h2 style="margin-top:18px">${title}</h2><table><tr><th>Name</th><th>Title</th><th>Phone</th></tr>${us.filter(u => u.role === role).map(u => `<tr><td>${esc(u.name)}</td><td>${esc(u.title || "")}</td><td><input data-uphone="${u.id}" value="${esc(u.phone)}" style="max-width:150px"></td></tr>`).join("")}</table>`;
      return `<div class="card scroll-x"><h2>👪 Caretakers</h2><p class="small mut">Caretakers are assigned by the hospital. Each hears alarms in their own language.</p>
        <table><tr><th>Name</th><th>Phone (SMS)</th><th>Voice language</th><th>Cares for</th></tr>${us.filter(u => u.role === "caretaker").map(u => `<tr><td>${esc(u.name)}<div class="tiny mut">${esc(u.relation || "")}</div></td><td><input data-uphone="${u.id}" value="${esc(u.phone)}" style="max-width:150px"></td>
          <td><select data-ulang="${u.id}">${Object.keys(U.LANGS()).map(l => `<option value="${l}" ${u.lang === l ? "selected" : ""}>${esc(U.LANGS()[l])}</option>`).join("")}</select></td>
          <td>${ps.map(p => `<label class="row small" style="margin:0"><input type="checkbox" style="width:auto" data-upat="${u.id}" value="${p.id}" ${(u.patients || []).includes(p.id) ? "checked" : ""}> ${esc(p.name)}</label>`).join("")}</td></tr>`).join("")}</table>
        ${staff("clinician", "🩺 Clinicians")}${staff("coordinator", "📋 Discharge coordinators")}${staff("admin", "🏥 Hospital admins")}
        <h3 style="margin-top:12px">Add staff member</h3><div class="row">${fld("ns-name", "Name", "")}<div class="field"><label for="ns-role">Role</label><select id="ns-role"><option value="clinician">Clinician</option><option value="coordinator">Discharge coordinator</option><option value="admin">Hospital admin</option></select></div>${fld("ns-title", "Title", "Nurse")}${fld("ns-phone", "Phone", "")}</div><button class="btn primary" id="ns-add">Add staff</button>
        <p class="tiny mut">Real deployment: each staff member signs in with their own account (not role buttons).</p></div>`;
    },
    b_staff() {
      $$("[data-uphone]").forEach(i => i.onchange = () => { const u = Store.getUser(i.dataset.uphone); u.phone = i.value.trim(); Store.saveUser(u); Store.audit("Phone changed", u.name); toast("Saved"); });
      $$("[data-ulang]").forEach(i => i.onchange = () => { const u = Store.getUser(i.dataset.ulang); u.lang = i.value; Store.saveUser(u); Sound.unlock(); Sound.voice("all_ok", u.lang); Store.audit("Caretaker language", u.name + " → " + u.lang); toast(u.name + ": " + U.LANGS()[u.lang]); });
      $$("[data-upat]").forEach(i => i.onchange = () => { const u = Store.getUser(i.dataset.upat); u.patients = $$(`[data-upat="${u.id}"]`).filter(x => x.checked).map(x => x.value); Store.saveUser(u); Store.audit("Caretaker assignment", u.name + " → " + u.patients.join(",")); toast("Saved"); });
      $("#ns-add").onclick = () => { const n = $("#ns-name").value.trim(); if (!n) return; const role = $("#ns-role").value; Store.saveUser({ id: Store.uid("u"), role, name: n, title: $("#ns-title").value, phone: $("#ns-phone").value.trim() }); Store.audit("Staff added", n + " (" + U.ROLE_NAME[role] + ")"); U.render(); };
    },
    t_templates() {
      return `<p class="small mut">Templates pre-fill enrolment. Edit them in <code>js/conditions.js</code> (clinical sign-off needed). Every value can be changed per patient.</p><div class="grid g2">${Object.entries(C).map(([k, c]) => { const th = Engine.thresholdsFor({ thresholds: c.thresholds });
        return `<div class="card"><div class="row">${FA.icon(c.icon, 48)}<div><h2 style="margin:0">${esc(c.label)}</h2><div class="small mut">${c.days} days · base risk +${c.risk >= 2 ? 1 : 0}</div></div></div>
          <div class="small">❤️ ${th.hr.low}–${th.hr.high} (red ≤${th.hr.critLow} / ≥${th.hr.critHigh}) · 🫁 &lt;${th.spo2.low} (red ≤${th.spo2.critLow}) · 🌡️ &gt;${th.temp.high} (red ≥${th.temp.critHigh}) · 🩸 &gt;${th.bpSys.high} (red ≥${th.bpSys.critHigh})</div>
          <div style="margin:6px 0">${c.cards.map(id => `<span class="chip">${FA.icon(FA.CARDS[id].symbol, 22)} ${esc(FA.CARDS[id].title.en)}</span>`).join(" ")}</div><ul class="small">${c.warningSigns.map(w => `<li>${esc(w)}</li>`).join("")}</ul></div>`; }).join("")}</div>`;
    },
    t_thresholds() {
      const s = S();
      return `<div class="card"><h2>📈 Hospital default alert limits</h2><p class="small">Used for every patient unless the condition template or a clinician sets a patient-specific value. ⚠ Demo values – must be set by the hospital's clinicians.</p>
        <div id="th-tbl">${thTable(s.thresholds)}</div>
        <div class="row" style="margin-top:10px">${fld("th-grace", "Missed-dose after (minutes)", s.missedDoseGraceMinutes, "number")}${fld("th-cool", "Repeat same alert after (minutes)", s.alertCooldownMinutes, "number")}${fld("th-int", "Watch reading every (ms)", s.telemetryIntervalMs, "number")}</div>
        <div id="th-err" class="form-err" role="alert" style="display:none"></div><button class="btn primary" id="th-save">Save default limits</button></div>`;
    },
    b_thresholds() {
      $("#th-save").onclick = () => {
        const res = readThresholds($("#th-tbl"), S().thresholds);
        const num = (id, label, lo, hi) => { const el = $(id), v = parseNum(el); el.classList.remove("invalid"); if (Number.isNaN(v)) { res.errs.push(label + ": enter a number (it can't be blank)."); el.classList.add("invalid"); return; } if (v < lo || v > hi || !Number.isInteger(v)) { res.errs.push(label + ": must be a whole number between " + lo + " and " + hi + "."); el.classList.add("invalid"); return; } return v; };
        const grace = num("#th-grace", "Missed-dose after (minutes)", 1, 240), cool = num("#th-cool", "Repeat same alert after (minutes)", 0, 240), intv = num("#th-int", "Watch reading every (ms)", 1000, 60000);
        showErr($("#th-err"), res.errs); if (res.errs.length) { const f = $(".invalid"); f && f.focus(); return; }
        Store.saveSettings({ thresholds: res.th, missedDoseGraceMinutes: grace, alertCooldownMinutes: cool, telemetryIntervalMs: intv }); Store.audit("Hospital default limits changed", "HR " + res.th.hr.low + "-" + res.th.hr.high + ", SpO₂<" + res.th.spo2.low); toast("Thresholds saved"); };
    },
    t_sms() {
      const c = S().sms;
      return `<div class="card" style="max-width:760px"><h2>SMS provider</h2><p class="small"><b>Simulate</b> writes messages to the SMS outbox only. <b>Live</b> calls the provider's API from this browser – for real use send SMS from the hospital's server so the key stays secret.</p>
        <div class="row"><div class="field"><label for="sm-mode">Mode</label><select id="sm-mode"><option value="simulate" ${c.mode !== "live" ? "selected" : ""}>Simulate (no real SMS)</option><option value="live" ${c.mode === "live" ? "selected" : ""}>Live</option></select></div>
        <div class="field"><label for="sm-prov">Provider</label><select id="sm-prov">${[["arkesel", "Arkesel (Ghana)"], ["hubtel", "Hubtel (Ghana)"], ["twilio", "Twilio"]].map(([k, l]) => `<option value="${k}" ${c.provider === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>${fld("sm-sender", "Sender ID (max 11 chars)", c.senderId)}</div>
        <h3>Arkesel</h3>${fld("sm-ark", "API key", c.arkesel.apiKey, "password")}
        <h3>Hubtel</h3><div class="row">${fld("sm-hid", "Client ID", c.hubtel.clientId)}${fld("sm-hsec", "Client secret", c.hubtel.clientSecret, "password")}</div>
        <h3>Twilio</h3><div class="row">${fld("sm-tsid", "Account SID", c.twilio.accountSid)}${fld("sm-ttok", "Auth token", c.twilio.authToken, "password")}${fld("sm-tfrom", "From number", c.twilio.fromNumber)}</div>
        <h3>Who gets SMS</h3><div class="row">${fld("sm-clin", "On-call monitoring line", c.clinicianPhone)}
        <label class="row small" style="margin:0"><input type="checkbox" style="width:auto" id="sm-camber" ${c.notifyCaretakerOn.includes("amber") ? "checked" : ""}> Caretakers also get amber alerts</label>
        <label class="row small" style="margin:0"><input type="checkbox" style="width:auto" id="sm-damber" ${c.notifyClinicianOn.includes("amber") ? "checked" : ""}> Clinicians also get amber alerts</label></div>
        <button class="btn primary" id="sm-save">Save SMS settings</button> <a class="btn" href="#/sms">Open outbox</a></div>`;
    },
    b_sms() { $("#sm-save").onclick = () => {
      if ($("#sm-mode").value === "live" && !confirm("Live mode will send REAL SMS (and may cost money) using your API key. Continue?")) return;
      Store.saveSettings({ sms: { mode: $("#sm-mode").value, provider: $("#sm-prov").value, senderId: $("#sm-sender").value.slice(0, 11), arkesel: { apiKey: $("#sm-ark").value }, hubtel: { clientId: $("#sm-hid").value, clientSecret: $("#sm-hsec").value },
        twilio: { accountSid: $("#sm-tsid").value, authToken: $("#sm-ttok").value, fromNumber: $("#sm-tfrom").value }, clinicianPhone: $("#sm-clin").value,
        notifyCaretakerOn: $("#sm-camber").checked ? ["red", "amber"] : ["red"], notifyClinicianOn: $("#sm-damber").checked ? ["red", "amber"] : ["red"] } }); Store.audit("SMS settings saved", $("#sm-mode").value + " / " + $("#sm-prov").value); toast("SMS settings saved"); U.renderTop(); }; },
    t_voice() {
      const langs = Object.keys(U.LANGS());
      return `<div class="card"><h2>🔊 Voice messages by language</h2>
        <p class="small">Phrases are in <code>js/phrases.js</code>. Audio files are in <code>audio/&lt;lang&gt;/&lt;key&gt;.mp3</code>; drop in a native-speaker recording with the same name to replace any message. If a file is missing, the browser reads the text aloud instead.</p>
        <p class="small" style="background:#fef3c7;padding:8px;border-radius:8px">⚠️ <b>Needs native-speaker check:</b> Twi and especially Kusaal sentences (and the first-aid card titles) are drafts; the audio is machine-generated (Meta MMS text-to-speech, non-commercial licence). Have native Twi and Kusaal speakers correct and record them before real use.</p>
        <div class="row" style="margin-bottom:8px"><label style="margin:0" for="vc-def">Default language for new caretakers</label><select id="vc-def" style="max-width:200px">${langs.map(l => `<option value="${l}" ${S().defaultVoiceLang === l ? "selected" : ""}>${esc(U.LANGS()[l])}</option>`).join("")}</select></div>
        <div class="scroll-x"><table><tr><th>Message</th>${langs.map(l => `<th>${esc(U.LANGS()[l])}</th>`).join("")}</tr>${Object.entries(window.PHRASES).map(([k, ph]) => `<tr><td><span style="font-size:1.4rem">${ph.icon}</span> <code class="tiny">${k}</code></td>${langs.map(l => `<td class="small">${esc(ph[l] || "—")}<br><button class="btn sm" data-play="${k}" data-lang="${l}">▶ Play</button></td>`).join("")}</tr>`).join("")}</table></div></div>`;
    },
    b_voice() { $$("[data-play]").forEach(b => b.onclick = async () => { Sound.unlock(); Sound.stop(); const how = await Sound.voice(b.dataset.play, b.dataset.lang); toast(how === "file" ? "Played audio file" : "Played with browser speech (no audio file)"); });
      $("#vc-def").onchange = (e) => { Store.saveSettings({ defaultVoiceLang: e.target.value }); Store.audit("Default voice language", e.target.value); toast("Saved"); }; },
    t_device() { return U.deviceDocs(); }, b_device() { U.bindDeviceDocs(); },
    t_audit() {
      return `<div class="card scroll-x"><div class="row between"><h2>🧾 Audit log</h2><div class="row"><input id="au-q" placeholder="Filter (name, action…)" style="max-width:240px"><button class="btn sm" data-csv="audit">⬇ CSV</button></div></div><p class="small mut">Every change made by hospital admins, coordinators and clinicians (stored in this browser for the demo).</p>
        <table class="wide"><thead><tr><th>Time</th><th>User</th><th>Action</th><th>Detail</th></tr></thead><tbody id="au-rows"></tbody></table></div>`;
    },
    b_audit() { const draw = () => { const q = ($("#au-q").value || "").toLowerCase(); $("#au-rows").innerHTML = Store.getAudit().filter(a => !q || (a.by + a.action + a.detail).toLowerCase().includes(q)).slice(0, 300).map(a => `<tr><td class="tiny nowrap">${fmtDT(a.ts)}</td><td class="small">${U.ROLE_ICON[a.role] || "⚙️"} ${esc(a.by)}</td><td><b class="small">${esc(a.action)}</b></td><td class="small">${esc(a.detail)}</td></tr>`).join("") || '<tr><td colspan="4" class="mut">No entries</td></tr>'; };
      $("#au-q").oninput = draw; draw(); bindExport($("#adm")); this.update = draw; },
    t_data() {
      const ps = Store.getPatients();
      return `<div class="card"><h2>🗄 Data & exports</h2><p class="small">CSV files open in Excel / Google Sheets for hospital records and audits. All demo data is stored in this browser (localStorage) through <code>js/store.js</code>; a real deployment needs a secure hospital server (see README).</p>
        ${exportBtns()}<div class="row" style="margin-top:8px"><select id="dt-rp" style="max-width:280px">${ps.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select><button class="btn sm" id="dt-read">⬇ Watch readings CSV</button></div>
        <div class="row" style="margin-top:14px"><button class="btn" id="dt-export">⬇ Full JSON backup</button>${U.can("hospital_settings") ? '<button class="btn red" id="dt-reset">↺ Reset demo data</button>' : ""}</div></div>`;
    },
    b_data() {
      bindExport($("#adm"));
      $("#dt-read").onclick = () => exportCSV("readings", $("#dt-rp").value);
      const rs = $("#dt-reset"); if (rs) rs.onclick = () => { if (confirm("Reset all demo data?")) { Store.resetDemo(); U.markAllSeen(); Store.audit("Demo data reset"); toast("Demo data reset"); location.hash = "#/"; } };
      $("#dt-export").onclick = () => { const o = {}; Object.keys(localStorage).filter(k => k.startsWith(Store.db.prefix)).forEach(k => o[k] = JSON.parse(localStorage.getItem(k))); U.download("eldercare-v2-backup.json", JSON.stringify(o, null, 2), "application/json"); Store.audit("Data exported (JSON backup)"); };
    }
  };
})();

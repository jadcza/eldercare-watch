/* ===========================================================
   Care-team views: clinical dashboard, patient record (discharge
   plan, appointments, check-ins, live vitals), alerts, check-in
   review, requests, SMS log, device API, watch, printable report.
   =========================================================== */
(function () {
  const U = window.UI, { $, $$, esc, fmtT, fmtDT, fmtD, ago, S, H, user, toast } = U, V = U.V;
  const FA = window.FirstAid;

  /* ---------- CLINICAL DASHBOARD ---------- */
  function ciIcon(c) { return c ? `<span class="pill st-${c.level}" title="${esc((c.reasons || []).join(", "))}">${U.lvlIcon[c.level]} ${c.date === Store.today() ? "today" : fmtD(c.date).split(",")[0] + " " + ago(c.ts)}</span>` : '<span class="pill st-amber">none</span>'; }
  function triageRows() {
    const order = { red: 0, amber: 1, green: 2 };
    return Store.activePatients().map(p => ({ p, st: U.patientStatus(p) })).sort((a, b) => order[a.st.level] - order[b.st.level]).map(({ p, st }) => {
      const r = st.latest || {}, ad = U.adherence(p.id).pct, td = (k, v) => `<td class="${U.vitalLevel(p, k, r[k]) === "bad" ? "st-red" : U.vitalLevel(p, k, r[k]) === "warn" ? "st-amber" : ""}">${v}</td>`;
      const ci = U.lastCheckin(p.id);
      return `<tr><td><span class="dot ${st.level}" aria-label="${U.lvlWord[st.level]}"></span></td><td><a href="#/patient/${p.id}"><b>${esc(p.name)}</b></a><div class="tiny mut">${p.age} · ${esc(U.condLabel(p))} · ${esc(p.mrn)}</div><div class="tiny">${U.dayBadge(p)}</div>${st.reasons[0] ? `<div class="tiny" style="color:${st.level === "red" ? "#b91c1c" : "#92400e"}">${esc(st.reasons[0])}</div>` : ""}</td>
        <td>${U.riskPill(p)}</td>${td("hr", r.hr ?? "–")}${td("spo2", r.spo2 != null ? r.spo2 + "%" : "–")}${td("temp", r.temp ?? "–")}${td("bpSys", r.bpSys != null ? r.bpSys + "/" + r.bpDia : "–")}
        <td class="${ad != null && ad < 80 ? "st-amber" : ""}">${ad != null ? ad + "%" : "–"}</td><td>${ciIcon(ci)}</td><td>${U.deviceCell(p)}</td><td><a class="btn sm" href="#/patient/${p.id}">Open</a></td></tr>`;
    }).join("");
  }
  function clinicStats() {
    const ps = Store.activePatients(), sts = ps.map(p => U.patientStatus(p).level), c = (l) => sts.filter(x => x === l).length;
    const oa = Store.getAlerts().filter(a => a.status !== "resolved" && a.level !== "info").length, rv = Store.getCheckins().filter(x => !x.reviewed && x.level !== "green").length;
    const box = (n, l) => `<div class="card stat"><div class="n">${n}</div><div class="small mut">${l}</div></div>`;
    return box(c("red"), "🔴 Emergency now") + box(c("amber"), "🟡 Needs check") + box(c("green"), "🟢 Stable") + box(oa, "🔔 Open alerts") + box(rv, "📝 Check-ins to review");
  }
  function reviewList() {
    const l = Store.getCheckins().filter(c => !c.reviewed && c.level !== "green" && U.canSee(c.patientId));
    return l.map(c => { const p = Store.getPatient(c.patientId) || {}; return `<div class="alert-item ${c.level}"><div class="row between"><b>📝 ${esc(p.name)}</b><span class="pill st-${c.level}">${U.lvlIcon[c.level]} ${c.level.toUpperCase()}</span></div><div>${esc((c.reasons || []).join(" · "))}</div><div class="tiny mut">by ${esc(c.by)} · ${fmtDT(c.ts)}</div><div class="row" style="margin-top:6px"><button class="btn sm primary" data-review="${c.id}">✔ Mark reviewed</button><a class="btn sm" href="#/patient/${c.patientId}">Open →</a></div></div>`; }).join("") || '<p class="mut">Nothing to review 🎉</p>';
  }
  function bindReview(root) { $$("[data-review]", root).forEach(b => b.onclick = () => { const c = Store.getCheckins().find(x => x.id === b.dataset.review); Store.updateCheckin(c.id, { reviewed: true, reviewedBy: user().name, reviewedAt: new Date().toISOString() }); Store.audit("Check-in reviewed", (Store.getPatient(c.patientId) || {}).name + " · " + c.level, c.patientId); toast("Check-in reviewed"); }); }
  V.clinic = {
    render() {
      return `${U.soundGate()}<div class="row between"><h1>📋 Post-discharge patients</h1><span class="mut small">${esc(H().name)} · live from watches every ${S().telemetryIntervalMs / 1000}s</span></div>
      <div class="grid stats" id="cl-stats">${clinicStats()}</div>
      <div class="grid two-col" style="margin-top:16px" id="cl-main">
        <div class="card scroll-x"><h2>Patients being monitored</h2><table class="wide"><thead><tr><th></th><th>Patient · day</th><th>Readmission risk</th><th>❤️ HR</th><th>🫁 SpO₂</th><th>🌡️ °C</th><th>🩸 BP</th><th>💊 7-day</th><th>📝 Check-in</th><th>⌚ Watch</th><th></th></tr></thead><tbody id="cl-rows">${triageRows()}</tbody></table></div>
        <div><div class="card"><h2>🔔 Alert queue</h2><div id="cl-alerts"></div></div>
        <div class="card" style="margin-top:16px"><h2>📝 Check-ins to review</h2><div id="cl-review"></div></div>
        <div class="card" style="margin-top:16px"><h2>🩺 Call-back / visit requests</h2><div id="cl-req"></div></div></div>
      </div>
      <div class="card" style="margin-top:16px"><h2>🗺️ Patient locations</h2><div id="cl-map" class="map"></div></div>`;
    },
    parts() {
      const al = Store.getAlerts().filter(a => a.status !== "resolved" && a.level !== "info").sort((a, b) => (a.level === "red" ? 0 : 1) - (b.level === "red" ? 0 : 1));
      $("#cl-alerts").innerHTML = al.map(a => U.alertItem(a, { link: true })).join("") || '<p class="mut">No open alerts 🎉</p>';
      $("#cl-review").innerHTML = reviewList(); bindReview($("#cl-review"));
      const rq = Store.getRequests().filter(q => q.status !== "done");
      $("#cl-req").innerHTML = rq.map(U.requestItem).join("") || '<p class="mut">No pending requests</p>';
      U.bindAlertBtns($("#cl-main"));
    },
    after() {
      U.bindSoundGate(); this.parts();
      const m = U.makeMap("cl-map", S().mapCenter, 7); U.hospitalMarker(m); this.layers = Store.activePatients().map(p => U.patientLayer(m, p, false));
      if (this.layers.length) m.fitBounds(L.featureGroup(this.layers.map(l => l.pin)).getBounds().pad(0.2));
    },
    update(what) { $("#cl-stats").innerHTML = clinicStats(); $("#cl-rows").innerHTML = triageRows(); if (what !== "readings") this.parts(); (this.layers || []).forEach(l => l.update()); }
  };

  /* ---------- PATIENT RECORD ---------- */
  function vitalTiles(p) {
    const r = Store.latest(p.id) || {}, dist = r.lat != null ? Math.round(Engine.distM(p.home, r)) : null;
    const t = (k, ic, label, v) => `<div class="vital ${U.vitalLevel(p, k, r[k]) === "bad" ? "bad" : U.vitalLevel(p, k, r[k]) === "warn" ? "warn" : ""}"><div class="l">${ic} ${label}</div><div class="v">${v}</div></div>`;
    return t("hr", "❤️", "Heart rate", (r.hr ?? "–") + '<span class="tiny"> bpm</span>') + t("spo2", "🫁", "SpO₂", (r.spo2 ?? "–") + '<span class="tiny">%</span>') +
      t("temp", "🌡️", "Temperature", (r.temp ?? "–") + '<span class="tiny"> °C</span>') + t("bpSys", "🩸", "Blood pressure", r.bpSys != null ? r.bpSys + "/" + r.bpDia : "–") +
      t("steps", "👣", "Steps", r.steps ?? "–") + t("battery", "🔋", "Battery", (r.battery ?? "–") + '<span class="tiny">%</span>') +
      `<div class="vital ${dist > p.safeRadius ? "warn" : ""}"><div class="l">📍 From home</div><div class="v">${dist ?? "–"}<span class="tiny"> m</span></div></div>` +
      `<div class="vital ${r.fall ? "bad" : r.worn === false ? "warn" : ""}"><div class="l">🧓 Fall / SOS / worn</div><div class="v">${r.fall ? "FALL" : r.sos ? "SOS" : r.worn === false ? "NOT WORN" : "OK"}</div></div>`;
  }
  function watchFace(p) {
    const r = Store.latest(p.id) || {}, due = U.todaysDoses(p.id).find(d => d.status === "due"), st = U.patientStatus(p);
    return `<div class="watch" style="border-color:${st.level === "red" ? "#dc2626" : st.level === "amber" ? "#d97706" : "#334155"}"><div class="tiny" style="opacity:.7">${esc(H().short)} · ${esc(p.deviceId || "no watch")} · 🔋${r.battery ?? "–"}%</div>
      <div class="time">${new Date().toTimeString().slice(0, 5)}</div><div class="hr">❤️ ${r.hr ?? "–"}  🫁 ${r.spo2 ?? "–"}%</div><div class="tiny">👣 ${r.steps ?? "–"} · Day ${U.dayInfo(p).day}</div>
      ${due ? `<div class="rem">💊 ${esc(due.med.drug)} <button class="btn sm green" style="padding:1px 6px" data-wtaken="${due.dose.id}">✓</button></div>` : ""}
      <button class="sos" data-sos="${p.id}" aria-label="SOS button">SOS</button></div>`;
  }
  function bindWatch(root) {
    $$("[data-sos]", root).forEach(b => b.onclick = () => { Sound.unlock(); Engine.setScenario(b.dataset.sos, "sos"); toast("🆘 SOS pressed on watch (simulated)"); });
    $$("[data-wtaken]", root).forEach(b => b.onclick = () => { Engine.markTaken(b.dataset.wtaken, "watch button"); toast("💊 Marked taken from watch"); });
  }
  function medsTable(p) {
    const rows = U.todaysDoses(p.id);
    return `<div class="scroll-x"><table><thead><tr><th>Time</th><th>Medicine</th><th>Status</th><th></th></tr></thead><tbody>${rows.map(d => `<tr><td>${d.time}${d.adhoc ? ' <span class="tiny mut">(demo)</span>' : ""}</td><td><b>${esc(d.med.drug)}</b> ${esc(d.med.dose)}<div class="tiny mut">${esc(d.med.notes || "")}</div></td>
      <td><span class="pill ${d.status === "taken" ? "st-green" : d.status === "missed" || d.status === "pending" ? "st-red" : d.status === "due" ? "st-info" : ""}">${d.status === "taken" ? "✅ taken " + fmtT(d.dose.at) : d.status === "missed" ? "❌ missed" : d.status === "due" ? "⏰ due now" : d.status === "pending" ? "❌ not logged" : "🕒 upcoming"}</span></td>
      <td>${d.status === "due" ? `<button class="btn sm green" data-taken="${d.dose.id}">Taken</button> <button class="btn sm" data-missnow="${d.dose.id}" title="Demo: skip the wait and mark as missed">Mark missed</button>` : ""}</td></tr>`).join("") || '<tr><td colspan="4" class="mut">No medicines</td></tr>'}</tbody></table></div>
      ${p.status === "active" && Store.getMeds(p.id).length ? `<div class="row" style="margin-top:8px"><select id="rem-med" style="max-width:260px">${Store.getMeds(p.id).map(m => `<option value="${m.id}">${esc(m.drug)} ${esc(m.dose)}</option>`).join("")}</select><button class="btn sm primary" id="rem-now">⏰ Demo: send reminder now</button></div>` : ""}`;
  }
  function apptTable(p) {
    const l = Store.getAppointments(p.id), edit = U.can("appointments") && p.status === "active";
    return `<div class="scroll-x"><table><thead><tr><th>Date</th><th>Type</th><th>Where</th><th>Status</th><th></th></tr></thead><tbody>${l.map(a => { const overdue = a.status === "scheduled" && a.date < Store.today();
      return `<tr><td><b>${fmtD(a.date)}</b><div class="tiny">${a.time}</div></td><td>${esc(Engine.APPT_TYPES[a.type] || a.type)}${a.notes ? `<div class="tiny mut">${esc(a.notes)}</div>` : ""}</td><td class="small">${esc(a.place)}</td>
      <td><span class="pill ${a.status === "attended" ? "st-green" : a.status === "missed" || overdue ? "st-red" : a.status === "cancelled" ? "st-grey" : "st-info"}">${overdue ? "overdue" : esc(a.status)}</span>${a.reminders && (a.reminders.dayBefore || a.reminders.sameDay) ? '<div class="tiny mut">🔔 reminded</div>' : ""}</td>
      <td>${edit && a.status === "scheduled" ? `<button class="btn sm" data-ap="attended" data-id="${a.id}">✅ Attended</button> <button class="btn sm" data-ap="missed" data-id="${a.id}">❌ Missed</button> <button class="btn sm" data-ap="remind" data-id="${a.id}">🔔 Remind now</button>` : ""}</td></tr>`; }).join("") || '<tr><td colspan="5" class="mut">No appointments</td></tr>'}</tbody></table></div>
      ${edit ? `<details class="addbox"><summary>➕ Add follow-up appointment</summary><div class="row">
        <div class="field"><label>Type</label><select id="ap-type">${Object.entries(Engine.APPT_TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div>
        ${U.fld("ap-date", "Date", Store.addDays(Store.today(), 7), "date")}${U.fld("ap-time", "Time", "09:00", "time")}${U.fld("ap-place", "Where", "Out-patient clinic")}${U.fld("ap-notes", "Notes", "")}</div><button class="btn primary sm" id="ap-add">Add appointment</button></details>` : ""}`;
  }
  function bindAppt(p) {
    $$("[data-ap]").forEach(b => b.onclick = () => { const a = Store.getAppointments().find(x => x.id === b.dataset.id); if (!a) return;
      if (b.dataset.ap === "remind") { Engine.apptReminder(a, "sameDay"); Store.audit("Appointment reminder sent", p.name + " · " + a.date, p.id); toast("🔔 Reminder sent to caretaker (app + SMS)"); return; }
      a.status = b.dataset.ap; a.markedBy = user().name; Store.saveAppointment(a); Store.audit("Appointment " + a.status, p.name + " · " + (Engine.APPT_TYPES[a.type] || a.type) + " " + a.date, p.id); toast("Appointment " + a.status); });
    const add = $("#ap-add"); if (add) add.onclick = () => { const date = $("#ap-date").value, time = $("#ap-time").value; if (!date || !time) return toast("Date and time needed");
      const a = { id: Store.uid("ap"), patientId: p.id, type: $("#ap-type").value, date, time, place: $("#ap-place").value.trim() || "Clinic", notes: $("#ap-notes").value.trim(), status: "scheduled", reminders: {} };
      Store.saveAppointment(a); Store.audit("Appointment added", p.name + " · " + Engine.APPT_TYPES[a.type] + " " + date + " " + time, p.id); toast("Appointment added"); };
  }
  const ANS = { pain: ["0 none", "1 a little", "2 some", "3 bad", "4 worst"], breathing: { normal: "normal", bit: "a bit hard", hard: "very hard" }, wound: { ok: "OK", red: "red/swollen", bleeding: "bleeding/pus", none: "none" }, ate: { yes: "yes", little: "a little", no: "no" }, walked: { yes: "yes", little: "a little", no: "in bed" }, mood: { good: "good", ok: "ok", low: "low", confused: "confused" } };
  function ansText(c) { const a = c.answers || {}; return `😣 ${ANS.pain[a.pain] || "–"} · 🫁 ${ANS.breathing[a.breathing] || "–"} · 🩹 ${ANS.wound[a.wound] || "–"} · 🍽 ${ANS.ate[a.ate] || "–"} · 🚶 ${ANS.walked[a.walked] || "–"} · 🙂 ${ANS.mood[a.mood] || "–"}`; }
  function checkinTable(pid, n) {
    const l = Store.getCheckins(pid).slice(0, n || 7);
    return l.map(c => `<div class="alert-item ${c.level === "green" ? "info" : c.level}"><div class="row between"><b>${U.lvlIcon[c.level]} ${fmtDT(c.ts)}</b><span class="tiny mut">by ${esc(c.by)}${c.reviewed ? " · reviewed" + (c.reviewedBy ? " by " + esc(c.reviewedBy) : "") : ""}</span></div><div class="small">${ansText(c)}</div>${(c.reasons || []).length ? `<div class="small"><b>${esc(c.reasons.join(" · "))}</b></div>` : ""}${!c.reviewed && c.level !== "green" && U.can("review") ? `<button class="btn sm primary" data-review="${c.id}">✔ Mark reviewed</button>` : ""}</div>`).join("") || '<p class="mut small">No check-ins yet</p>';
  }
  function dischargeCard(p) {
    const d = p.discharge || {}, m = p.monitoring || {}, c = p.consent || {};
    return `<div class="card" id="pt-plan"><div class="row between"><h2>🏥 Discharge record & monitoring plan</h2>${U.can("edit_plan") || U.can("thresholds") ? `<a class="btn sm no-print" href="#/manage/${p.id}">✏️ Manage</a>` : ""}</div>
      <div class="grid g2 small">
        <div><b>Diagnosis / procedure</b><div>${esc(d.diagnosis)}</div><div class="mut">Template: ${esc(U.condLabel(p))}</div>
          <b>Admitted → discharged</b><div>${fmtD(d.admissionDate)} → ${fmtD(d.dischargeDate)} · ${esc(d.ward)}</div>
          <b>Discharging doctor</b><div>${esc(d.doctor)}</div>
          <b>Summary</b><div>${esc(d.summary)}</div></div>
        <div><b>Monitoring</b><div>${fmtD(m.start)} → ${fmtD(m.end)} (${m.days} days) ${U.dayBadge(p)}</div>${p.status !== "active" ? `<div>Ended ${fmtDT(m.endedAt)} by ${esc(m.endedBy)} – <b>${esc(m.outcome)}</b></div>` : ""}
          <b>Warning signs</b><ul>${(d.warningSigns || []).map(w => `<li>${esc(w)}</li>`).join("")}</ul>
          <b>Wound</b> ${esc(d.wound)}<br><b>Activity</b> ${esc(d.activity)}<br><b>Diet</b> ${esc(d.diet)}</div></div>
      <div class="small" style="margin-top:8px"><b>First-aid cards for caretaker:</b> ${(p.firstAidCards || []).map(id => FA.CARDS[id]).filter(Boolean).map(c2 => `<a class="chip" href="#/firstaid/${c2.id}">${FA.icon(c2.symbol, 22)} ${esc(c2.title.en)}</a>`).join(" ")}</div>
      <div class="small mut" style="margin-top:6px">✍️ Consent: ${esc(c.by)} (${esc(c.relation)}) on ${fmtD(c.date)} · ${esc(c.method)} · witness ${esc(c.witness || "–")}</div></div>`;
  }
  V.patient = {
    render(id) {
      const p = Store.getPatient(id); if (!p || !U.canSee(id)) return `<div class="card">Patient not found. <a href="#/">Back</a></div>`;
      const cts = Store.caretakersOf(p.id), cl = Store.getUser(p.clinicianId), st = U.patientStatus(p), active = p.status === "active";
      const ad = U.adherence(p.id);
      return `${U.soundGate()}<div class="row between"><div style="min-width:0"><a href="#/clinic" class="small">← Back</a><h1 style="margin-bottom:2px">${U.pFace(p)} ${esc(p.name)} <span id="pt-status" class="pill st-${st.level}">${U.lvlIcon[st.level]} ${U.lvlWord[st.level]}</span></h1>
        <div class="mut small">${esc(p.mrn)} · ${p.age} yrs · ${esc(p.sex)} · ${esc(p.town)} · ${esc((p.conditions || []).join(", "))} · Watch <b>${esc(p.deviceId || "none")}</b></div>
        <div class="small">${U.dayBadge(p)} <span id="pt-risk">${U.riskPill(p, true)}</span></div>
        <div class="small">👪 ${cts.map(c => esc(c.name) + " (" + esc(c.relation || "") + ", " + esc(c.phone) + ", voice " + esc(U.LANGS()[c.lang] || c.lang) + ")").join(" · ") || "–"} · 🩺 ${cl ? esc(cl.name) : "–"}</div></div>
        <div class="row no-print">${active ? '<button class="btn amber" id="pt-request">🩺 Log call-back</button>' : ""}<a class="btn" href="#/watch/${p.id}">⌚ Watch</a><a class="btn" href="#/report/${p.id}">🖨 Report</a>${U.can("edit_plan") || U.can("thresholds") ? `<a class="btn primary" href="#/manage/${p.id}">✏️ Manage</a>` : ""}</div></div>
      ${active ? `<div class="grid two-col-watch" style="margin-top:12px" id="pt-top">
        <div class="card"><h2>Live vital signs <span class="tiny mut" id="pt-upd"></span></h2><div class="vitals" id="pt-vitals">${vitalTiles(p)}</div>
          <h3 style="margin-top:14px">🧪 Simulate (demo)</h3><div class="row">
          ${[["fall", "🧓⬇️ Fall"], ["high_hr", "❤️ High HR"], ["low_spo2", "🫁 Low oxygen"], ["sos", "🆘 SOS"], ["fever", "🌡️ Fever"], ["high_bp", "🩸 High BP"], ["wander", "🚶 Wander"], ["low_battery", "🔋 Low battery"], ["not_worn", "⌚ Not worn"], ["offline", "📵 Offline"]].map(([k, l]) => `<button class="btn sm ${["fall", "sos", "high_hr", "low_spo2"].includes(k) ? "red" : ""}" data-scen="${k}">${l}</button>`).join("")}
          <button class="btn sm" data-scen="normal">↺ Normal</button></div></div>
        <div class="card" id="pt-watch">${watchFace(p)}<p class="tiny mut" style="text-align:center">Simulated hospital watch – SOS and ✓ work</p></div>
      </div>` : `<div class="disclaimer" style="margin-top:12px">⏹ Monitoring ended ${fmtDT(p.monitoring.endedAt)} – ${esc(p.monitoring.outcome)}. Watch ${esc(p.monitoring.lastDevice || "")} returned. <a href="#/report/${p.id}">Open the end-of-monitoring report →</a></div>`}
      <div style="margin-top:16px">${dischargeCard(p)}</div>
      <div class="grid g2" style="margin-top:16px">
        <div class="card"><h2>📅 Follow-up appointments</h2><div id="pt-appts">${apptTable(p)}</div></div>
        <div class="card"><h2>📝 Caretaker check-ins</h2><div id="pt-cis">${checkinTable(p.id)}</div></div>
      </div>
      <div class="grid g3" style="margin-top:16px">
        <div class="card"><h3>❤️ Heart rate & 🫁 SpO₂</h3><div class="chartbox"><canvas id="ch-hr"></canvas></div></div>
        <div class="card"><h3>🩸 Blood pressure</h3><div class="chartbox"><canvas id="ch-bp"></canvas></div></div>
        <div class="card"><h3>🌡️ Temperature</h3><div class="chartbox"><canvas id="ch-temp"></canvas></div></div>
      </div>
      <div class="grid g2" style="margin-top:16px">
        <div class="card"><div class="row between"><h2>📍 Location</h2><span class="small mut">Safe zone ${p.safeRadius} m · alert ${p.geofenceOn !== false ? "ON" : "OFF"}</span></div><div id="pt-map" class="map"></div><p class="tiny mut" id="pt-gps"></p></div>
        <div class="card"><h2>💊 Medication today</h2><div id="pt-meds">${medsTable(p)}</div>
          <h3 style="margin-top:14px">Adherence – last 7 days: <span class="pill ${ad.pct >= 90 ? "st-green" : ad.pct >= 75 ? "st-amber" : "st-red"}">${ad.pct ?? "–"}%</span></h3><div class="chartbox" style="height:180px"><canvas id="ch-ad"></canvas></div></div>
      </div>
      <div class="grid g2" style="margin-top:16px">
        <div class="card"><h2>🗒 Clinical notes</h2>${U.can("notes") ? `<div class="field"><textarea id="note-text" rows="3" placeholder="Add a note (visible to care team)…"></textarea></div><button class="btn primary sm" id="note-add">Add note</button>` : ""}<div id="pt-notes" style="margin-top:10px"></div></div>
        <div class="card"><h2>🔔 Alerts & requests</h2><div id="pt-alerts"></div></div>
      </div>`;
    },
    parts(id) {
      const p = Store.getPatient(id);
      $("#pt-notes").innerHTML = Store.getNotes(id).map(n => `<div class="alert-item info"><div class="small">${esc(n.text)}</div><div class="tiny mut">${esc(n.author)} · ${fmtDT(n.ts)}</div></div>`).join("") || '<p class="mut small">No notes yet</p>';
      const al = Store.getAlerts().filter(a => a.patientId === id).slice(0, 12), rq = Store.getRequests().filter(q => q.patientId === id && q.status !== "done");
      $("#pt-alerts").innerHTML = rq.map(U.requestItem).join("") + (al.map(a => U.alertItem(a)).join("") || '<p class="mut small">No alerts</p>');
      U.bindAlertBtns($("#pt-alerts"));
      $("#pt-meds").innerHTML = medsTable(p);
      $("#pt-appts").innerHTML = apptTable(p); bindAppt(p);
      $("#pt-cis").innerHTML = checkinTable(id); bindReview($("#pt-cis"));
      $("#pt-risk").innerHTML = U.riskPill(p, true);
      $$("[data-taken]").forEach(b => b.onclick = () => { Engine.markTaken(b.dataset.taken, user().name); toast("💊 Marked taken"); });
      $$("[data-missnow]").forEach(b => b.onclick = () => { const d = Store.getDoseLogs().find(x => x.id === b.dataset.missnow); Engine.markMissed(d); });
      const rn = $("#rem-now"); if (rn) rn.onclick = () => { Sound.unlock(); Engine.triggerReminderNow($("#rem-med").value); toast("⏰ Reminder sent to watch & caretaker"); };
    },
    after(id) {
      const p = Store.getPatient(id); if (!p || !U.canSee(id)) return; U.bindSoundGate(); this.id = id; this.parts(id);
      if (p.status === "active") { bindWatch($("#pt-watch"));
        $$("[data-scen]").forEach(b => b.onclick = () => { Sound.unlock(); Engine.setScenario(id, b.dataset.scen === "normal" ? "none" : b.dataset.scen); toast(b.textContent + " – simulating…"); });
        $("#pt-request").onclick = () => U.callNurse(p, "Call-back logged by " + user().name); }
      $("#note-add") && ($("#note-add").onclick = () => { const t = $("#note-text").value.trim(); if (!t) return; Store.addNote({ patientId: id, author: user().name, text: t }); Store.audit("Clinical note added", p.name, id); $("#note-text").value = ""; });
      const m = U.makeMap("pt-map", [p.home.lat, p.home.lng], 15); U.hospitalMarker(m); this.layer = U.patientLayer(m, p, true);
      const rd = () => Store.getReadings(id).slice(-40), lbl = (a) => a.map(r => new Date(r.ts).toTimeString().slice(0, 8));
      const opts = (extra) => Object.assign({ responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { position: "bottom", labels: { boxWidth: 12 } } }, scales: { x: { ticks: { maxTicksLimit: 5 } } } }, extra || {});
      const a = rd();
      this.chHr = new Chart($("#ch-hr"), { type: "line", data: { labels: lbl(a), datasets: [{ label: "Heart rate (bpm)", data: a.map(r => r.hr), borderColor: "#dc2626", tension: .3, pointRadius: 0, yAxisID: "y" }, { label: "SpO₂ (%)", data: a.map(r => r.spo2), borderColor: "#2563eb", tension: .3, pointRadius: 0, yAxisID: "y1" }] },
        options: opts({ scales: { x: { ticks: { maxTicksLimit: 5 } }, y: { position: "left", suggestedMin: 50, suggestedMax: 130 }, y1: { position: "right", min: 80, max: 100, grid: { drawOnChartArea: false } } } }) });
      this.chBp = new Chart($("#ch-bp"), { type: "line", data: { labels: lbl(a), datasets: [{ label: "Systolic", data: a.map(r => r.bpSys), borderColor: "#7c3aed", tension: .3, pointRadius: 0 }, { label: "Diastolic", data: a.map(r => r.bpDia), borderColor: "#a78bfa", tension: .3, pointRadius: 0 }] }, options: opts() });
      this.chT = new Chart($("#ch-temp"), { type: "line", data: { labels: lbl(a), datasets: [{ label: "°C", data: a.map(r => r.temp), borderColor: "#ea580c", tension: .3, pointRadius: 0 }] }, options: opts({ scales: { x: { ticks: { maxTicksLimit: 5 } }, y: { suggestedMin: 35.5, suggestedMax: 38.5 } } }) });
      const ad = U.adherence(id);
      this.chAd = new Chart($("#ch-ad"), { type: "bar", data: { labels: ad.days.map(d => d.label), datasets: [{ label: "Taken", data: ad.days.map(d => d.taken), backgroundColor: "#16a34a" }, { label: "Missed", data: ad.days.map(d => d.missed), backgroundColor: "#dc2626" }] }, options: opts({ scales: { x: { stacked: true }, y: { stacked: true, ticks: { precision: 0 } } } }) });
      U.charts.push(this.chHr, this.chBp, this.chT, this.chAd);
    },
    update(what) {
      const id = this.id, p = Store.getPatient(id); if (!p || !$("#pt-alerts")) return;
      const st = U.patientStatus(p); $("#pt-status").className = "pill st-" + st.level; $("#pt-status").textContent = U.lvlIcon[st.level] + " " + U.lvlWord[st.level];
      if ($("#pt-vitals")) { $("#pt-vitals").innerHTML = vitalTiles(p); $("#pt-watch").innerHTML = watchFace(p) + '<p class="tiny mut" style="text-align:center">Simulated hospital watch – SOS and ✓ work</p>'; bindWatch($("#pt-watch")); }
      const r = Store.latest(id); if (r && $("#pt-upd")) { $("#pt-upd").textContent = "· updated " + fmtT(r.ts) + (r.source === "sim" ? " (simulated)" : " (device)"); $("#pt-gps").textContent = r.lat != null ? `GPS ${r.lat.toFixed(5)}, ${r.lng.toFixed(5)} ±${r.acc ?? "?"} m · ${Store.getLocations(id).length} points` : ""; }
      const a = Store.getReadings(id).slice(-40), lbl = a.map(r => new Date(r.ts).toTimeString().slice(0, 8));
      [[this.chHr, [a.map(r => r.hr), a.map(r => r.spo2)]], [this.chBp, [a.map(r => r.bpSys), a.map(r => r.bpDia)]], [this.chT, [a.map(r => r.temp)]]].forEach(([c, ds]) => { if (!c) return; c.data.labels = lbl; ds.forEach((d, i) => c.data.datasets[i].data = d); c.update("none"); });
      if (this.layer) this.layer.update();
      if (what !== "readings") { this.parts(id); const ad = U.adherence(id); this.chAd.data.datasets[0].data = ad.days.map(d => d.taken); this.chAd.data.datasets[1].data = ad.days.map(d => d.missed); this.chAd.update("none"); }
    }
  };

  /* ---------- WATCH SCREEN ---------- */
  V.watch = {
    render(id) { const p = Store.getPatient(id); if (!p || !U.canSee(id) || !p.deviceId) return `<div class="card">No watch paired. <a href="#/">Back</a></div>`;
      return `${U.soundGate()}<a href="#/${user().role === "caretaker" ? "care" : "patient/" + id}" class="small">← Back</a><div class="card" style="max-width:520px;margin:10px auto;text-align:center"><h2>⌚ ${esc(p.name)}'s hospital watch (simulated)</h2><div id="w-face" class="w-face">${watchFace(p)}</div>
      <p class="small mut">On a real watch: vibration + beep + voice at dose time, one press on ✓ logs the dose as taken, long-press SOS calls for help. Watch ${esc(p.deviceId)} belongs to ${esc(H().name)} – return it when monitoring ends.</p></div>`; },
    after(id) { U.bindSoundGate(); this.id = id; bindWatch($("#w-face")); },
    update() { const p = Store.getPatient(this.id); if (p && p.deviceId && $("#w-face")) { $("#w-face").innerHTML = watchFace(p); bindWatch($("#w-face")); } }
  };

  /* ---------- ALERTS / CHECK-INS / REQUESTS / SMS ---------- */
  function alertItemCare(a) {
    const p = Store.getPatient(a.patientId), ph = window.PHRASES[a.type] || {}, card = a.faCard && FA.CARDS[a.faCard];
    return `<div class="alert-item ${a.level}" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><span style="font-size:2.6rem">${card ? FA.icon(card.symbol, 56) : ph.icon || "🔔"}</span><div style="flex:1;min-width:160px"><b>${esc(p.name)}</b><div class="small">${esc(a.msg)}</div><div class="tiny mut">${fmtT(a.ts)} · ${esc(a.status)}</div></div>
      ${card ? `<a class="btn huge" style="min-height:60px" href="#/firstaid/${card.id}"><span class="e">🩹</span></a>` : ""}<button class="btn huge" style="min-height:60px" data-replay="${a.id}" aria-label="Hear again"><span class="e">🔊</span></button>${a.status === "open" ? `<button class="btn huge green" style="min-height:60px" data-al="ack" data-id="${a.id}" aria-label="OK"><span class="e">👍</span></button>` : ""}</div>`;
  }
  V.alerts = {
    render() { return `${U.soundGate()}<h1>🔔 Alerts</h1><div class="row" style="margin-bottom:10px"><select id="al-f" style="max-width:220px"><option value="active">Open & attending</option><option value="all">All (incl. resolved)</option><option value="red">Red only</option></select></div><div id="al-list"></div>`; },
    after() { U.bindSoundGate(); $("#al-f").onchange = () => this.update(); this.update(); },
    update() { const f = $("#al-f") ? $("#al-f").value : "active";
      let list = Store.getAlerts().filter(a => U.canSee(a.patientId));
      if (f === "active") list = list.filter(a => a.status === "open" || a.status === "attending"); if (f === "red") list = list.filter(a => a.level === "red");
      const u = user();
      $("#al-list").innerHTML = list.map(a => u.role === "caretaker" ? alertItemCare(a) : U.alertItem(a, { link: true })).join("") || '<p class="mut">No alerts</p>'; U.bindAlertBtns($("#al-list"));
      $$("[data-replay]").forEach(b => b.onclick = () => { const a = Store.getAlerts().find(x => x.id === b.dataset.replay); Sound.unlock(); Sound.announce(a.type, U.caretakerLang(), a.level === "info" ? "med" : a.level, 1); });
    }
  };
  V.checkins = {
    render() { return `<h1>📝 Caretaker check-ins</h1><div class="grid g2"><div class="card"><h2>To review</h2><div id="ck-review"></div></div><div class="card"><h2>Today</h2><div id="ck-today"></div></div></div>`; },
    after() { this.update(); },
    update() { $("#ck-review").innerHTML = reviewList(); bindReview($("#ck-review"));
      $("#ck-today").innerHTML = Store.activePatients().map(p => { const c = Store.getCheckins(p.id).find(x => x.date === Store.today()); return `<div class="row between" style="border-bottom:1px solid var(--line);padding:6px 0"><a href="#/patient/${p.id}"><b>${esc(p.name)}</b></a>${c ? `<span class="pill st-${c.level}">${U.lvlIcon[c.level]} done ${fmtT(c.ts)}</span>` : '<span class="pill st-amber">⏳ not done</span>'}</div>`; }).join(""); }
  };
  V.requests = {
    render() { return `<h1>🩺 Call-back & visit requests</h1><div id="rq-list"></div>`; },
    after() { this.update(); },
    update() { $("#rq-list").innerHTML = Store.getRequests().map(U.requestItem).join("") || '<p class="mut">No requests</p>'; U.bindAlertBtns($("#rq-list")); }
  };
  V.sms = {
    render() { const c = S().sms;
      return `<div class="row between"><h1>✉️ SMS outbox</h1><span class="pill ${c.mode === "live" ? "st-red" : "st-amber"}">${c.mode === "live" ? "LIVE via " + esc(c.provider) : "SIMULATED – no real SMS sent"}</span></div>
      <div class="card"><div class="row"><input id="sms-to" placeholder="Phone e.g. 0244123456" style="max-width:200px"><input id="sms-msg" placeholder="Test message" value="Test from ${esc(H().short)}" style="max-width:340px"><button class="btn primary" id="sms-send">Send test</button>${user().role === "admin" ? '<a class="btn" href="#/admin/sms">Provider settings</a>' : ""}</div></div>
      <div class="card scroll-x" style="margin-top:12px"><table><thead><tr><th>Time</th><th>To</th><th>Message</th><th>Provider</th><th>Status</th></tr></thead><tbody id="sms-rows"></tbody></table></div>`; },
    after() { $("#sms-send").onclick = async () => { const to = $("#sms-to").value.trim(); if (!to) return toast("Enter a phone number"); await SMS.send(to, $("#sms-msg").value, { toName: "manual test" }); toast("SMS " + (S().sms.mode === "live" ? "sent" : "simulated")); }; this.update(); },
    update() { $("#sms-rows").innerHTML = Store.getSms().map(s => `<tr><td class="tiny">${fmtDT(s.ts)}</td><td>${esc(s.meta && s.meta.toName || "")}<div class="tiny mut">${esc(s.toIntl)}</div></td><td class="small">${esc(s.message)}</td><td>${esc(s.provider)}</td><td><span class="pill ${s.status === "SENT" ? "st-green" : s.status === "FAILED" ? "st-red" : "st-amber"}">${esc(s.status)}</span></td></tr>`).join("") || '<tr><td colspan="5" class="mut">No messages yet – trigger an emergency on a patient page.</td></tr>'; }
  };

  /* ---------- DEVICE API docs + tester ---------- */
  const SAMPLE_PAYLOAD = { device_id: "EW-1001", ts: new Date().toISOString(), worn: true, hr: 74, spo2: 97, temp: 36.6, bp_sys: 128, bp_dia: 82, steps: 1520, battery: 84, fall: false, sos: false, lat: 6.6669, lng: -1.6160, gps_acc: 8 };
  function deviceDocs() {
    const f = S().deviceFeed || {}, fs = Store.db.get("feed_status", null);
    return `<div class="card"><h2>📡 Hospital watch → web app data format</h2>
      <p class="small">Every few seconds the watch sends one JSON reading. Only watches <b>paired by the hospital</b> to an <b>enrolled, active</b> patient are accepted.</p>
      <pre>${esc(JSON.stringify(SAMPLE_PAYLOAD, null, 2))}</pre>
      <table class="small"><tr><th>Field</th><th>Meaning</th></tr>
      <tr><td>device_id</td><td>Hospital watch ID – must be paired to an active patient (required)</td></tr><tr><td>ts</td><td>ISO time (optional)</td></tr><tr><td>worn</td><td>false when the watch is off the wrist (no skin/pulse contact)</td></tr><tr><td>hr / spo2 / temp</td><td>Heart rate (bpm), blood oxygen (%), body temperature (°C)</td></tr>
      <tr><td>bp_sys / bp_dia</td><td>Blood pressure (mmHg) if measured</td></tr><tr><td>steps / battery</td><td>Steps today, battery %</td></tr><tr><td>fall / sos</td><td>true when a fall is detected or SOS is pressed</td></tr><tr><td>lat / lng / gps_acc</td><td>GPS position and accuracy (m)</td></tr></table>
      <p class="small">No reading for ${S().offlineMinutes} min → “watch offline” alert. Full details: <code>docs/DEVICE_API.md</code>.</p>
      <div class="row"><input id="feed-url" placeholder="https://your-server/api/v1/latest" value="${esc(f.url || "")}" style="max-width:360px"><label class="row" style="margin:0"><input type="checkbox" id="feed-on" style="width:auto" ${f.enabled ? "checked" : ""}> Poll</label><button class="btn" id="feed-save">Save</button></div>
      <p class="tiny mut">${fs ? (fs.ok ? "✅ last poll OK " : "❌ last poll failed: " + esc(fs.error) + " ") + ago(new Date(fs.ts).toISOString()) : "Not polling"}</p>
      <h3 style="margin-top:12px">Test: send a reading now</h3><textarea id="ingest-box" rows="7" style="font-family:monospace;font-size:.8rem">${esc(JSON.stringify(Object.assign({}, SAMPLE_PAYLOAD, { hr: 138 }), null, 2))}</textarea>
      <div class="row" style="margin-top:6px"><button class="btn primary" id="ingest-go">Send to app</button><span class="small" id="ingest-res"></span></div>
      <p class="small" style="margin-top:12px">Simulator: <label class="row" style="display:inline-flex;margin:0"><input type="checkbox" id="sim-on" style="width:auto" ${S().simulatorOn !== false ? "checked" : ""}> simulated watches running</label></p></div>`;
  }
  function bindDeviceDocs() {
    $("#ingest-go").onclick = () => { try { const res = Engine.ingest(JSON.parse($("#ingest-box").value)); $("#ingest-res").textContent = "✅ accepted for " + res.patient; } catch (e) { $("#ingest-res").textContent = "❌ " + e.message; } };
    $("#feed-save").onclick = () => { Store.saveSettings({ deviceFeed: { url: $("#feed-url").value.trim(), enabled: $("#feed-on").checked, intervalMs: 5000 } }); Store.audit("Device feed settings saved", $("#feed-url").value.trim()); toast("Saved"); };
    $("#sim-on").onchange = (e) => { Store.saveSettings({ simulatorOn: e.target.checked }); Store.audit("Simulator " + (e.target.checked ? "on" : "off")); toast("Simulator " + (e.target.checked ? "ON" : "OFF")); };
  }
  V.device = { render() { return `<h1>📡 Device API</h1>${deviceDocs()}`; }, after() { bindDeviceDocs(); } };
  U.deviceDocs = deviceDocs; U.bindDeviceDocs = bindDeviceDocs;

  /* ---------- END-OF-MONITORING REPORT (printable) ---------- */
  function stats(arr) { const v = arr.filter(x => x != null && !isNaN(x)); if (!v.length) return "–"; const mn = Math.min(...v), mx = Math.max(...v), av = v.reduce((a, b) => a + b, 0) / v.length; return `${+mn.toFixed(1)} / ${+av.toFixed(1)} / ${+mx.toFixed(1)}`; }
  V.report = {
    render(id) {
      const p = Store.getPatient(id); if (!p) return `<div class="card">Not found</div>`;
      const h = H(), d = p.discharge, m = p.monitoring, rd = Store.getReadings(id), al = Store.getAlerts().filter(a => a.patientId === id), cis = Store.getCheckins(id), aps = Store.getAppointments(id);
      const logs = Store.getDoseLogs(id).filter(x => x.status === "taken" || x.status === "missed"), adh = logs.length ? Math.round(logs.filter(x => x.status === "taken").length / logs.length * 100) : null;
      const byType = {}; al.filter(a => a.level !== "info").forEach(a => { const k = a.type + "|" + a.level; byType[k] = (byType[k] || 0) + 1; });
      const cnt = (l) => cis.filter(c => c.level === l).length; const risk = Engine.riskFor(p);
      return `<div class="no-print row" style="margin-bottom:10px"><a class="btn" href="#/patient/${id}">← Patient</a><button class="btn primary" id="rp-print" onclick="window.print()">🖨 Print / save as PDF</button></div>
      <div class="report card">
        <div class="rp-head">${U.hospitalBadge(h, 60)}<div><div class="rp-h">${esc(h.name)}</div><div class="small">${esc(h.department)} · ${esc(h.address)} · Tel ${esc(h.phone)}</div></div></div>
        <h1>${p.status === "active" ? "Interim monitoring report" : "End-of-monitoring summary"}</h1>
        <table class="kv"><tr><th>Patient</th><td>${esc(p.name)} · ${p.age} y · ${esc(p.sex)} · ${esc(p.mrn)}</td></tr>
          <tr><th>Diagnosis / procedure</th><td>${esc(d.diagnosis)} (${esc(U.condLabel(p))})</td></tr>
          <tr><th>Admission → discharge</th><td>${fmtD(d.admissionDate)} → ${fmtD(d.dischargeDate)} · ${esc(d.ward)} · ${esc(d.doctor)}</td></tr>
          <tr><th>Monitoring period</th><td>${fmtD(m.start)} → ${fmtD(m.end)} (${m.days} days)${p.status !== "active" ? " · ended " + fmtDT(m.endedAt) + " by " + esc(m.endedBy) : " · Day " + U.dayInfo(p).day}</td></tr>
          <tr><th>Outcome</th><td><b>${esc(p.status === "active" ? "Monitoring ongoing – risk " + U.RISK_TXT[risk.level] : m.outcome)}</b></td></tr>
          <tr><th>Watch</th><td>${esc(p.deviceId || m.lastDevice || "–")} · ${rd.length} readings stored</td></tr>
          <tr><th>Consent</th><td>${esc(p.consent.by)} (${esc(p.consent.relation)}), ${fmtD(p.consent.date)}, ${esc(p.consent.method)}</td></tr></table>
        <h2>Vital signs (min / average / max)</h2>
        <table class="kv"><tr><th>Heart rate (bpm)</th><td>${stats(rd.map(r => r.hr))}</td></tr><tr><th>SpO₂ (%)</th><td>${stats(rd.map(r => r.spo2))}</td></tr><tr><th>Temperature (°C)</th><td>${stats(rd.map(r => r.temp))}</td></tr><tr><th>Systolic BP (mmHg)</th><td>${stats(rd.map(r => r.bpSys))}</td></tr></table>
        <h2>Alerts</h2>${Object.keys(byType).length ? `<table><tr><th>Type</th><th>Level</th><th>Count</th></tr>${Object.entries(byType).map(([k, n]) => { const [t, l] = k.split("|"); return `<tr><td>${esc(t)}</td><td>${esc(l)}</td><td>${n}</td></tr>`; }).join("")}</table>` : '<p class="small">No red/amber alerts recorded in this browser.</p>'}
        <h2>Caretaker check-ins</h2><p class="small">${cis.length} check-ins · 🟢 ${cnt("green")} · 🟡 ${cnt("amber")} · 🔴 ${cnt("red")}</p>
        <h2>Medication adherence</h2><p class="small">${adh != null ? adh + "% of logged doses taken (" + logs.length + " doses)" : "–"}</p>
        <h2>Follow-up appointments</h2><table><tr><th>Date</th><th>Type</th><th>Status</th></tr>${aps.map(a => `<tr><td>${fmtD(a.date)} ${a.time}</td><td>${esc(Engine.APPT_TYPES[a.type] || a.type)}</td><td>${esc(a.status)}</td></tr>`).join("")}</table>
        ${m.endSummary ? `<h2>Closing summary</h2><p>${esc(m.endSummary)}</p>` : ""}
        <h2>Clinical notes</h2>${Store.getNotes(id).map(n => `<p class="small">${fmtDT(n.ts)} – ${esc(n.author)}: ${esc(n.text)}</p>`).join("") || '<p class="small">None</p>'}
        <div class="sign"><div>Reviewed by: ____________________</div><div>Signature: ____________</div><div>Date: ____________</div></div>
        <p class="tiny mut">Generated ${fmtDT(new Date().toISOString())} · ${esc(S().appName)} demo · simulated data · not a certified medical device.</p>
      </div>`;
    }
  };
})();

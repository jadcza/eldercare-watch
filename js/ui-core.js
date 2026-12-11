/* ===========================================================
   ElderCare Watch v2 – UI core: helpers, roles & permissions,
   top bar, login, maps, alarm overlay (with first-aid cards),
   router and live updates. Views live in ui-care.js,
   ui-clinic.js and ui-admin.js; main.js starts the app.
   =========================================================== */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtT = (iso) => iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "–";
  const fmtDT = (iso) => iso ? new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "–";
  const fmtD = (ds) => ds ? new Date(ds.length === 10 ? ds + "T12:00:00" : ds).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "–";
  const ago = (iso) => { if (!iso) return "never"; const s = Math.round((Date.now() - new Date(iso)) / 1000); if (s < 60) return s + "s ago"; if (s < 3600) return Math.round(s / 60) + " min ago"; if (s < 86400) return Math.round(s / 3600) + " h ago"; return Math.round(s / 86400) + " d ago"; };
  const S = () => Store.getSettings();
  const H = () => Store.getSettings().hospital;
  const user = () => Store.currentUser();
  const LANGS = () => window.LANGUAGES;
  function toast(msg) { const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; $("#toast-root").appendChild(t); setTimeout(() => t.remove(), 3500); }
  const tel = (n) => "tel:" + String(n || "").replace(/[^\d+]/g, "");
  const ROLE_NAME = { admin: "Hospital Admin", coordinator: "Discharge Coordinator", clinician: "Clinician", caretaker: "Caretaker" };
  const ROLE_ICON = { admin: "🏥", coordinator: "📋", clinician: "🩺", caretaker: "👪" };

  /* ---------- permissions (the hospital controls everything clinical) ---------- */
  const PERMS = {
    hospital_settings: ["admin"],
    enrol: ["admin", "coordinator"], pair: ["admin", "coordinator"], end: ["admin", "coordinator"],
    edit_plan: ["admin", "coordinator"], assign_caretaker: ["admin", "coordinator"], choose_cards: ["admin", "coordinator"],
    thresholds: ["admin", "clinician"], meds: ["admin", "coordinator", "clinician"], appointments: ["admin", "coordinator", "clinician"],
    notes: ["admin", "coordinator", "clinician"], review: ["admin", "coordinator", "clinician"], export: ["admin", "coordinator"]
  };
  const can = (perm) => { const u = user(); return !!u && (PERMS[perm] || []).includes(u.role); };
  const isStaff = () => { const u = user(); return !!u && u.role !== "caretaker"; };

  /* ---------- status / triage ---------- */
  function vitalLevel(p, key, v) {
    if (v == null) return "";
    const t = Engine.thresholdsFor(p);
    switch (key) {
      case "hr": return v >= t.hr.critHigh || v <= t.hr.critLow ? "bad" : (v > t.hr.high || v < t.hr.low ? "warn" : "ok");
      case "spo2": return v <= t.spo2.critLow ? "bad" : v < t.spo2.low ? "warn" : "ok";
      case "temp": return v >= t.temp.critHigh ? "bad" : (v > t.temp.high || v < t.temp.low) ? "warn" : "ok";
      case "bpSys": return v >= t.bpSys.critHigh ? "bad" : (v > t.bpSys.high || v < t.bpSys.low) ? "warn" : "ok";
      case "battery": return v < t.battery.low ? "warn" : "ok";
    }
    return "";
  }
  function openAlerts(pid) { return Store.getAlerts().filter(a => a.patientId === pid && a.status !== "resolved"); }
  function patientStatus(p) {
    if (p.status !== "active") return { level: "grey", reasons: ["Monitoring ended"], latest: Store.latest(p.id) };
    const r = Store.latest(p.id), al = openAlerts(p.id).filter(a => a.level !== "info"), reasons = [];
    let lvl = "green";
    al.forEach(a => { reasons.push(a.msg + (a.status === "ack" ? " (being handled)" : "")); if (a.level === "red" && a.status !== "ack") lvl = "red"; else if (lvl !== "red") lvl = "amber"; });
    if (r && r.worn !== false) ["hr", "spo2", "temp", "bpSys"].forEach(k => { const l = vitalLevel(p, k, r[k]); if (l === "bad") lvl = "red"; else if (l === "warn" && lvl === "green") lvl = "amber"; });
    if (r && r.lat != null && p.home && p.geofenceOn !== false && Engine.distM(p.home, r) > p.safeRadius && lvl === "green") lvl = "amber";
    const missedToday = Store.getDoseLogs(p.id).some(d => d.date === Store.today() && d.status === "missed" && !d.silent);
    if (missedToday && lvl === "green") lvl = "amber";
    return { level: lvl, reasons, latest: r };
  }
  function adherence(pid, days) {
    days = days || 7; const out = []; const logs = Store.getDoseLogs(pid);
    for (let i = days - 1; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); const ds = ymd(d);
      const dl = logs.filter(x => x.date === ds && (x.status === "taken" || x.status === "missed"));
      const taken = dl.filter(x => x.status === "taken").length;
      out.push({ date: ds, label: d.toLocaleDateString([], { weekday: "short" }), taken, missed: dl.length - taken, pct: dl.length ? Math.round(taken / dl.length * 100) : null }); }
    const tot = out.reduce((a, b) => a + b.taken + b.missed, 0), tk = out.reduce((a, b) => a + b.taken, 0);
    return { days: out, pct: tot ? Math.round(tk / tot * 100) : null };
  }
  function todaysDoses(pid) {
    const date = Store.today(), now = new Date().toTimeString().slice(0, 5), res = [];
    Store.getMeds(pid).filter(m => m.active !== false).forEach(m => m.times.forEach(t => { const d = Store.findDose(m.id, date, t); res.push({ med: m, time: t, dose: d, status: d ? d.status : (t > now ? "upcoming" : "pending") }); }));
    Store.getDoseLogs(pid).filter(d => d.adhoc && d.date === date).forEach(d => { const m = Store.getMeds().find(x => x.id === d.medId); if (m) res.push({ med: m, time: d.time, dose: d, status: d.status, adhoc: true }); });
    return res.sort((a, b) => a.time.localeCompare(b.time));
  }
  // "Day 5 of 30"
  function dayInfo(p) {
    const m = p.monitoring || {}; const total = m.days || Store.daysBetween(m.start, m.end);
    const day = Math.min(Math.max(Store.daysBetween(m.start, Store.today()) + 1, 1), total);
    const left = Store.daysBetween(Store.today(), m.end);
    return { day, total, left, pct: Math.round(day / total * 100), overdue: p.status === "active" && left < 0 };
  }
  function dayBadge(p) {
    if (p.status !== "active") return '<span class="pill st-grey">⏹ Monitoring ended</span>';
    const d = dayInfo(p);
    return `<span class="daybadge" title="Monitoring day"><b>Day ${d.day}</b> of ${d.total}<span class="bar"><i style="width:${d.pct}%"></i></span></span>${d.overdue ? ' <span class="pill st-amber">⚠ past end date</span>' : d.left <= 3 ? ' <span class="pill st-info">ends in ' + d.left + ' d</span>' : ""}`;
  }
  const RISK_TXT = { red: "🔴 High", amber: "🟡 Medium", green: "🟢 Low", grey: "⏹ Ended" };
  function riskPill(p, withWhy) { const r = Engine.riskFor(p); return `<span class="pill st-${r.level}" title="${esc(r.why.join("; "))}">${RISK_TXT[r.level]} risk${r.level !== "grey" ? " · " + r.score : ""}</span>${withWhy && r.why.length ? '<div class="tiny mut">' + esc(r.why.join(" · ")) + "</div>" : ""}`; }
  function deviceStatus(p) {
    if (!p.deviceId) return { txt: "No watch", cls: "st-grey", icon: "⌚" };
    const r = Store.latest(p.id), mins = S().offlineMinutes || 2;
    if (!r || Date.now() - new Date(r.ts) > mins * 60000) return { txt: "Offline", cls: "st-red", icon: "📵", r };
    if (r.worn === false) return { txt: "Not worn", cls: "st-amber", icon: "⌚❌", r };
    if (r.battery != null && r.battery < Engine.thresholdsFor(p).battery.low) return { txt: "Low battery", cls: "st-amber", icon: "🪫", r };
    return { txt: "Online", cls: "st-green", icon: "✅", r };
  }
  function deviceCell(p) { const d = deviceStatus(p); return `<div><b>${esc(p.deviceId || "–")}</b> <span class="pill ${d.cls}">${d.icon} ${d.txt}</span></div><div class="tiny mut">${d.r ? "🔋" + (d.r.battery ?? "–") + "% · sync " + ago(d.r.ts) : ""}</div>`; }
  function nextAppt(pid) { return Store.getAppointments(pid).find(a => a.status === "scheduled" && a.date >= Store.today()); }
  function lastCheckin(pid) { return Store.getCheckins(pid)[0]; }
  const lvlIcon = { green: "✅", amber: "⚠️", red: "🚨", grey: "⏹" };
  const lvlWord = { green: "OK", amber: "Check", red: "Emergency", grey: "Ended" };
  const caretakerLang = () => { const u = user(); return (u && u.lang) || S().defaultVoiceLang; };
  const myPatients = (incEnded) => { const u = user(); if (!u) return []; let ps = Store.getPatients(); if (u.role === "caretaker") ps = ps.filter(p => (u.patients || []).includes(p.id)); return incEnded ? ps : ps.filter(p => p.status === "active"); };
  const canSee = (pid) => myPatients(true).some(p => p.id === pid);
  const pFace = (p) => p.sex === "F" ? (p.age >= 60 ? "👵🏾" : "👩🏾") : (p.age >= 60 ? "👴🏾" : "👨🏾");
  const condLabel = (p) => (window.CONDITIONS[p.condition] || {}).label || p.condition;
  function hospitalBadge(h, size) { h = h || H(); return `<span class="hbadge" style="background:${esc(h.color || "#0f766e")};${size ? "width:" + size + "px;height:" + size + "px;font-size:" + Math.round(size / 3) + "px" : ""}" aria-hidden="true">${esc((h.short || "H").slice(0, 5))}</span>`; }
  function callButtons(opts) {
    const e = S().emergencyNumbers || {}, h = H(), lang = caretakerLang();
    const L = FirstAid.LINES; const t = (k) => (opts && opts.local && L[k][lang]) ? L[k][lang] : L[k].en;
    return `<div class="callrow"><a class="btn huge red" href="${tel(e.ambulance || "193")}" data-call="ambulance"><span class="e">🚑</span>${esc(t("callAmb"))} ${esc(e.ambulance || "193")}</a>
      <a class="btn huge primary" href="${tel(h.emergencyLine)}" data-call="hospital"><span class="e">🏥</span>${esc(t("callHosp"))}<small>${esc(h.emergencyLine)}</small></a></div>
      ${opts && opts.small ? "" : `<div class="tiny mut" style="text-align:center">Also: general emergency ${esc(e.general || "112")} · police ${esc(e.police || "191")} · fire ${esc(e.fire || "192")}</div>`}`;
  }

  /* ---------- CSV ---------- */
  function toCSV(rows, cols) {
    const q = (v) => { v = v == null ? "" : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    return [cols.map(c => q(c[0])).join(",")].concat(rows.map(r => cols.map(c => q(c[1](r))).join(","))).join("\n");
  }
  function download(name, text, type) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + text], { type: type || "text/csv;charset=utf-8" })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { a.remove(); }, 500); }

  /* ---------- top bar ---------- */
  function renderTop() {
    const u = user(), s = S(), h = H(), r = location.hash.slice(2).split("/")[0];
    document.title = h.short + " · " + s.appName;
    $("#demo-banner").innerHTML = "DEMO · fictional hospital & patients · watch data SIMULATED · not a certified medical device · SMS " + (s.sms.mode === "live" ? "<b>LIVE (" + esc(s.sms.provider) + ")</b>" : "SIMULATED");
    const brand = `<a class="brand" href="#/">${hospitalBadge(h)}<span>${esc(h.name)}<small>⌚ ${esc(s.appName)} · post-discharge</small></span></a>`;
    if (!u) { $("#topbar").innerHTML = brand; return; }
    const openCount = Store.getAlerts().filter(a => a.status === "open" && a.level !== "info" && canSee(a.patientId)).length;
    const pend = Store.getRequests().filter(q => q.status === "pending").length;
    const toReview = Store.getCheckins().filter(c => !c.reviewed && c.level !== "green").length;
    const L = (hh, t, extra) => `<a href="#/${hh}" class="${r === hh.split("/")[0] ? "active" : ""}">${t}${extra || ""}</a>`;
    const B = (n) => n ? ` <span class="badge">${n}</span>` : "";
    let links = "";
    if (u.role === "caretaker") links = L("care", "🏠 Home") + L("firstaid", "🩹 First aid") + L("alerts", "🔔", B(openCount)) +
      `<span class="lang-switch" title="Voice language">${Object.keys(LANGS()).map(l => `<button data-lang="${l}" class="${caretakerLang() === l ? "on" : ""}" aria-label="Voice ${esc(LANGS()[l])}">${l.toUpperCase()}</button>`).join("")}</span>`;
    else if (u.role === "clinician") links = L("clinic", "📋 Dashboard") + L("alerts", "🔔 Alerts", B(openCount)) + L("checkins", "📝 Check-ins", B(toReview)) + L("requests", "🩺 Requests", B(pend)) + L("sms", "✉️ SMS") + L("firstaid", "🩹 First aid");
    else if (u.role === "coordinator") links = L("hospital", "🏥 Hospital") + L("enrol", "➕ Enrol") + L("clinic", "📋 Clinical") + L("alerts", "🔔", B(openCount)) + L("checkins", "📝 Check-ins", B(toReview)) + L("admin", "⚙️ Manage") + L("firstaid", "🩹 First aid");
    else links = L("hospital", "🏥 Hospital") + L("enrol", "➕ Enrol") + L("clinic", "📋 Clinical") + L("alerts", "🔔", B(openCount)) + L("checkins", "📝", B(toReview)) + L("admin", "⚙️ Admin") + L("sms", "✉️ SMS") + L("firstaid", "🩹");
    $("#topbar").innerHTML = `${brand}<nav class="nav">${links}<span class="who">${ROLE_ICON[u.role]} ${esc(u.name)}<small>${ROLE_NAME[u.role]}</small></span><button id="logout">Switch role</button></nav>`;
    $("#logout").onclick = () => { Sound.stop(); Store.logout(); location.hash = "#/"; };
    $$(".lang-switch button").forEach(b => b.onclick = () => { const uu = user(); uu.lang = b.dataset.lang; Store.saveUser(uu); renderTop(); Sound.voice("all_ok", uu.lang); toast("Voice: " + LANGS()[uu.lang]); if (cur && cur.update) cur.update("all"); });
  }

  /* ---------- views registry ---------- */
  const V = {};
  let maps = [], charts = [];
  function cleanup() { maps.forEach(m => { try { m.remove(); } catch (e) {} }); charts.forEach(c => { try { c.destroy(); } catch (e) {} }); maps = []; charts = []; }

  // LOGIN / ROLE SWITCHER
  V.login = {
    render() {
      const users = Store.getUsers(), s = S(), h = H();
      const card = (u, ic, sub) => `<button class="role" data-uid="${u.id}"><span class="ic">${ic}</span><span><b>${esc(u.name)}</b><span class="mut small">${esc(sub)}</span></span></button>`;
      const grp = (role, title, ic, sub) => { const us = users.filter(u => u.role === role); return us.length ? `<h3 style="margin-top:18px">${title}</h3><div class="roles">${us.map(u => card(u, typeof ic === "function" ? ic(u) : ic, sub(u))).join("")}</div>` : ""; };
      return `<div class="hero">${hospitalBadge(h, 76)}<h1>${esc(h.name)}</h1><div class="mut">${esc(h.department)} · ${esc(h.address)}</div>
        <p style="margin:10px auto;max-width:720px">⌚ <b>${esc(s.appName)}</b> – a hospital-recommended watch for patients going home after discharge. The hospital enrols each patient, pairs the watch, sets the safe limits and the care plan. Caretakers get alarms in Twi, Kusaal or English with picture first-aid steps.</p></div>
      <div class="disclaimer">⚠️ <b>Demo only.</b> Fictional hospital and patients. Watch data is simulated. Not a certified medical device. Clinical thresholds must be set by the hospital's clinicians. First-aid cards do not replace professional care. Twi/Kusaal text is a draft awaiting native-speaker review.</div>
      <div class="card"><h2>Choose a demo profile</h2><p class="mut small">Demo only – no passwords (a real deployment needs proper sign-in and a secure server).</p>
      ${grp("admin", "🏥 Hospital management", "🏥", u => "Hospital Admin · full control: hospital profile, enrolment, watches, thresholds, staff, exports, audit")}
      ${grp("coordinator", "📋 Discharge coordinator / ward nurse", "📋", u => u.title + " · enrol patients, pair watches, care plans, end monitoring")}
      ${grp("clinician", "🩺 Clinicians (care team)", u => u.name.startsWith("Dr") ? "👩🏾‍⚕️" : "🧑🏾‍⚕️", u => u.title + " · alerts, check-ins, thresholds, appointments, notes")}
      ${grp("caretaker", "👪 Caretakers (family)", "👪", u => u.relation + " · cares for " + (u.patients || []).map(id => (Store.getPatient(id) || {}).name).filter(Boolean).join(", ") + " · voice: " + (LANGS()[u.lang] || u.lang))}</div>
      <div class="card" style="margin-top:16px"><h2>How it works</h2>
      <ol class="small"><li><b>Before discharge</b> the hospital enrols the patient: discharge record, condition template, monitoring period (e.g. 30 days), consent, caretaker(s), first-aid cards – and pairs a hospital watch.</li>
      <li><b>At home</b> the watch sends heart rate, oxygen, temperature, blood pressure, steps, falls, SOS and location. The web app checks every reading against the patient's limits.</li>
      <li><b>The caretaker</b> sees one clear “what to do now”, does a daily picture check-in, gets medicine and appointment reminders – and on an alarm sees the matching first-aid card with big call buttons.</li>
      <li><b>The care team</b> sees risk (🟢🟡🔴), alerts, check-ins and appointments; the hospital ends monitoring, gets the watch back and prints a summary report.</li></ol></div>`;
    },
    after() { $$(".role").forEach(b => b.onclick = () => { Sound.unlock(); markAllSeen(); Store.login(b.dataset.uid); location.hash = "#/" + HOME[user().role]; }); }
  };

  function soundGate() { return Sound.ctxState === "running" ? "" : `<div class="sound-gate no-print" id="sound-gate"><span style="font-size:1.6rem">🔇</span><b>Tap to turn alarm sound ON</b><button class="btn primary" id="sound-on">🔊 Sound ON</button></div>`; }
  function bindSoundGate() { const b = $("#sound-on"); if (b) b.onclick = () => { Sound.unlock(); Sound.alarm("green"); setTimeout(() => { const g = $("#sound-gate"); if (g) g.remove(); }, 300); }; }

  /* ---------- maps ---------- */
  function makeMap(el, center, zoom) {
    const m = L.map(el, { scrollWheelZoom: false }).setView(center, zoom || 15);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" }).addTo(m);
    maps.push(m); return m;
  }
  const pinIcon = (lvl, label) => L.divIcon({ className: "", html: `<div style="background:${lvl === "red" ? "#dc2626" : lvl === "amber" ? "#d97706" : "#16a34a"};color:#fff;border-radius:16px;padding:3px 8px;font-weight:800;font-size:12px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,.35);border:2px solid #fff">${label}</div>`, iconSize: null, iconAnchor: [20, 12] });
  function hospitalMarker(m) { const h = H(); if (h.location) L.marker([h.location.lat, h.location.lng], { icon: L.divIcon({ className: "", html: '<div class="hosp-pin">🏥</div>', iconAnchor: [14, 14] }) }).addTo(m).bindTooltip(h.name); }
  function patientLayer(m, p, withHistory) {
    const st = patientStatus(p), r = st.latest, g = {};
    const lbl = (lv) => (lvlIcon[lv] || "") + " " + p.name.split(" ").slice(-2, -1)[0];
    g.zone = L.circle([p.home.lat, p.home.lng], { radius: p.safeRadius, color: "#0f766e", weight: 2, fillOpacity: .07, dashArray: "6 6" }).addTo(m).bindTooltip("Safe zone " + p.safeRadius + " m");
    g.home = L.marker([p.home.lat, p.home.lng], { icon: L.divIcon({ className: "", html: '<div style="font-size:22px">🏠</div>', iconAnchor: [11, 11] }) }).addTo(m);
    if (withHistory) g.trail = L.polyline(Store.getLocations(p.id).map(x => [x.lat, x.lng]), { color: "#2563eb", weight: 3, opacity: .7 }).addTo(m);
    const pos = r && r.lat != null ? [r.lat, r.lng] : [p.home.lat, p.home.lng];
    g.pin = L.marker(pos, { icon: pinIcon(st.level, lbl(st.level)) }).addTo(m).bindPopup(`<b>${esc(p.name)}</b><br>${r ? fmtT(r.ts) : ""}`);
    g.update = () => { const st2 = patientStatus(p), r2 = st2.latest; if (r2 && r2.lat != null) g.pin.setLatLng([r2.lat, r2.lng]); g.pin.setIcon(pinIcon(st2.level, lbl(st2.level))); if (g.trail) g.trail.setLatLngs(Store.getLocations(p.id).map(x => [x.lat, x.lng])); };
    return g;
  }

  /* ---------- first-aid card rendering ---------- */
  function cardTitle(c, lang) { const t = c.title[lang]; return t ? t : c.title.en; }
  function faStepsHTML(c, opts) {
    opts = opts || {}; const lang = opts.lang || "en";
    const loc = lang !== "en" && c.title[lang] ? `<div class="fa-local">${esc(c.title[lang])} <span class="draft">draft</span></div>` : "";
    return `<div class="fa-card ${c.color}${opts.compact ? " compact" : ""}" data-card="${c.id}">
      <div class="fa-head">${FirstAid.icon(c.symbol, opts.compact ? 64 : 96, c.title.en)}<div><div class="fa-title">${esc(c.title.en)}</div>${loc}<div class="small">${esc(c.signs)}</div></div></div>
      <div class="callfirst">📞 ${esc(FirstAid.LINES.callFirst.en)}${lang !== "en" && FirstAid.LINES.callFirst[lang] ? ' <i>' + esc(FirstAid.LINES.callFirst[lang]) + '</i> <span class="draft">draft</span>' : ""}</div>
      <ol class="fa-steps">${c.steps.map((s, i) => `<li><span class="num">${i + 1}</span>${FirstAid.icon(s[0], opts.compact ? 48 : 64, s[1])}<span>${esc(s[1])}</span></li>`).join("")}</ol>
      ${(c.donts || []).length ? `<div class="fa-donts">${c.donts.map(d => `<div>${FirstAid.icon(d[0], 40, d[1])}<span><b>DON'T:</b> ${esc(d[1])}</span></div>`).join("")}</div>` : ""}
      ${c.callWhen ? `<div class="fa-when">🚑 ${esc(c.callWhen)}</div>` : ""}
      ${opts.compact ? "" : `<div class="tiny mut" style="margin-top:8px">Based on: ${esc(c.source)}. ${esc(FirstAid.LINES.disclaimer.en)}</div>`}</div>`;
  }

  /* ---------- clinician alert items (shared) ---------- */
  function alertItem(a, opts) {
    const p = Store.getPatient(a.patientId) || { name: "?" }, ph = window.PHRASES[a.type] || {};
    const btns = a.status === "resolved" ? "" : `${a.status === "open" ? `<button class="btn sm" data-al="ack" data-id="${a.id}">✔ Acknowledge</button>` : ""}
      ${a.status !== "attending" && a.level !== "info" ? `<button class="btn sm primary" data-al="attend" data-id="${a.id}">🩺 Attend to</button>` : ""}
      <button class="btn sm" data-al="resolve" data-id="${a.id}">✅ Resolve</button>`;
    const fa = a.faCard && FirstAid.CARDS[a.faCard] ? ` · caretaker shown: <a href="#/firstaid/${a.faCard}">🩹 ${esc(FirstAid.CARDS[a.faCard].title.en)}</a>` : "";
    return `<div class="alert-item ${a.level}"><div class="row between"><b>${ph.icon || "🔔"} ${esc(p.name)}</b><span class="pill st-${a.level === "info" ? "info" : a.level}">${a.level.toUpperCase()} · ${esc(a.status)}</span></div>
      <div>${esc(a.msg)}</div><div class="tiny mut">${fmtDT(a.ts)} (${ago(a.ts)})${a.attendedBy ? " · attending: " + esc(a.attendedBy) : ""}${a.ackBy ? " · ack: " + esc(a.ackBy) : ""}${a.loc ? ` · <a target="_blank" rel="noopener" href="https://maps.google.com/?q=${a.loc.lat},${a.loc.lng}">map</a>` : ""}${fa}</div>
      <div class="row no-print" style="margin-top:6px">${btns}${opts && opts.link ? `<a class="btn sm" href="#/patient/${a.patientId}">Open patient →</a>` : ""}</div></div>`;
  }
  function alertAction(id, act) {
    const u = user(), a = Store.getAlerts().find(x => x.id === id); if (!a) return; Sound.stop();
    const p = Store.getPatient(a.patientId);
    if (act === "ack") Store.updateAlert(id, { status: "ack", ackBy: u.name }, u.name, "acknowledged");
    if (act === "attend") { Store.updateAlert(id, { status: "attending", attendedBy: u.name }, u.name, "attending");
      Store.addAlert({ patientId: a.patientId, type: "doctor_coming", level: "info", msg: u.name + " is responding – help is on the way", status: "open" });
      Store.caretakersOf(a.patientId).forEach(c => SMS.send(c.phone, `[${H().short}] ${u.name} is attending to ${p.name}. / ${(window.PHRASES.doctor_coming[c.lang] || "")}`, { patientId: p.id, toName: c.name }));
      Store.getRequests().filter(q => q.patientId === a.patientId && q.status === "pending").forEach(q => Store.updateRequest(q.id, { status: "accepted", assignee: u.name })); }
    if (act === "resolve") Store.updateAlert(id, { status: "resolved", resolvedBy: u.name }, u.name, "resolved");
    if (u.role !== "caretaker") Store.audit("Alert " + (act === "ack" ? "acknowledged" : act === "attend" ? "attended" : "resolved"), (p ? p.name : "") + " · " + a.msg, a.patientId);
    toast("Alert " + act);
  }
  function requestItem(q) {
    const p = Store.getPatient(q.patientId) || { name: "?" };
    return `<div class="alert-item ${q.status === "pending" ? "amber" : "info"}"><div class="row between"><b>🩺 ${esc(p.name)}</b><span class="pill ${q.status === "pending" ? "st-amber" : q.status === "accepted" ? "st-info" : "st-green"}">${esc(q.status)}</span></div>
      <div>${esc(q.reason)}</div><div class="tiny mut">from ${esc(q.from)} · ${fmtDT(q.ts)}${q.assignee ? " · " + esc(q.assignee) : ""}</div>
      <div class="row" style="margin-top:6px">${q.status === "pending" ? `<button class="btn sm primary" data-rq="accept" data-id="${q.id}">Accept – I'll call / visit</button>` : ""}${q.status !== "done" ? `<button class="btn sm" data-rq="done" data-id="${q.id}">Mark done</button>` : ""}<a class="btn sm" href="#/patient/${q.patientId}">Open →</a></div></div>`;
  }
  function requestAction(id, act) {
    const u = user(), q = Store.getRequests().find(x => x.id === id); if (!q) return; const p = Store.getPatient(q.patientId);
    if (act === "accept") { Store.updateRequest(id, { status: "accepted", assignee: u.name, acceptedAt: new Date().toISOString() });
      Store.caretakersOf(q.patientId).forEach(c => SMS.send(c.phone, `[${H().short}] ${u.name} accepted the request for ${p.name}. / ${(window.PHRASES.doctor_coming[c.lang] || "")}`, { patientId: p.id, toName: c.name }));
      Store.addAlert({ patientId: q.patientId, type: "doctor_coming", level: "info", msg: `${u.name} will call / visit`, status: "open" }); }
    if (act === "done") Store.updateRequest(id, { status: "done", doneAt: new Date().toISOString() });
    Store.audit("Request " + act, p ? p.name : "", q.patientId);
    toast("Request " + act);
  }
  function bindAlertBtns(root) { $$("[data-al]", root).forEach(b => b.onclick = () => alertAction(b.dataset.id, b.dataset.al)); $$("[data-rq]", root).forEach(b => b.onclick = () => requestAction(b.dataset.id, b.dataset.rq)); }
  function callNurse(p, reason) {
    const u = user(); Store.addRequest({ patientId: p.id, from: u.name, reason: reason || "Caretaker asked for a call back (button)", type: "callback" });
    SMS.send(S().sms.clinicianPhone, `[${H().short}] Call-back request for ${p.name} from ${u.name} (${u.phone}).`, { patientId: p.id, toName: "On-call line" });
    Sound.alarm("green"); toast("👩🏾‍⚕️ Request sent to the hospital care team");
  }

  /* ---------- ALARM POP-UP (overlay) + first-aid card ---------- */
  const SEEN_KEY = Store.db.prefix + "seen";
  const getSeen = () => new Set(JSON.parse(sessionStorage.getItem(SEEN_KEY) || "[]"));
  const setSeen = (s) => sessionStorage.setItem(SEEN_KEY, JSON.stringify([...s].slice(-800)));
  function markAllSeen() { const s = getSeen(); Store.getAlerts().forEach(a => s.add(a.id)); setSeen(s); }
  const QUIET_FOR_STAFF = ["device_offline", "not_worn", "low_battery", "geofence", "missed_dose"];
  function relevant(a, u) {
    if (!u || a.status !== "open") return false;
    if (u.role === "caretaker") return (u.patients || []).includes(a.patientId) && (a.level !== "info" || ["med_reminder", "doctor_coming", "appointment", "checkin_due"].includes(a.type));
    if (u.role === "clinician") return (a.level === "red" || a.level === "amber") && !QUIET_FOR_STAFF.includes(a.type);
    return a.level === "red";
  }
  let queue = [], showing = null;
  function checkNewAlerts() {
    const u = user(); if (!u) return; const seen = getSeen(); let added = false;
    Store.getAlerts().slice().reverse().forEach(a => { if (!seen.has(a.id)) { seen.add(a.id); if (relevant(a, u)) { queue.push(a.id); added = true; } } });
    setSeen(seen);
    const rank = (id) => { const a = Store.getAlerts().find(x => x.id === id); return !a ? 9 : a.level === "red" ? 0 : a.level === "amber" ? 1 : 2; };
    queue.sort((x, y) => rank(x) - rank(y));
    if (showing) { const c = Store.getAlerts().find(x => x.id === showing); if (!c || c.status !== "open") closeOverlay(); else if (added && rank(queue[0]) < rank(showing)) { queue.push(showing); closeOverlay(true); } }
    if (!showing && queue.length) showOverlay(queue.shift());
  }
  function showOverlay(id) {
    const a = Store.getAlerts().find(x => x.id === id); if (!a || a.status !== "open") { if (queue.length) showOverlay(queue.shift()); return; }
    const u = user(), p = Store.getPatient(a.patientId) || { name: "?" }, ph = window.PHRASES[a.type] || { icon: "🔔" };
    const care = u.role === "caretaker", lang = care ? caretakerLang() : "en";
    const cls = a.type === "doctor_coming" ? "green" : a.level === "info" ? "info" : a.level;
    const card = a.faCard && FirstAid.CARDS[a.faCard];
    showing = id;
    let btns;
    if (a.type === "med_reminder") btns = `<button class="btn huge green" data-ov="taken"><span class="e">✅</span>Taken</button><button class="btn huge" data-ov="repeat"><span class="e">🔊</span>Repeat</button><button class="btn huge" data-ov="later"><span class="e">⏰</span>Later</button>`;
    else if (a.type === "doctor_coming") btns = `<button class="btn huge green" data-ov="ok"><span class="e">👍</span>OK</button><button class="btn huge" data-ov="repeat"><span class="e">🔊</span>Repeat</button>`;
    else if (a.type === "appointment") btns = `<button class="btn huge green" data-ov="ok"><span class="e">👍</span>OK</button><button class="btn huge" data-ov="repeat"><span class="e">🔊</span>Repeat</button>`;
    else if (a.type === "checkin_due") btns = `<a class="btn huge green" href="#/checkin/${a.patientId}" data-ov="checkin"><span class="e">📝</span>Check-in now</a><button class="btn huge" data-ov="later"><span class="e">⏰</span>Later</button>`;
    else if (care) btns = `<button class="btn huge green" data-ov="going"><span class="e">🏃🏾</span>I'm going</button><button class="btn huge amber" data-ov="call"><span class="e">👩🏾‍⚕️</span>Ask nurse to call</button><button class="btn huge" data-ov="repeat"><span class="e">🔊</span>Repeat</button>`;
    else btns = `<button class="btn huge" data-ov="ack"><span class="e">✔</span>Acknowledge</button><button class="btn huge primary" data-ov="attend"><span class="e">🩺</span>Attend to</button><a class="btn huge" href="#/patient/${a.patientId}" data-ov="open"><span class="e">📋</span>Open patient</a>`;
    const urgent = care && (a.level === "red" || a.level === "amber") && a.type !== "missed_dose";
    $("#overlay-root").innerHTML = `<div class="overlay"><div class="ov ${cls}${card && care ? " with-card" : ""}" role="alertdialog" aria-live="assertive" aria-label="Alert">
      <button class="ov-x" data-ov="close" aria-label="Close">✕</button>
      <div class="icon">${ph.icon}</div><div class="t">${p.sex ? pFace(p) : ""} ${esc(p.name)}</div>
      ${care && ph[lang] ? `<div class="local">“${esc(ph[lang])}”</div>` : ""}<div class="who">${esc(a.msg)}</div><div class="tiny" style="opacity:.85">${fmtT(a.ts)}${queue.length ? " · " + queue.length + " more" : ""}</div>
      ${urgent ? callButtons({ local: true, small: true }) : ""}
      ${care && card ? `<div class="ov-card"><div class="ov-do">👇 DO THIS NOW</div>${faStepsHTML(card, { compact: true, lang })}</div>` : ""}
      ${!care && card ? `<div class="tiny" style="margin-top:6px">Caretaker is shown first-aid card: 🩹 ${esc(card.title.en)}</div>` : ""}
      <div class="btns">${btns}</div></div></div>`;
    const play = () => { Sound.stop(); setTimeout(() => {
      const kind = a.type === "med_reminder" || a.type === "appointment" || a.type === "checkin_due" ? "med" : a.type === "doctor_coming" ? "green" : a.level;
      const times = a.level === "red" ? (care ? 3 : 2) : a.level === "amber" ? (care ? 2 : 1) : (a.type === "med_reminder" ? 2 : 1);
      Sound.announce(a.type, lang, kind, times); if (navigator.vibrate && a.level === "red") navigator.vibrate([400, 200, 400, 200, 400]); }, 60); };
    play();
    $$("[data-ov]", $("#overlay-root")).forEach(b => b.onclick = () => {
      const act = b.dataset.ov; Sound.unlock();
      if (act === "repeat") return play();
      if (act === "taken") { Engine.markTaken(a.doseId, u.name); Store.updateAlert(a.id, { status: "resolved" }, u.name, "dose taken"); Sound.stop(); Sound.alarm("green"); setTimeout(() => Sound.voice("med_taken", lang), 600); }
      if (act === "later") Store.updateAlert(a.id, { status: "ack", ackBy: u.name }, u.name, "snoozed");
      if (act === "ok") Store.updateAlert(a.id, { status: "resolved" }, u.name, "seen by caretaker");
      if (act === "checkin") Store.updateAlert(a.id, { status: "ack", ackBy: u.name }, u.name, "opened check-in");
      if (act === "going") Store.updateAlert(a.id, { status: "ack", ackBy: u.name + " (going)" }, u.name, "caretaker going");
      if (act === "call") { callNurse(p, "From alert: " + a.msg); Store.updateAlert(a.id, { status: "ack", ackBy: u.name + " (asked for call)" }, u.name, "caretaker asked for call back"); }
      if (act === "ack" || act === "attend") alertAction(a.id, act);
      if (act !== "taken") Sound.stop();
      closeOverlay();
    });
    $$("[data-call]", $("#overlay-root")).forEach(b => b.addEventListener("click", () => { Sound.stop(); Store.updateAlert(a.id, { status: "ack", ackBy: u.name + " (called " + b.dataset.call + ")" }, u.name, "called " + b.dataset.call); }));
  }
  function closeOverlay(keepSound) { if (!keepSound) Sound.stop(); $("#overlay-root").innerHTML = ""; showing = null; if (queue.length) setTimeout(() => { if (!showing && queue.length) showOverlay(queue.shift()); }, 400); }

  /* ---------- ROUTER ---------- */
  const ACCESS = {
    caretaker: ["care", "checkin", "firstaid", "plan", "alerts", "watch"],
    clinician: ["clinic", "alerts", "checkins", "requests", "sms", "patient", "watch", "device", "report", "firstaid", "manage"],
    coordinator: ["hospital", "enrol", "clinic", "alerts", "checkins", "requests", "patient", "watch", "report", "firstaid", "manage", "admin"],
    admin: ["hospital", "enrol", "clinic", "alerts", "checkins", "requests", "sms", "patient", "watch", "device", "report", "firstaid", "manage", "admin"]
  };
  const HOME = { caretaker: "care", clinician: "clinic", coordinator: "hospital", admin: "hospital" };
  let cur = null, curParam = null;
  function route() {
    const [r, param, param2] = location.hash.replace(/^#\/?/, "").split("/");
    const u = user();
    let name = r || "";
    if (!u) { name = "login"; queue = []; if (showing) closeOverlay(); }
    else if (!ACCESS[u.role].includes(name) || !V[name]) { const h = "#/" + HOME[u.role]; if (location.hash !== h) { location.hash = h; return; } name = HOME[u.role]; }
    cleanup(); cur = V[name]; curParam = param;
    renderTop();
    document.body.dataset.view = name; document.body.dataset.role = u ? u.role : "";
    $("#app").innerHTML = cur.render(param, param2); window.scrollTo(0, 0);
    try { cur.after && cur.after(param, param2); } catch (e) { console.error(e); }
    if (u) checkNewAlerts();
  }
  function render() { route(); }

  /* ---------- live updates ---------- */
  let pending = new Set(), timer = null;
  function startLive() {
    Store.onChange((what) => {
      if (what === "session") return;
      pending.add(what);
      if (timer) return;
      timer = setTimeout(() => {
        const w = pending; pending = new Set(); timer = null;
        const onlyReadings = [...w].every(x => x === "readings");
        if (w.has("alerts")) checkNewAlerts();
        if (!onlyReadings) renderTop();
        if (cur && cur.update && $("#app").firstChild) { try { cur.update(onlyReadings ? "readings" : "all"); } catch (e) { console.warn(e); } }
      }, 350);
    });
    window.addEventListener("storage", (e) => {
      if (!e.key || !e.key.startsWith(Store.db.prefix) || e.key.endsWith("leader")) return;
      const k = e.key.slice(Store.db.prefix.length);
      const what = k.startsWith("readings_") || k.startsWith("locs_") ? "readings" : k.startsWith("scen_") || k === "feed_status" ? null : k;
      if (what) Store.emit(what);
    });
    document.addEventListener("click", () => { if (Sound.ctxState !== "running") Sound.unlock(); }, true);
    window.addEventListener("hashchange", route);
    window.addEventListener("keydown", (e) => { if (e.key === "Escape" && showing) closeOverlay(); });
    if (user()) markAllSeen();
    route();
  }

  const fld = (id, label, val, type, extra) => `<div class="field"><label for="${id}">${label}</label><input id="${id}" type="${type || "text"}" value="${esc(val ?? "")}" ${extra || ""}></div>`;
  const area = (id, label, val, rows) => `<div class="field"><label for="${id}">${label}</label><textarea id="${id}" rows="${rows || 3}">${esc(val ?? "")}</textarea></div>`;

  window.UI = { $, $$, esc, fmtT, fmtDT, fmtD, ago, S, H, user, LANGS, toast, tel, can, isStaff, PERMS, ROLE_NAME, ROLE_ICON,
    vitalLevel, openAlerts, patientStatus, adherence, todaysDoses, dayInfo, dayBadge, riskPill, RISK_TXT, deviceStatus, deviceCell, nextAppt, lastCheckin,
    lvlIcon, lvlWord, caretakerLang, myPatients, canSee, pFace, condLabel, hospitalBadge, callButtons, toCSV, download, renderTop, V,
    get maps() { return maps; }, get charts() { return charts; }, makeMap, hospitalMarker, patientLayer, faStepsHTML, cardTitle, alertItem, alertAction, requestItem, bindAlertBtns, callNurse,
    soundGate, bindSoundGate, markAllSeen, checkNewAlerts, closeOverlay, route, render, startLive, fld, area, get cur() { return cur; } };
})();

/* ===========================================================
   ElderCare Watch – UI (views, routing, alert overlay)
   =========================================================== */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtT = (iso) => iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "–";
  const fmtDT = (iso) => iso ? new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "–";
  const ago = (iso) => { if (!iso) return "never"; const s = Math.round((Date.now() - new Date(iso)) / 1000); if (s < 60) return s + "s ago"; if (s < 3600) return Math.round(s / 60) + " min ago"; if (s < 86400) return Math.round(s / 3600) + " h ago"; return Math.round(s / 86400) + " d ago"; };
  const S = () => Store.getSettings();
  const user = () => Store.currentUser();
  const LANGS = () => window.LANGUAGES;
  function toast(msg) { const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; $("#toast-root").appendChild(t); setTimeout(() => t.remove(), 3500); }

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
    const r = Store.latest(p.id), al = openAlerts(p.id).filter(a => a.level !== "info"), reasons = [];
    let lvl = "green";
    al.forEach(a => { reasons.push(a.msg + (a.status === "ack" ? " (being handled)" : "")); if (a.level === "red" && a.status !== "ack") lvl = "red"; else if (lvl !== "red") lvl = "amber"; });
    if (r) ["hr", "spo2", "temp", "bpSys"].forEach(k => { const l = vitalLevel(p, k, r[k]); if (l === "bad") lvl = "red"; else if (l === "warn" && lvl === "green") lvl = "amber"; });
    if (r && p.home && Engine.distM(p.home, r) > p.safeRadius && lvl === "green") lvl = "amber";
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
  const lvlIcon = { green: "✅", amber: "⚠️", red: "🚨" };
  const lvlWord = { green: "OK", amber: "Check", red: "Emergency" };
  const caretakerLang = () => { const u = user(); return (u && u.lang) || S().defaultVoiceLang; };
  const myPatients = () => { const u = user(); if (!u) return []; if (u.role === "caretaker") return Store.getPatients().filter(p => (u.patients || []).includes(p.id)); return Store.getPatients(); };
  const canSee = (pid) => myPatients().some(p => p.id === pid);

  /* ---------- top bar ---------- */
  function renderTop() {
    const u = user(), s = S(), r = location.hash.slice(2).split("/")[0];
    document.title = s.appName; $("#demo-banner").textContent = "DEMO · sample patients · smartwatch data is SIMULATED · SMS is " + (s.sms.mode === "live" ? "LIVE (" + s.sms.provider + ")" : "SIMULATED (no real messages sent)");
    if (!u) { $("#topbar").innerHTML = `<a class="brand" href="#/">⌚ ${esc(s.appName)} <small>${esc(s.tagline)}</small></a>`; return; }
    const openCount = Store.getAlerts().filter(a => (a.status === "open") && a.level !== "info" && canSee(a.patientId)).length;
    const pend = Store.getRequests().filter(q => q.status === "pending").length;
    const L = (h, t, extra) => `<a href="#/${h}" class="${r === h.split("/")[0] ? "active" : ""}">${t}${extra || ""}</a>`;
    let links = "";
    if (u.role === "caretaker") links = L("care", "🏠 Home") + L("alerts", "🔔", openCount ? ` <span class="badge">${openCount}</span>` : "") +
      `<span class="lang-switch" title="Voice language">${Object.keys(LANGS()).map(l => `<button data-lang="${l}" class="${caretakerLang() === l ? "on" : ""}" aria-label="Voice ${esc(LANGS()[l])}">${l.toUpperCase()}</button>`).join("")}</span>`;
    else if (u.role === "clinician") links = L("clinic", "📋 Dashboard") + L("alerts", "🔔 Alerts", openCount ? ` <span class="badge">${openCount}</span>` : "") + L("requests", "🩺 Requests", pend ? ` <span class="badge">${pend}</span>` : "") + L("sms", "✉️ SMS log");
    else links = L("clinic", "📋 Dashboard") + L("alerts", "🔔 Alerts", openCount ? ` <span class="badge">${openCount}</span>` : "") + L("requests", "🩺 Requests") + L("admin", "⚙️ Admin") + L("sms", "✉️ SMS log") + L("device", "📡 Device API");
    $("#topbar").innerHTML = `<a class="brand" href="#/">⌚ ${esc(s.appName)}</a><nav class="nav">${links}<span class="who">${u.role === "caretaker" ? "👤" : u.role === "clinician" ? "🩺" : "🛠"} ${esc(u.name)}</span><button id="logout">Switch role</button></nav>`;
    $("#logout").onclick = () => { Sound.stop(); Store.logout(); location.hash = "#/"; };
    $$(".lang-switch button").forEach(b => b.onclick = () => { const uu = user(); uu.lang = b.dataset.lang; Store.saveUser(uu); renderTop(); Sound.voice("all_ok", uu.lang); toast("Voice: " + LANGS()[uu.lang]); });
  }

  /* ---------- views ---------- */
  const V = {};
  let maps = [], charts = [];
  function cleanup() { maps.forEach(m => { try { m.remove(); } catch (e) {} }); charts.forEach(c => { try { c.destroy(); } catch (e) {} }); maps = []; charts = []; }

  // LOGIN / ROLE SWITCHER
  V.login = {
    render() {
      const users = Store.getUsers(), s = S();
      const card = (u, ic, sub) => `<button class="role" data-uid="${u.id}"><span class="ic">${ic}</span><span><b>${esc(u.name)}</b><span class="mut small">${esc(sub)}</span></span></button>`;
      return `<div class="hero"><div style="font-size:3.5rem">⌚❤️</div><h1>${esc(s.appName)}</h1><p class="mut">${esc(s.tagline)} – reminders, live location, vital signs, alarms in local languages and SMS to caretakers, doctors & nurses.</p></div>
      <div class="card"><h2>Choose a demo profile</h2><p class="mut small">Demo only – no passwords. All people below are fictional sample data.</p>
      <h3>👪 Caretakers (family)</h3><div class="roles">${users.filter(u => u.role === "caretaker").map(u => card(u, "👪", `${u.relation} · cares for ${(u.patients || []).map(id => (Store.getPatient(id) || {}).name).filter(Boolean).join(", ")} · voice: ${LANGS()[u.lang] || u.lang}`)).join("")}</div>
      <h3 style="margin-top:18px">🩺 Doctors & nurses</h3><div class="roles">${users.filter(u => u.role === "clinician").map(u => card(u, u.name.startsWith("Dr") ? "👩🏾‍⚕️" : "🧑🏾‍⚕️", `${u.title} · ${u.facility || ""}`)).join("")}</div>
      <h3 style="margin-top:18px">🛠 Administrator</h3><div class="roles">${users.filter(u => u.role === "admin").map(u => card(u, "🛠", "Patients, medication, SMS provider, languages, thresholds, devices")).join("")}</div></div>
      <div class="card" style="margin-top:16px"><h2>How the watch and web app work together</h2>
      <ol class="small"><li><b>Smartwatch</b> (e.g. ESP32 + heart-rate/SpO₂ sensor + GPS) sends heart rate, oxygen, temperature, blood pressure, steps, fall detection, SOS button and GPS every few seconds (<a href="#/device">device API</a>).</li>
      <li><b>Web app</b> checks every reading against safe limits, follows the location on the map and runs the medication schedule.</li>
      <li><b>Caretaker</b> gets a loud alarm + spoken message in Twi, Kusaal or English, big picture icons and an SMS.</li>
      <li><b>Doctors & nurses</b> see all patients by colour (🟢🟡🔴), acknowledge and attend to alerts, write notes and answer visit requests.</li></ol></div>`;
    },
    after() { $$(".role").forEach(b => b.onclick = () => { Sound.unlock(); markAllSeen(); Store.login(b.dataset.uid); const u = user(); location.hash = u.role === "caretaker" ? "#/care" : u.role === "clinician" ? "#/clinic" : "#/clinic"; }); }
  };

  function soundGate() { return Sound.ctxState === "running" ? "" : `<div class="sound-gate" id="sound-gate"><span style="font-size:1.6rem">🔇</span><b>Tap to turn alarm sound ON</b><button class="btn primary" id="sound-on">🔊 Sound ON</button></div>`; }
  function bindSoundGate() { const b = $("#sound-on"); if (b) b.onclick = () => { Sound.unlock(); Sound.alarm("green"); setTimeout(() => { const g = $("#sound-gate"); if (g) g.remove(); }, 300); }; }

  /* ---------- shared map helpers ---------- */
  function makeMap(el, center, zoom) {
    const m = L.map(el, { scrollWheelZoom: false }).setView(center, zoom || 15);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" }).addTo(m);
    maps.push(m); return m;
  }
  const pinIcon = (lvl, label) => L.divIcon({ className: "", html: `<div style="background:${lvl === "red" ? "#dc2626" : lvl === "amber" ? "#d97706" : "#16a34a"};color:#fff;border-radius:16px;padding:3px 8px;font-weight:800;font-size:12px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,.35);border:2px solid #fff">${label}</div>`, iconSize: null, iconAnchor: [20, 12] });
  function patientLayer(m, p, withHistory) {
    const st = patientStatus(p), r = st.latest, g = {};
    g.zone = L.circle([p.home.lat, p.home.lng], { radius: p.safeRadius, color: "#0f766e", weight: 2, fillOpacity: .07, dashArray: "6 6" }).addTo(m).bindTooltip("Safe zone " + p.safeRadius + " m");
    g.home = L.marker([p.home.lat, p.home.lng], { icon: L.divIcon({ className: "", html: '<div style="font-size:22px">🏠</div>', iconAnchor: [11, 11] }) }).addTo(m);
    if (withHistory) g.trail = L.polyline(Store.getLocations(p.id).map(x => [x.lat, x.lng]), { color: "#2563eb", weight: 3, opacity: .7 }).addTo(m);
    const pos = r && r.lat != null ? [r.lat, r.lng] : [p.home.lat, p.home.lng];
    g.pin = L.marker(pos, { icon: pinIcon(st.level, (p.sex === "F" ? "👵 " : "👴 ") + p.name.split(" ").slice(-2, -1)[0]) }).addTo(m).bindPopup(`<b>${esc(p.name)}</b><br>${r ? fmtT(r.ts) : ""}`);
    g.update = () => { const st2 = patientStatus(p), r2 = st2.latest; if (r2 && r2.lat != null) g.pin.setLatLng([r2.lat, r2.lng]); g.pin.setIcon(pinIcon(st2.level, (p.sex === "F" ? "👵 " : "👴 ") + p.name.split(" ").slice(-2, -1)[0])); if (g.trail) g.trail.setLatLngs(Store.getLocations(p.id).map(x => [x.lat, x.lng])); };
    return g;
  }

  /* ---------- CARETAKER (simple, picture-based) ---------- */
  function ctCard(p) {
    const st = patientStatus(p), r = st.latest || {}, lang = caretakerLang();
    const dist = r.lat != null ? Math.round(Engine.distM(p.home, r)) : null, out = dist != null && dist > p.safeRadius;
    const doses = todaysDoses(p.id), due = doses.find(d => d.status === "due");
    const req = Store.getRequests().find(q => q.patientId === p.id && q.status !== "done");
    const bi = (e, n, unit, lvl, title) => `<div class="bi ${lvl}" title="${title}" aria-label="${title}: ${n}${unit}"><div class="e">${e}</div><div class="n">${n == null ? "–" : n}<span class="tiny">${unit}</span></div></div>`;
    const top = st.reasons[0] || "";
    return `<div class="ct-card ${st.level}" data-pid="${p.id}">
      <div class="ct-head"><span class="ct-face">${p.sex === "F" ? "👵🏾" : "👴🏾"}</span><div style="flex:1"><div class="ct-name">${esc(p.name)}</div><div class="mut small">${esc(p.town)} · ⌚ ${ago(r.ts)}</div></div><span class="ct-status" aria-label="Status ${lvlWord[st.level]}">${lvlIcon[st.level]}</span></div>
      ${top ? `<div class="pill st-${st.level}" style="margin-top:8px;font-size:.95rem">${esc(top)}</div>` : ""}
      <div class="big-icons">
        ${bi("❤️", r.hr, "", vitalLevel(p, "hr", r.hr), "Heart rate")}
        ${bi("🫁", r.spo2, "%", vitalLevel(p, "spo2", r.spo2), "Oxygen")}
        ${bi("🌡️", r.temp, "°", vitalLevel(p, "temp", r.temp), "Temperature")}
        ${bi("🩸", r.bpSys != null ? r.bpSys + "/" + r.bpDia : null, "", vitalLevel(p, "bpSys", r.bpSys), "Blood pressure")}
        ${bi(out ? "🚶‍➡️" : "🏠", dist, "m", out ? "warn" : "ok", "Distance from home")}
        ${bi("👣", r.steps, "", "", "Steps today")}
        ${bi("🔋", r.battery, "%", vitalLevel(p, "battery", r.battery), "Watch battery")}
        ${bi(r.fall ? "🧓⬇️" : "🧍", r.fall ? "!" : "✓", "", r.fall ? "bad" : "ok", "Fall")}
      </div>
      <div class="pillrow" aria-label="Medicine today">${doses.map(d => `<span class="pillbox ${d.status === "pending" ? "missed" : d.status}" title="${esc(d.med.drug)} ${esc(d.med.dose)}">💊 ${d.time} ${d.status === "taken" ? "✅" : d.status === "missed" || d.status === "pending" ? "❌" : d.status === "due" ? "⏰" : "🕒"}</span>`).join("") || '<span class="mut">No medicine today</span>'}</div>
      ${req ? `<div class="pill ${req.status === "accepted" ? "st-green" : "st-info"}" style="font-size:1rem;margin-bottom:10px">👩🏾‍⚕️ ${req.status === "accepted" ? "Coming: " + esc(req.assignee || "") : "Request sent – waiting"}</div>` : ""}
      <div class="ct-actions">
        <button class="btn huge" data-act="hear" data-pid="${p.id}"><span class="e">🔊</span>Hear</button>
        ${due ? `<button class="btn huge green" data-act="taken" data-dose="${due.dose.id}"><span class="e">💊✅</span>Taken</button>` : ""}
        <button class="btn huge" data-act="map" data-pid="${p.id}"><span class="e">📍</span>Where?</button>
        <button class="btn huge amber" data-act="call" data-pid="${p.id}"><span class="e">👩🏾‍⚕️</span>Call nurse</button>
        <a class="btn huge" href="#/watch/${p.id}"><span class="e">⌚</span>Watch</a>
      </div></div>`;
  }
  function hearStatus(p) {
    const st = patientStatus(p), lang = caretakerLang();
    const al = openAlerts(p.id).sort((a, b) => (a.level === "red" ? -1 : 1))[0];
    const due = todaysDoses(p.id).find(d => d.status === "due");
    if (al && window.PHRASES[al.type]) Sound.announce(al.type, lang, al.level === "info" ? "med" : al.level, 1);
    else if (due) Sound.announce("med_reminder", lang, "med", 1);
    else if (st.level !== "green") Sound.announce("emergency", lang, st.level, 1);
    else { Sound.alarm("green"); setTimeout(() => Sound.voice("all_ok", lang), 700); }
  }
  function callNurse(p, reason) {
    const u = user(); Store.addRequest({ patientId: p.id, from: u.name, reason: reason || "Caretaker asked for help (button)", type: "visit" });
    SMS.send(S().sms.clinicianPhone, `[${S().appName}] Visit request for ${p.name} from ${u.name} (${u.phone}).`, { patientId: p.id, toName: "On-call line" });
    Sound.alarm("green"); toast("👩🏾‍⚕️ Request sent to nurse/doctor");
  }
  function bindCareActions(root) {
    $$("[data-act]", root).forEach(b => b.onclick = (e) => {
      e.preventDefault(); Sound.unlock(); const p = Store.getPatient(b.dataset.pid);
      if (b.dataset.act === "hear") hearStatus(p);
      if (b.dataset.act === "taken") { Engine.markTaken(b.dataset.dose, user().name); Sound.alarm("green"); setTimeout(() => Sound.voice("med_taken", caretakerLang()), 600); }
      if (b.dataset.act === "map") { const el = $("#care-map"); el.scrollIntoView({ behavior: "smooth" }); const r = Store.latest(p.id); if (maps[0] && r) maps[0].setView([r.lat, r.lng], 16); }
      if (b.dataset.act === "call") callNurse(p);
    });
  }
  V.care = {
    render() {
      const ps = myPatients();
      return `${soundGate()}<div class="row between"><h1>👪 My people</h1><span class="mut small">🔊 Voice: ${esc(LANGS()[caretakerLang()])}</span></div>
        <div class="grid g2" id="ct-cards">${ps.map(ctCard).join("")}</div>
        <div class="card" style="margin-top:16px"><h2>📍 Where are they?</h2><div id="care-map" class="map tall"></div>
        <p class="tiny mut">🏠 home · dashed circle = safe zone · coloured label = person (🟢 OK 🟡 check 🔴 emergency)</p></div>
        <div class="card" style="margin-top:16px"><h2>🎨 Colours & sounds</h2><div class="grid g3 small">
          <div class="row"><span style="font-size:2rem">✅</span><div><b>Green</b> – all OK<br><button class="btn sm" data-demo="green">▶ sound</button></div></div>
          <div class="row"><span style="font-size:2rem">⚠️</span><div><b>Amber</b> – go and check (beep-boop)<br><button class="btn sm" data-demo="amber">▶ sound</button></div></div>
          <div class="row"><span style="font-size:2rem">🚨</span><div><b>Red</b> – emergency (siren)<br><button class="btn sm" data-demo="red">▶ sound</button></div></div>
          <div class="row"><span style="font-size:2rem">💊</span><div><b>Blue</b> – medicine time (chime)<br><button class="btn sm" data-demo="med">▶ sound</button></div></div></div></div>`;
    },
    after() {
      bindSoundGate(); bindCareActions($("#ct-cards"));
      $$("[data-demo]").forEach(b => b.onclick = () => { Sound.unlock(); const k = b.dataset.demo; const key = { green: "all_ok", amber: "missed_dose", red: "emergency", med: "med_reminder" }[k]; Sound.announce(key, caretakerLang(), k, 1); });
      const ps = myPatients(); if (!ps.length) return;
      const m = makeMap("care-map", [ps[0].home.lat, ps[0].home.lng], 13);
      this.layers = ps.map(p => patientLayer(m, p, true));
      m.fitBounds(L.featureGroup(this.layers.map(l => l.zone)).getBounds().pad(0.3));
    },
    update() { const c = $("#ct-cards"); if (!c) return; c.innerHTML = myPatients().map(ctCard).join(""); bindCareActions(c); (this.layers || []).forEach(l => l.update()); }
  };

  /* ---------- CLINICIAN DASHBOARD ---------- */
  function alertItem(a, opts) {
    const p = Store.getPatient(a.patientId) || { name: "?" }, ph = window.PHRASES[a.type] || {};
    const btns = a.status === "resolved" ? "" : `${a.status === "open" ? `<button class="btn sm" data-al="ack" data-id="${a.id}">✔ Acknowledge</button>` : ""}
      ${a.status !== "attending" ? `<button class="btn sm primary" data-al="attend" data-id="${a.id}">🩺 Attend to</button>` : ""}
      <button class="btn sm" data-al="resolve" data-id="${a.id}">✅ Resolve</button>`;
    return `<div class="alert-item ${a.level}"><div class="row between"><b>${ph.icon || "🔔"} ${esc(p.name)}</b><span class="pill st-${a.level === "info" ? "info" : a.level}">${a.level.toUpperCase()} · ${esc(a.status)}</span></div>
      <div>${esc(a.msg)}</div><div class="tiny mut">${fmtDT(a.ts)} (${ago(a.ts)})${a.attendedBy ? " · attending: " + esc(a.attendedBy) : ""}${a.ackBy ? " · ack: " + esc(a.ackBy) : ""}${a.loc ? ` · <a target="_blank" rel="noopener" href="https://maps.google.com/?q=${a.loc.lat},${a.loc.lng}">map</a>` : ""}</div>
      <div class="row" style="margin-top:6px">${btns}${opts && opts.link ? `<a class="btn sm" href="#/patient/${a.patientId}">Open patient →</a>` : ""}</div></div>`;
  }
  function alertAction(id, act) {
    const u = user(), a = Store.getAlerts().find(x => x.id === id); if (!a) return; Sound.stop();
    if (act === "ack") Store.updateAlert(id, { status: "ack", ackBy: u.name }, u.name, "acknowledged");
    if (act === "attend") { Store.updateAlert(id, { status: "attending", attendedBy: u.name }, u.name, "attending");
      const p = Store.getPatient(a.patientId);
      Store.addAlert({ patientId: a.patientId, type: "doctor_coming", level: "info", msg: u.name + " is coming – help is on the way", status: "open" });
      Store.getUsers().filter(c => c.role === "caretaker" && (c.patients || []).includes(a.patientId)).forEach(c => SMS.send(c.phone, `[${S().appName}] ${u.name} is attending to ${p.name}. / ${(window.PHRASES.doctor_coming[c.lang] || "")}`, { patientId: p.id, toName: c.name }));
      Store.getRequests().filter(q => q.patientId === a.patientId && q.status === "pending").forEach(q => Store.updateRequest(q.id, { status: "accepted", assignee: u.name })); }
    if (act === "resolve") Store.updateAlert(id, { status: "resolved", resolvedBy: u.name }, u.name, "resolved");
    toast("Alert " + act);
  }
  function bindAlertBtns(root) { $$("[data-al]", root).forEach(b => b.onclick = () => alertAction(b.dataset.id, b.dataset.al)); $$("[data-rq]", root).forEach(b => b.onclick = () => requestAction(b.dataset.id, b.dataset.rq)); }
  function requestItem(q) {
    const p = Store.getPatient(q.patientId) || { name: "?" };
    return `<div class="alert-item ${q.status === "pending" ? "amber" : "info"}"><div class="row between"><b>🩺 ${esc(p.name)}</b><span class="pill ${q.status === "pending" ? "st-amber" : q.status === "accepted" ? "st-info" : "st-green"}">${esc(q.status)}</span></div>
      <div>${esc(q.reason)}</div><div class="tiny mut">from ${esc(q.from)} · ${fmtDT(q.ts)}${q.assignee ? " · " + esc(q.assignee) : ""}</div>
      <div class="row" style="margin-top:6px">${q.status === "pending" ? `<button class="btn sm primary" data-rq="accept" data-id="${q.id}">Accept – I'll attend</button>` : ""}${q.status !== "done" ? `<button class="btn sm" data-rq="done" data-id="${q.id}">Mark done</button>` : ""}<a class="btn sm" href="#/patient/${q.patientId}">Open →</a></div></div>`;
  }
  function requestAction(id, act) {
    const u = user(), q = Store.getRequests().find(x => x.id === id); if (!q) return; const p = Store.getPatient(q.patientId);
    if (act === "accept") { Store.updateRequest(id, { status: "accepted", assignee: u.name, acceptedAt: new Date().toISOString() });
      Store.getUsers().filter(c => c.role === "caretaker" && (c.patients || []).includes(q.patientId)).forEach(c => SMS.send(c.phone, `[${S().appName}] ${u.name} accepted the visit request for ${p.name}. / ${(window.PHRASES.doctor_coming[c.lang] || "")}`, { patientId: p.id, toName: c.name }));
      Store.addAlert({ patientId: q.patientId, type: "doctor_coming", level: "info", msg: `${u.name} is coming / will call` , status: "open" }); }
    if (act === "done") Store.updateRequest(id, { status: "done", doneAt: new Date().toISOString() });
    toast("Request " + act);
  }
  function triageRows() {
    const order = { red: 0, amber: 1, green: 2 };
    return Store.getPatients().map(p => ({ p, st: patientStatus(p) })).sort((a, b) => order[a.st.level] - order[b.st.level]).map(({ p, st }) => {
      const r = st.latest || {}, ad = adherence(p.id).pct, td = (k, v) => `<td class="${vitalLevel(p, k, r[k]) === "bad" ? "st-red" : vitalLevel(p, k, r[k]) === "warn" ? "st-amber" : ""}">${v}</td>`;
      return `<tr><td><span class="dot ${st.level}"></span></td><td><a href="#/patient/${p.id}"><b>${esc(p.name)}</b></a><div class="tiny mut">${p.age} · ${esc(p.town)} · ${esc(p.conditions.join(", "))}</div>${st.reasons[0] ? `<div class="tiny" style="color:${st.level === "red" ? "#b91c1c" : "#92400e"}">${esc(st.reasons[0])}</div>` : ""}</td>
        ${td("hr", r.hr ?? "–")}${td("spo2", r.spo2 != null ? r.spo2 + "%" : "–")}${td("temp", r.temp ?? "–")}${td("bpSys", r.bpSys != null ? r.bpSys + "/" + r.bpDia : "–")}
        <td class="${ad != null && ad < 80 ? "st-amber" : ""}">${ad != null ? ad + "%" : "–"}</td>${td("battery", r.battery != null ? r.battery + "%" : "–")}<td class="tiny">${ago(r.ts)}</td><td><a class="btn sm" href="#/patient/${p.id}">Open</a></td></tr>`;
    }).join("");
  }
  function clinicStats() {
    const sts = Store.getPatients().map(p => patientStatus(p).level), c = (l) => sts.filter(x => x === l).length;
    const oa = Store.getAlerts().filter(a => a.status !== "resolved" && a.level !== "info").length, pr = Store.getRequests().filter(q => q.status === "pending").length;
    const box = (n, l, cls) => `<div class="card" style="text-align:center"><div style="font-size:2rem;font-weight:800" class="${cls}">${n}</div><div class="small mut">${l}</div></div>`;
    return box(c("red"), "🔴 Emergency", "") + box(c("amber"), "🟡 Needs check", "") + box(c("green"), "🟢 Stable", "") + box(oa, "🔔 Open alerts", "") + box(pr, "🩺 Visit requests", "");
  }
  V.clinic = {
    render() {
      return `${soundGate()}<div class="row between"><h1>📋 Patient triage</h1><span class="mut small">Live from smartwatches · updates every ${S().telemetryIntervalMs / 1000}s</span></div>
      <div class="grid g4" id="cl-stats" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">${clinicStats()}</div>
      <div class="grid" style="grid-template-columns:minmax(0,2fr) minmax(0,1fr);margin-top:16px" id="cl-main">
        <div class="card" style="overflow:auto"><h2>All patients</h2><table><thead><tr><th></th><th>Patient</th><th>❤️ HR</th><th>🫁 SpO₂</th><th>🌡️ °C</th><th>🩸 BP</th><th>💊 7-day</th><th>🔋</th><th>Updated</th><th></th></tr></thead><tbody id="cl-rows">${triageRows()}</tbody></table></div>
        <div><div class="card"><h2>🔔 Alert queue</h2><div id="cl-alerts"></div></div>
        <div class="card" style="margin-top:16px"><h2>🩺 Visit / consult requests</h2><div id="cl-req"></div></div></div>
      </div>
      <div class="card" style="margin-top:16px"><h2>🗺️ Patient locations</h2><div id="cl-map" class="map"></div></div>`;
    },
    parts() {
      const al = Store.getAlerts().filter(a => a.status !== "resolved" && a.level !== "info").sort((a, b) => (a.level === "red" ? 0 : 1) - (b.level === "red" ? 0 : 1));
      $("#cl-alerts").innerHTML = al.map(a => alertItem(a, { link: true })).join("") || '<p class="mut">No open alerts 🎉</p>';
      const rq = Store.getRequests().filter(q => q.status !== "done");
      $("#cl-req").innerHTML = rq.map(requestItem).join("") || '<p class="mut">No pending requests</p>';
      bindAlertBtns($("#cl-main"));
    },
    after() {
      bindSoundGate(); this.parts();
      if (window.innerWidth < 900) $("#cl-main").style.gridTemplateColumns = "1fr";
      const m = makeMap("cl-map", S().mapCenter, 7); this.layers = Store.getPatients().map(p => patientLayer(m, p, false));
      m.fitBounds(L.featureGroup(this.layers.map(l => l.pin)).getBounds().pad(0.2));
    },
    update(what) { $("#cl-stats").innerHTML = clinicStats(); $("#cl-rows").innerHTML = triageRows(); if (what !== "readings") this.parts(); (this.layers || []).forEach(l => l.update()); }
  };

  /* ---------- PATIENT DETAIL ---------- */
  function vitalTiles(p) {
    const r = Store.latest(p.id) || {}, dist = r.lat != null ? Math.round(Engine.distM(p.home, r)) : null;
    const t = (k, ic, label, v) => `<div class="vital ${vitalLevel(p, k, r[k]) === "bad" ? "bad" : vitalLevel(p, k, r[k]) === "warn" ? "warn" : ""}"><div class="l">${ic} ${label}</div><div class="v">${v}</div></div>`;
    return t("hr", "❤️", "Heart rate", (r.hr ?? "–") + '<span class="tiny"> bpm</span>') + t("spo2", "🫁", "SpO₂", (r.spo2 ?? "–") + '<span class="tiny">%</span>') +
      t("temp", "🌡️", "Temperature", (r.temp ?? "–") + '<span class="tiny"> °C</span>') + t("bpSys", "🩸", "Blood pressure", r.bpSys != null ? r.bpSys + "/" + r.bpDia : "–") +
      t("steps", "👣", "Steps", r.steps ?? "–") + t("battery", "🔋", "Battery", (r.battery ?? "–") + '<span class="tiny">%</span>') +
      `<div class="vital ${dist > p.safeRadius ? "warn" : ""}"><div class="l">📍 From home</div><div class="v">${dist ?? "–"}<span class="tiny"> m</span></div></div>` +
      `<div class="vital ${r.fall ? "bad" : ""}"><div class="l">🧓 Fall / SOS</div><div class="v">${r.fall ? "FALL" : r.sos ? "SOS" : "None"}</div></div>`;
  }
  function watchFace(p) {
    const r = Store.latest(p.id) || {}, due = todaysDoses(p.id).find(d => d.status === "due"), st = patientStatus(p);
    return `<div class="watch" style="border-color:${st.level === "red" ? "#dc2626" : st.level === "amber" ? "#d97706" : "#334155"}"><div class="tiny" style="opacity:.7">${esc(p.deviceId)} · 🔋${r.battery ?? "–"}%</div>
      <div class="time">${new Date().toTimeString().slice(0, 5)}</div><div class="hr">❤️ ${r.hr ?? "–"}  🫁 ${r.spo2 ?? "–"}%</div><div class="tiny">👣 ${r.steps ?? "–"}</div>
      ${due ? `<div class="rem">💊 ${esc(due.med.drug)} <button class="btn sm green" style="padding:1px 6px" data-wtaken="${due.dose.id}">✓</button></div>` : ""}
      <button class="sos" data-sos="${p.id}" aria-label="SOS button">SOS</button></div>`;
  }
  function bindWatch(root) {
    $$("[data-sos]", root).forEach(b => b.onclick = () => { Sound.unlock(); Engine.setScenario(b.dataset.sos, "sos"); toast("🆘 SOS pressed on watch (simulated)"); });
    $$("[data-wtaken]", root).forEach(b => b.onclick = () => { Engine.markTaken(b.dataset.wtaken, "watch button"); toast("💊 Marked taken from watch"); });
  }
  function medsTable(p) {
    const rows = todaysDoses(p.id), canEdit = user().role !== "caretaker" || true;
    return `<table><thead><tr><th>Time</th><th>Medicine</th><th>Status</th><th></th></tr></thead><tbody>${rows.map(d => `<tr><td>${d.time}${d.adhoc ? ' <span class="tiny mut">(demo)</span>' : ""}</td><td><b>${esc(d.med.drug)}</b> ${esc(d.med.dose)}<div class="tiny mut">${esc(d.med.notes || "")}</div></td>
      <td><span class="pill ${d.status === "taken" ? "st-green" : d.status === "missed" || d.status === "pending" ? "st-red" : d.status === "due" ? "st-info" : ""}">${d.status === "taken" ? "✅ taken " + fmtT(d.dose.at) : d.status === "missed" ? "❌ missed" : d.status === "due" ? "⏰ due now" : d.status === "pending" ? "❌ not logged" : "🕒 upcoming"}</span></td>
      <td>${d.status === "due" ? `<button class="btn sm green" data-taken="${d.dose.id}">Taken</button> <button class="btn sm" data-missnow="${d.dose.id}" title="Demo: skip the wait and mark as missed">Mark missed</button>` : ""}</td></tr>`).join("")}</tbody></table>
      <div class="row" style="margin-top:8px"><select id="rem-med" style="max-width:260px">${Store.getMeds(p.id).map(m => `<option value="${m.id}">${esc(m.drug)} ${esc(m.dose)}</option>`).join("")}</select><button class="btn sm primary" id="rem-now">⏰ Demo: send reminder now</button></div>`;
  }
  V.patient = {
    render(id) {
      const p = Store.getPatient(id); if (!p || !canSee(id)) return `<div class="card">Patient not found. <a href="#/">Back</a></div>`;
      const ct = Store.getUser(p.caretakerId), cl = Store.getUser(p.clinicianId), u = user(), st = patientStatus(p);
      const ad = adherence(p.id);
      const others = Store.getUsers().filter(x => x.role === "caretaker" && (x.patients || []).includes(p.id) && x.id !== p.caretakerId);
      return `${soundGate()}<div class="row between"><div><a href="#/${u.role === "caretaker" ? "care" : "clinic"}" class="small">← Back</a><h1 style="margin-bottom:2px">${p.sex === "F" ? "👵🏾" : "👴🏾"} ${esc(p.name)} <span id="pt-status" class="pill st-${st.level}">${lvlIcon[st.level]} ${lvlWord[st.level]}</span></h1>
        <div class="mut small">${p.age} yrs · ${esc(p.town)} · ${esc(p.conditions.join(", "))} · Watch <b>${esc(p.deviceId)}</b></div>
        <div class="small">👪 Caretaker: ${ct ? esc(ct.name) + " (" + esc(ct.phone) + ", voice " + esc(LANGS()[ct.lang] || ct.lang) + ")" : "–"}${others.map(o => " · " + esc(o.name) + " (voice " + esc(LANGS()[o.lang] || o.lang) + ")").join("")} · 🩺 ${cl ? esc(cl.name) : "–"}</div></div>
        <div class="row"><button class="btn amber" id="pt-request">🩺 Request visit</button><a class="btn" href="#/watch/${p.id}">⌚ Watch screen</a></div></div>
      <div class="grid" style="grid-template-columns:minmax(0,1fr) 260px;margin-top:12px" id="pt-top">
        <div class="card"><h2>Live vital signs <span class="tiny mut" id="pt-upd"></span></h2><div class="vitals" id="pt-vitals">${vitalTiles(p)}</div>
          <h3 style="margin-top:14px">🧪 Simulate an emergency (demo)</h3><div class="row">
          ${[["fall", "🧓⬇️ Fall"], ["high_hr", "❤️ High heart rate"], ["low_spo2", "🫁 Low oxygen"], ["sos", "🆘 SOS button"], ["fever", "🌡️ Fever"], ["high_bp", "🩸 High BP"], ["wander", "🚶 Wander off"], ["low_battery", "🔋 Low battery"]].map(([k, l]) => `<button class="btn sm ${["fall", "sos", "high_hr", "low_spo2"].includes(k) ? "red" : ""}" data-scen="${k}">${l}</button>`).join("")}
          <button class="btn sm" data-scen="normal">↺ Back to normal</button></div></div>
        <div class="card" id="pt-watch">${watchFace(p)}<p class="tiny mut" style="text-align:center">Simulated smartwatch – SOS and ✓ (taken) work</p></div>
      </div>
      <div class="grid g3" style="margin-top:16px">
        <div class="card"><h3>❤️ Heart rate & 🫁 SpO₂</h3><div class="chartbox"><canvas id="ch-hr"></canvas></div></div>
        <div class="card"><h3>🩸 Blood pressure</h3><div class="chartbox"><canvas id="ch-bp"></canvas></div></div>
        <div class="card"><h3>🌡️ Temperature</h3><div class="chartbox"><canvas id="ch-temp"></canvas></div></div>
      </div>
      <div class="grid g2" style="margin-top:16px">
        <div class="card"><div class="row between"><h2>📍 Location & history</h2><label class="row small" style="margin:0"><input type="checkbox" id="gf" style="width:auto" ${p.geofenceOn !== false ? "checked" : ""}> Safe-zone alert (${p.safeRadius} m)</label></div><div id="pt-map" class="map"></div>
          <p class="tiny mut" id="pt-gps"></p></div>
        <div class="card"><h2>💊 Medication today</h2><div id="pt-meds">${medsTable(p)}</div>
          <h3 style="margin-top:14px">Adherence – last 7 days: <span class="pill ${ad.pct >= 90 ? "st-green" : ad.pct >= 75 ? "st-amber" : "st-red"}">${ad.pct ?? "–"}%</span></h3><div class="chartbox" style="height:180px"><canvas id="ch-ad"></canvas></div></div>
      </div>
      <div class="grid g2" style="margin-top:16px">
        <div class="card"><h2>📝 Clinical notes</h2>${u.role !== "caretaker" ? `<div class="field"><textarea id="note-text" rows="3" placeholder="Add a note (visible to care team)…"></textarea></div><button class="btn primary sm" id="note-add">Add note</button>` : ""}<div id="pt-notes" style="margin-top:10px"></div></div>
        <div class="card"><h2>🔔 Alerts & requests</h2><div id="pt-alerts"></div></div>
      </div>`;
    },
    parts(id) {
      const p = Store.getPatient(id);
      $("#pt-notes").innerHTML = Store.getNotes(id).map(n => `<div class="alert-item info"><div class="small">${esc(n.text)}</div><div class="tiny mut">${esc(n.author)} · ${fmtDT(n.ts)}</div></div>`).join("") || '<p class="mut small">No notes yet</p>';
      const al = Store.getAlerts().filter(a => a.patientId === id).slice(0, 12), rq = Store.getRequests().filter(q => q.patientId === id && q.status !== "done");
      $("#pt-alerts").innerHTML = rq.map(requestItem).join("") + (al.map(a => alertItem(a)).join("") || '<p class="mut small">No alerts</p>');
      bindAlertBtns($("#pt-alerts"));
      $("#pt-meds").innerHTML = medsTable(p);
      $$("[data-taken]").forEach(b => b.onclick = () => { Engine.markTaken(b.dataset.taken, user().name); toast("💊 Marked taken"); });
      $$("[data-missnow]").forEach(b => b.onclick = () => { const d = Store.getDoseLogs().find(x => x.id === b.dataset.missnow); Engine.markMissed(d); });
      $("#rem-now").onclick = () => { Sound.unlock(); Engine.triggerReminderNow($("#rem-med").value); toast("⏰ Reminder sent to watch & caretaker"); };
    },
    after(id) {
      const p = Store.getPatient(id); if (!p || !canSee(id)) return; bindSoundGate(); this.id = id; this.parts(id); bindWatch($("#pt-watch"));
      if (window.innerWidth < 760) $("#pt-top").style.gridTemplateColumns = "1fr";
      $$("[data-scen]").forEach(b => b.onclick = () => { Sound.unlock(); Engine.setScenario(id, b.dataset.scen === "normal" ? "none" : b.dataset.scen);  toast(b.textContent + " – simulating…"); });
      $("#pt-request").onclick = () => callNurse(p, user().role === "caretaker" ? "Caretaker requested a visit" : "Visit requested by " + user().name);
      $("#gf").onchange = (e) => { p.geofenceOn = e.target.checked; Store.savePatient(p); toast("Safe-zone alert " + (p.geofenceOn ? "ON" : "OFF")); };
      $("#note-add") && ($("#note-add").onclick = () => { const t = $("#note-text").value.trim(); if (!t) return; Store.addNote({ patientId: id, author: user().name, text: t }); $("#note-text").value = ""; });
      const m = makeMap("pt-map", [p.home.lat, p.home.lng], 16); this.layer = patientLayer(m, p, true);
      // charts
      const rd = () => Store.getReadings(id).slice(-40), lbl = (a) => a.map(r => new Date(r.ts).toTimeString().slice(0, 8));
      const opts = (extra) => Object.assign({ responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { position: "bottom", labels: { boxWidth: 12 } } }, scales: { x: { ticks: { maxTicksLimit: 5 } } } }, extra || {});
      const a = rd();
      this.chHr = new Chart($("#ch-hr"), { type: "line", data: { labels: lbl(a), datasets: [{ label: "Heart rate (bpm)", data: a.map(r => r.hr), borderColor: "#dc2626", tension: .3, pointRadius: 0, yAxisID: "y" }, { label: "SpO₂ (%)", data: a.map(r => r.spo2), borderColor: "#2563eb", tension: .3, pointRadius: 0, yAxisID: "y1" }] },
        options: opts({ scales: { x: { ticks: { maxTicksLimit: 5 } }, y: { position: "left", suggestedMin: 50, suggestedMax: 130 }, y1: { position: "right", min: 80, max: 100, grid: { drawOnChartArea: false } } } }) });
      this.chBp = new Chart($("#ch-bp"), { type: "line", data: { labels: lbl(a), datasets: [{ label: "Systolic", data: a.map(r => r.bpSys), borderColor: "#7c3aed", tension: .3, pointRadius: 0 }, { label: "Diastolic", data: a.map(r => r.bpDia), borderColor: "#a78bfa", tension: .3, pointRadius: 0 }] }, options: opts() });
      this.chT = new Chart($("#ch-temp"), { type: "line", data: { labels: lbl(a), datasets: [{ label: "°C", data: a.map(r => r.temp), borderColor: "#ea580c", tension: .3, pointRadius: 0 }] }, options: opts({ scales: { x: { ticks: { maxTicksLimit: 5 } }, y: { suggestedMin: 35.5, suggestedMax: 38.5 } } }) });
      const ad = adherence(id);
      this.chAd = new Chart($("#ch-ad"), { type: "bar", data: { labels: ad.days.map(d => d.label), datasets: [{ label: "Taken", data: ad.days.map(d => d.taken), backgroundColor: "#16a34a" }, { label: "Missed", data: ad.days.map(d => d.missed), backgroundColor: "#dc2626" }] }, options: opts({ scales: { x: { stacked: true }, y: { stacked: true, ticks: { precision: 0 } } } }) });
      charts.push(this.chHr, this.chBp, this.chT, this.chAd);
    },
    update(what) {
      const id = this.id, p = Store.getPatient(id); if (!p || !$("#pt-vitals")) return;
      const st = patientStatus(p); $("#pt-status").className = "pill st-" + st.level; $("#pt-status").textContent = lvlIcon[st.level] + " " + lvlWord[st.level];
      $("#pt-vitals").innerHTML = vitalTiles(p); $("#pt-watch").innerHTML = watchFace(p) + '<p class="tiny mut" style="text-align:center">Simulated smartwatch – SOS and ✓ (taken) work</p>'; bindWatch($("#pt-watch"));
      const r = Store.latest(id); if (r) { $("#pt-upd").textContent = "· updated " + fmtT(r.ts) + (r.source === "sim" ? " (simulated)" : " (device)"); $("#pt-gps").textContent = `GPS ${r.lat?.toFixed(5)}, ${r.lng?.toFixed(5)} ±${r.acc ?? "?"} m · ${Store.getLocations(id).length} points in history`; }
      const a = Store.getReadings(id).slice(-40), lbl = a.map(r => new Date(r.ts).toTimeString().slice(0, 8));
      [[this.chHr, [a.map(r => r.hr), a.map(r => r.spo2)]], [this.chBp, [a.map(r => r.bpSys), a.map(r => r.bpDia)]], [this.chT, [a.map(r => r.temp)]]].forEach(([c, ds]) => { c.data.labels = lbl; ds.forEach((d, i) => c.data.datasets[i].data = d); c.update("none"); });
      if (this.layer) this.layer.update();
      if (what !== "readings") { this.parts(id); const ad = adherence(id); this.chAd.data.datasets[0].data = ad.days.map(d => d.taken); this.chAd.data.datasets[1].data = ad.days.map(d => d.missed); this.chAd.update("none"); }
    }
  };

  /* ---------- WATCH SCREEN (what the elderly person sees) ---------- */
  V.watch = {
    render(id) { const p = Store.getPatient(id); if (!p || !canSee(id)) return "Not found";
      return `${soundGate()}<a href="#/patient/${id}" class="small">← ${esc(p.name)}</a><div class="card" style="max-width:520px;margin:10px auto;text-align:center"><h2>⌚ ${esc(p.name)}'s watch (simulated)</h2><div id="w-face" class="w-face">${watchFace(p)}</div>
      <p class="small mut">On a real watch: vibration + beep + voice at dose time, one press on ✓ logs the dose as taken, long-press SOS calls for help. Here you can press SOS and ✓.</p></div>`; },
    after(id) { bindSoundGate(); this.id = id; bindWatch($("#w-face")); },
    update() { const p = Store.getPatient(this.id); if (p && $("#w-face")) { $("#w-face").innerHTML = watchFace(p); bindWatch($("#w-face")); } }
  };

  /* ---------- ALERTS / REQUESTS / SMS pages ---------- */
  V.alerts = {
    render() { return `${soundGate()}<h1>🔔 Alerts</h1><div class="row" style="margin-bottom:10px"><select id="al-f" style="max-width:220px"><option value="active">Open & attending</option><option value="all">All (incl. resolved)</option><option value="red">Red only</option></select></div><div id="al-list"></div>`; },
    after() { bindSoundGate(); $("#al-f").onchange = () => this.update(); this.update(); },
    update() { const f = $("#al-f") ? $("#al-f").value : "active";
      let list = Store.getAlerts().filter(a => canSee(a.patientId));
      if (f === "active") list = list.filter(a => a.status === "open" || a.status === "attending"); if (f === "red") list = list.filter(a => a.level === "red");
      const u = user();
      $("#al-list").innerHTML = list.map(a => u.role === "caretaker" ? alertItemCare(a) : alertItem(a, { link: true })).join("") || '<p class="mut">No alerts</p>'; bindAlertBtns($("#al-list"));
      $$("[data-replay]").forEach(b => b.onclick = () => { const a = Store.getAlerts().find(x => x.id === b.dataset.replay); Sound.unlock(); Sound.announce(a.type, caretakerLang(), a.level === "info" ? "med" : a.level, 1); });
    }
  };
  function alertItemCare(a) {
    const p = Store.getPatient(a.patientId), ph = window.PHRASES[a.type] || {};
    return `<div class="alert-item ${a.level}" style="display:flex;gap:12px;align-items:center"><span style="font-size:2.6rem">${ph.icon || "🔔"}</span><div style="flex:1"><b>${esc(p.name)}</b><div class="small">${esc(a.msg)}</div><div class="tiny mut">${fmtT(a.ts)} · ${esc(a.status)}</div></div>
      <button class="btn huge" style="min-height:60px" data-replay="${a.id}"><span class="e">🔊</span></button>${a.status === "open" ? `<button class="btn huge green" style="min-height:60px" data-al="ack" data-id="${a.id}"><span class="e">👍</span></button>` : ""}</div>`;
  }
  V.requests = {
    render() { return `<h1>🩺 Visit & consult requests</h1><div id="rq-list"></div>`; },
    after() { this.update(); },
    update() { $("#rq-list").innerHTML = Store.getRequests().map(requestItem).join("") || '<p class="mut">No requests</p>'; bindAlertBtns($("#rq-list")); }
  };
  V.sms = {
    render() { const c = S().sms;
      return `<div class="row between"><h1>✉️ SMS outbox</h1><span class="pill ${c.mode === "live" ? "st-red" : "st-amber"}">${c.mode === "live" ? "LIVE via " + esc(c.provider) : "SIMULATED – no real SMS sent"}</span></div>
      <div class="card"><div class="row"><input id="sms-to" placeholder="Phone e.g. 0244123456" style="max-width:200px"><input id="sms-msg" placeholder="Test message" value="Test from ${esc(S().appName)}"><button class="btn primary" id="sms-send">Send test</button>${user().role === "admin" ? '<a class="btn" href="#/admin/sms">Provider settings</a>' : ""}</div></div>
      <div class="card" style="margin-top:12px;overflow:auto"><table><thead><tr><th>Time</th><th>To</th><th>Message</th><th>Provider</th><th>Status</th></tr></thead><tbody id="sms-rows"></tbody></table></div>`; },
    after() { $("#sms-send").onclick = async () => { const to = $("#sms-to").value.trim(); if (!to) return toast("Enter a phone number"); await SMS.send(to, $("#sms-msg").value, { toName: "manual test" }); toast("SMS " + (S().sms.mode === "live" ? "sent" : "simulated")); }; this.update(); },
    update() { $("#sms-rows").innerHTML = Store.getSms().map(s => `<tr><td class="tiny">${fmtDT(s.ts)}</td><td>${esc(s.meta && s.meta.toName || "")}<div class="tiny mut">${esc(s.toIntl)}</div></td><td class="small">${esc(s.message)}</td><td>${esc(s.provider)}</td><td><span class="pill ${s.status === "SENT" ? "st-green" : s.status === "FAILED" ? "st-red" : "st-amber"}">${esc(s.status)}</span></td></tr>`).join("") || '<tr><td colspan="5" class="mut">No messages yet – trigger an emergency on a patient page.</td></tr>'; }
  };

  /* ---------- DEVICE API docs + tester ---------- */
  const SAMPLE_PAYLOAD = { device_id: "EW-1001", ts: new Date().toISOString(), hr: 74, spo2: 97, temp: 36.6, bp_sys: 128, bp_dia: 82, steps: 1520, battery: 84, fall: false, sos: false, lat: 6.6669, lng: -1.6160, gps_acc: 8 };
  function deviceDocs() {
    const f = S().deviceFeed || {}, fs = Store.db.get("feed_status", null);
    return `<div class="card"><h2>📡 Smartwatch → web app data format</h2>
      <p class="small">Every few seconds the watch (e.g. ESP32 + MAX30102 heart/SpO₂ sensor + MLX90614 temperature + MPU6050 fall detection + NEO-6M GPS + SIM800L/Wi-Fi) sends one JSON reading:</p>
      <pre>${esc(JSON.stringify(SAMPLE_PAYLOAD, null, 2))}</pre>
      <table class="small"><tr><th>Field</th><th>Meaning</th></tr>
      <tr><td>device_id</td><td>Watch ID – must match a patient's “Watch ID” in Admin (required)</td></tr><tr><td>ts</td><td>ISO time (optional)</td></tr><tr><td>hr / spo2 / temp</td><td>Heart rate (bpm), blood oxygen (%), body temperature (°C)</td></tr>
      <tr><td>bp_sys / bp_dia</td><td>Blood pressure (mmHg) if the watch measures it</td></tr><tr><td>steps / battery</td><td>Steps today, battery %</td></tr><tr><td>fall / sos</td><td>true when a fall is detected or SOS button is pressed</td></tr><tr><td>lat / lng / gps_acc</td><td>GPS position and accuracy (m)</td></tr></table>
      <h3 style="margin-top:12px">Where a real watch posts data</h3>
      <p class="small">This demo is a static site (no server), so readings go into <code>Engine.ingest(payload)</code> in <code>js/engine.js</code> – the single entry point used by the simulator too. For real watches, run a small backend:</p>
      <pre>POST https://your-server/api/v1/telemetry
Content-Type: application/json
X-Device-Key: &lt;per-device secret&gt;
{ ...payload above... }

# or MQTT
topic:   eldercare/&lt;device_id&gt;/telemetry
payload: { ...payload above... }</pre>
      <p class="small">The backend stores readings and exposes <code>GET /api/v1/latest</code> (JSON array of the newest payload per watch). Put that URL below and this web app will poll it and treat the data exactly like the simulator's (the simulator automatically pauses for any watch sending real data).</p>
      <div class="row"><input id="feed-url" placeholder="https://your-server/api/v1/latest" value="${esc(f.url || "")}"><label class="row" style="margin:0"><input type="checkbox" id="feed-on" style="width:auto" ${f.enabled ? "checked" : ""}> Poll</label><button class="btn" id="feed-save">Save</button></div>
      <p class="tiny mut">${fs ? (fs.ok ? "✅ last poll OK " : "❌ last poll failed: " + esc(fs.error) + " ") + ago(new Date(fs.ts).toISOString()) : "Not polling"}</p>
      <h3 style="margin-top:12px">Test: send a reading now</h3><textarea id="ingest-box" rows="7" style="font-family:monospace;font-size:.8rem">${esc(JSON.stringify(Object.assign({}, SAMPLE_PAYLOAD, { hr: 138 }), null, 2))}</textarea>
      <div class="row" style="margin-top:6px"><button class="btn primary" id="ingest-go">Send to app</button><span class="small" id="ingest-res"></span></div>
      <p class="small" style="margin-top:12px">Simulator: <label class="row" style="display:inline-flex;margin:0"><input type="checkbox" id="sim-on" style="width:auto" ${S().simulatorOn !== false ? "checked" : ""}> simulated watches running</label></p></div>`;
  }
  function bindDeviceDocs() {
    $("#ingest-go").onclick = () => { try { const res = Engine.ingest(JSON.parse($("#ingest-box").value)); $("#ingest-res").textContent = "✅ accepted for " + res.patient; } catch (e) { $("#ingest-res").textContent = "❌ " + e.message; } };
    $("#feed-save").onclick = () => { Store.saveSettings({ deviceFeed: { url: $("#feed-url").value.trim(), enabled: $("#feed-on").checked, intervalMs: 5000 } }); toast("Saved"); };
    $("#sim-on").onchange = (e) => { Store.saveSettings({ simulatorOn: e.target.checked }); toast("Simulator " + (e.target.checked ? "ON" : "OFF")); };
  }
  V.device = { render() { return `<h1>📡 Device API</h1>${deviceDocs()}`; }, after() { bindDeviceDocs(); } };

  /* ---------- ADMIN ---------- */
  const fld = (id, label, val, type, extra) => `<div class="field"><label for="${id}">${label}</label><input id="${id}" type="${type || "text"}" value="${esc(val ?? "")}" ${extra || ""}></div>`;
  V.admin = {
    render(tab) {
      tab = tab || "patients"; this.tab = tab;
      const tabs = [["patients", "👵 Patients"], ["meds", "💊 Medication"], ["users", "👪 Caretakers & staff"], ["thresholds", "📈 Thresholds"], ["sms", "✉️ SMS provider"], ["voice", "🔊 Languages & voice"], ["device", "📡 Devices"], ["data", "🗄 Data"]];
      return `<h1>⚙️ Admin</h1><div class="tabs">${tabs.map(([k, l]) => `<a href="#/admin/${k}" class="${k === tab ? "on" : ""}">${l}</a>`).join("")}</div><div id="adm">${this["t_" + tab]()}</div>`;
    },
    after() { const f = this["b_" + this.tab]; if (f) f.call(this); },
    t_patients() {
      const ps = Store.getPatients(), cts = Store.getUsers().filter(u => u.role === "caretaker"), cls = Store.getUsers().filter(u => u.role === "clinician");
      const edit = Store.getPatient(this.editId) || { id: "", name: "", age: "", sex: "F", town: "", deviceId: "", home: { lat: S().mapCenter[0], lng: S().mapCenter[1] }, safeRadius: 300, conditions: [], caretakerId: cts[0]?.id, clinicianId: cls[0]?.id };
      return `<div class="grid g2"><div class="card"><h2>Patients</h2><table><tr><th>Name</th><th>Watch</th><th>Caretaker</th><th></th></tr>${ps.map(p => `<tr><td>${esc(p.name)}<div class="tiny mut">${esc(p.town)}</div></td><td>${esc(p.deviceId)}</td><td>${esc((Store.getUser(p.caretakerId) || {}).name || "")}</td><td><button class="btn sm" data-edit="${p.id}">Edit</button> <button class="btn sm" data-del="${p.id}">🗑</button></td></tr>`).join("")}</table></div>
      <div class="card"><h2>${edit.id ? "Edit " + esc(edit.name) : "Add patient"}</h2>
        ${fld("pf-name", "Full name", edit.name)}<div class="row">${fld("pf-age", "Age", edit.age, "number")}<div class="field"><label>Sex</label><select id="pf-sex"><option ${edit.sex === "F" ? "selected" : ""}>F</option><option ${edit.sex === "M" ? "selected" : ""}>M</option></select></div>${fld("pf-dev", "Watch ID (device_id)", edit.deviceId)}</div>
        ${fld("pf-town", "Town / area", edit.town)}${fld("pf-cond", "Conditions (comma separated)", (edit.conditions || []).join(", "))}
        <div class="row">${fld("pf-lat", "Home latitude", edit.home.lat, "number", 'step="any"')}${fld("pf-lng", "Home longitude", edit.home.lng, "number", 'step="any"')}${fld("pf-rad", "Safe zone (m)", edit.safeRadius, "number")}</div>
        <div class="row"><div class="field" style="flex:1"><label>Main caretaker</label><select id="pf-ct">${cts.map(u => `<option value="${u.id}" ${u.id === edit.caretakerId ? "selected" : ""}>${esc(u.name)}</option>`).join("")}</select></div>
        <div class="field" style="flex:1"><label>Doctor / nurse</label><select id="pf-cl">${cls.map(u => `<option value="${u.id}" ${u.id === edit.clinicianId ? "selected" : ""}>${esc(u.name)}</option>`).join("")}</select></div></div>
        <button class="btn primary" id="pf-save">Save patient</button> ${edit.id ? '<button class="btn" id="pf-new">+ New instead</button>' : ""}</div></div>`;
    },
    b_patients() {
      $$("[data-edit]").forEach(b => b.onclick = () => { this.editId = b.dataset.edit; render(); });
      $$("[data-del]").forEach(b => b.onclick = () => { if (confirm("Delete this patient?")) { Store.deletePatient(b.dataset.del); render(); } });
      $("#pf-new") && ($("#pf-new").onclick = () => { this.editId = null; render(); });
      $("#pf-save").onclick = () => {
        const old = Store.getPatient(this.editId) || { id: "p_" + Date.now().toString(36), thresholds: {}, baseline: { hr: 76, spo2: 97, temp: 36.6, bpSys: 132, bpDia: 84 } };
        const name = $("#pf-name").value.trim(), dev = $("#pf-dev").value.trim(); if (!name || !dev) return toast("Name and Watch ID are required");
        const numOk = (id, label, lo, hi) => { const raw = $(id).value.trim(); const v = Number(raw); if (raw === "" || !isFinite(v) || v < lo || v > hi) { toast("Not saved – " + label + " must be a number between " + lo + " and " + hi); $(id).classList.add("invalid"); $(id).focus(); return false; } $(id).classList.remove("invalid"); return true; };
        if (!numOk("#pf-age", "Age", 0, 120) || !numOk("#pf-lat", "Home latitude", -90, 90) || !numOk("#pf-lng", "Home longitude", -180, 180) || !numOk("#pf-rad", "Safe zone (m)", 10, 100000)) return;
        const p = Object.assign(old, { name, age: +$("#pf-age").value, sex: $("#pf-sex").value, deviceId: dev, town: $("#pf-town").value, conditions: $("#pf-cond").value.split(",").map(s => s.trim()).filter(Boolean),
          home: { lat: +$("#pf-lat").value, lng: +$("#pf-lng").value }, safeRadius: +$("#pf-rad").value || 300, caretakerId: $("#pf-ct").value, clinicianId: $("#pf-cl").value });
        Store.savePatient(p); const ct = Store.getUser(p.caretakerId); if (ct && !(ct.patients || []).includes(p.id)) { ct.patients = (ct.patients || []).concat(p.id); Store.saveUser(ct); }
        this.editId = p.id; toast("Saved"); render();
      };
    },
    t_meds() {
      const ps = Store.getPatients(); const pid = this.medPid || ps[0]?.id; this.medPid = pid;
      return `<div class="card" style="overflow-x:auto"><div class="row"><label style="margin:0">Patient</label><select id="md-p" style="max-width:280px">${ps.map(p => `<option value="${p.id}" ${p.id === pid ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></div>
        <table style="margin-top:10px;min-width:560px"><tr><th>Medicine</th><th>Dose</th><th>Times</th><th>Notes</th><th>7-day adherence</th><th></th></tr>${Store.getMeds(pid).map(m => { const logs = Store.getDoseLogs(pid).filter(d => d.medId === m.id && (d.status === "taken" || d.status === "missed")); const pc = logs.length ? Math.round(logs.filter(d => d.status === "taken").length / logs.length * 100) : null;
          return `<tr><td><b>${esc(m.drug)}</b></td><td>${esc(m.dose)}</td><td>${m.times.join(", ")}</td><td class="small">${esc(m.notes || "")}</td><td>${pc ?? "–"}%</td><td><button class="btn sm" data-mdel="${m.id}">🗑</button></td></tr>`; }).join("")}</table>
        <h3 style="margin-top:14px">Add medicine</h3><div class="row">${fld("md-drug", "Medicine", "")}${fld("md-dose", "Dose", "")}${fld("md-times", "Times (24h, comma separated)", "08:00, 20:00")}${fld("md-notes", "Notes", "")}</div><button class="btn primary" id="md-add">Add</button>
        <p class="tiny mut">At each time the watch and caretaker get a reminder (chime + voice). If not marked taken within ${S().missedDoseGraceMinutes} min it becomes a missed dose → amber alert + SMS to caretaker.</p></div>`;
    },
    b_meds() {
      $("#md-p").onchange = (e) => { this.medPid = e.target.value; render(); };
      $$("[data-mdel]").forEach(b => b.onclick = () => { Store.deleteMed(b.dataset.mdel); render(); });
      $("#md-add").onclick = () => { const drug = $("#md-drug").value.trim(); const times = $("#md-times").value.split(",").map(s => s.trim()).filter(s => /^\d{2}:\d{2}$/.test(s)); if (!drug || !times.length) return toast("Medicine and valid times (HH:MM) needed");
        Store.saveMed({ id: Store.uid("m"), patientId: this.medPid, drug, dose: $("#md-dose").value, times, notes: $("#md-notes").value, active: true }); render(); };
    },
    t_users() {
      const us = Store.getUsers(), ps = Store.getPatients();
      return `<div class="card" style="overflow:auto"><h2>Caretakers</h2><p class="small mut">Each caretaker hears alarms in their own language. Change <b>Voice language</b> here (they can also switch it from the top bar).</p>
        <table><tr><th>Name</th><th>Phone (SMS)</th><th>Voice language</th><th>Cares for</th></tr>${us.filter(u => u.role === "caretaker").map(u => `<tr><td>${esc(u.name)}<div class="tiny mut">${esc(u.relation || "")}</div></td><td><input data-uphone="${u.id}" value="${esc(u.phone)}" style="max-width:150px"></td>
          <td><select data-ulang="${u.id}">${Object.keys(LANGS()).map(l => `<option value="${l}" ${u.lang === l ? "selected" : ""}>${esc(LANGS()[l])}</option>`).join("")}</select></td>
          <td>${ps.map(p => `<label class="row small" style="margin:0"><input type="checkbox" style="width:auto" data-upat="${u.id}" value="${p.id}" ${(u.patients || []).includes(p.id) ? "checked" : ""}> ${esc(p.name)}</label>`).join("")}</td></tr>`).join("")}</table>
        <h3 style="margin-top:12px">Add caretaker</h3><div class="row">${fld("nu-name", "Name", "")}${fld("nu-phone", "Phone", "")}<div class="field"><label>Voice</label><select id="nu-lang">${Object.keys(LANGS()).map(l => `<option value="${l}">${esc(LANGS()[l])}</option>`).join("")}</select></div></div><button class="btn primary" id="nu-add">Add caretaker</button>
        <h2 style="margin-top:18px">Doctors & nurses</h2><table><tr><th>Name</th><th>Role</th><th>Phone</th></tr>${us.filter(u => u.role === "clinician").map(u => `<tr><td>${esc(u.name)}</td><td>${esc(u.title)}</td><td><input data-uphone="${u.id}" value="${esc(u.phone)}" style="max-width:150px"></td></tr>`).join("")}</table>
        <h3 style="margin-top:12px">Add doctor / nurse</h3><div class="row">${fld("nc-name", "Name", "")}${fld("nc-title", "Role", "Nurse")}${fld("nc-phone", "Phone", "")}</div><button class="btn primary" id="nc-add">Add</button></div>`;
    },
    b_users() {
      $$("[data-uphone]").forEach(i => i.onchange = () => { const u = Store.getUser(i.dataset.uphone); u.phone = i.value.trim(); Store.saveUser(u); toast("Saved"); });
      $$("[data-ulang]").forEach(i => i.onchange = () => { const u = Store.getUser(i.dataset.ulang); u.lang = i.value; Store.saveUser(u); Sound.unlock(); Sound.voice("all_ok", u.lang); toast(u.name + ": " + LANGS()[u.lang]); });
      $$("[data-upat]").forEach(i => i.onchange = () => { const u = Store.getUser(i.dataset.upat); u.patients = $$(`[data-upat="${u.id}"]`).filter(x => x.checked).map(x => x.value); Store.saveUser(u); toast("Saved"); });
      $("#nu-add").onclick = () => { const n = $("#nu-name").value.trim(); if (!n) return; Store.saveUser({ id: Store.uid("u"), role: "caretaker", name: n, phone: $("#nu-phone").value.trim(), lang: $("#nu-lang").value, relation: "Caretaker", patients: [] }); render(); };
      $("#nc-add").onclick = () => { const n = $("#nc-name").value.trim(); if (!n) return; Store.saveUser({ id: Store.uid("u"), role: "clinician", name: n, title: $("#nc-title").value, phone: $("#nc-phone").value.trim() }); render(); };
    },
    t_thresholds() {
      const t = S().thresholds, s = S();
      const row = (k, label, keys) => `<tr><td><b>${label}</b></td>${keys.map(([kk, l]) => `<td>${l}<input type="number" step="any" data-th="${k}.${kk}" value="${t[k][kk]}" style="max-width:90px"></td>`).join("")}</tr>`;
      return `<div class="card"><h2>Default alert thresholds</h2><p class="small mut">Amber = check, Red = emergency (siren + voice + SMS to doctor). Defaults live in <code>js/config.js</code>; changes here are saved in this browser.</p>
        <table>${row("hr", "❤️ Heart rate (bpm)", [["low", "amber low"], ["high", "amber high"], ["critLow", "red low"], ["critHigh", "red high"]])}${row("spo2", "🫁 SpO₂ (%)", [["low", "amber below"], ["critLow", "red below"]])}
        ${row("temp", "🌡️ Temp (°C)", [["low", "low"], ["high", "amber above"], ["critHigh", "red above"]])}${row("bpSys", "🩸 Systolic BP", [["low", "low"], ["high", "amber above"], ["critHigh", "red above"]])}${row("battery", "🔋 Battery %", [["low", "amber below"]])}</table>
        <div class="row" style="margin-top:10px">${fld("th-grace", "Missed-dose after (minutes)", s.missedDoseGraceMinutes, "number")}${fld("th-cool", "Repeat same alert after (minutes)", s.alertCooldownMinutes, "number")}${fld("th-int", "Watch reading every (ms)", s.telemetryIntervalMs, "number")}</div>
        <div id="th-err" class="form-err" role="alert" style="display:none"></div><button class="btn primary" id="th-save">Save thresholds</button>
        <p class="small mut" style="margin-top:10px">Per-patient overrides (e.g. COPD patient with lower SpO₂ limits) are stored on the patient – sample: Maame Esi Owusu uses SpO₂ amber &lt; 92, red ≤ 88.</p></div>`;
    },
    b_thresholds() {
      const RANGES = { hr: { low: [30, 100], high: [80, 200], critLow: [20, 90], critHigh: [100, 250] }, spo2: { low: [70, 100], critLow: [50, 99] },
        temp: { low: [30, 38], high: [36, 42], critHigh: [37, 43] }, bpSys: { low: [50, 130], high: [100, 220], critHigh: [120, 300] }, battery: { low: [1, 90] } };
      const NAMES = { hr: "Heart rate", spo2: "SpO₂", temp: "Temperature", bpSys: "Systolic BP", battery: "Battery" };
      const LBL = { low: "low", high: "amber high", critLow: "red low", critHigh: "red high" };
      const clear = () => { $$("[data-th],#th-grace,#th-cool,#th-int").forEach(i => i.classList.remove("invalid")); $("#th-err").style.display = "none"; $("#th-err").innerHTML = ""; };
      const parse = (el) => { const raw = el.value.trim(); if (raw === "" || !/^[-+]?(\d+\.?\d*|\.\d+)$/.test(raw)) return NaN; return Number(raw); };
      $("#th-save").onclick = () => {
        clear(); const errs = [], bad = [], th = JSON.parse(JSON.stringify(S().thresholds));
        const fail = (el, msg) => { errs.push(msg); if (el) bad.push(el); };
        const q = (a, b) => $("[data-th='" + a + "." + b + "']");
        $$("[data-th]").forEach(i => { const [a, b] = i.dataset.th.split("."); const v = parse(i); const name = NAMES[a] + " " + (a === "spo2" || a === "battery" ? (b === "critLow" ? "red below" : "amber below") : LBL[b] || b); const [lo, hi] = RANGES[a][b];
          if (Number.isNaN(v)) return fail(i, name + ": enter a number (it can't be blank).");
          if (v < lo || v > hi) return fail(i, name + ": must be between " + lo + " and " + hi + ".");
          th[a][b] = v; });
        if (!errs.length) {
          const ord = (a, keys, label) => { const t = th[a]; for (let k = 0; k < keys.length - 1; k++) if (!(t[keys[k]] < t[keys[k + 1]])) { fail(q(a, keys[k]), label + ": " + (LBL[keys[k]] || keys[k]) + " (" + t[keys[k]] + ") must be lower than " + (LBL[keys[k + 1]] || keys[k + 1]) + " (" + t[keys[k + 1]] + ")."); bad.push(q(a, keys[k + 1])); return; } };
          ord("hr", ["critLow", "low", "high", "critHigh"], "Heart rate");
          if (!(th.spo2.critLow < th.spo2.low)) { fail(q("spo2", "critLow"), "SpO₂: red below (" + th.spo2.critLow + ") must be lower than amber below (" + th.spo2.low + ")."); bad.push(q("spo2", "low")); }
          ord("temp", ["low", "high", "critHigh"], "Temperature"); ord("bpSys", ["low", "high", "critHigh"], "Systolic BP");
        }
        const num = (id, label, lo, hi) => { const el = $(id), v = parse(el); if (Number.isNaN(v)) return void fail(el, label + ": enter a number (it can't be blank)."); if (v < lo || v > hi || !Number.isInteger(v)) return void fail(el, label + ": must be a whole number between " + lo + " and " + hi + "."); return v; };
        const grace = num("#th-grace", "Missed-dose after (minutes)", 1, 240), cool = num("#th-cool", "Repeat same alert after (minutes)", 0, 240), intv = num("#th-int", "Watch reading every (ms)", 1000, 60000);
        if (errs.length) { bad.forEach(i => i && i.classList.add("invalid")); const e = $("#th-err"); e.innerHTML = "<b>Not saved – please fix:</b><ul>" + errs.map(m => "<li>" + esc(m) + "</li>").join("") + "</ul>"; e.style.display = "block"; const f = bad[0]; f && f.focus(); return; }
        Store.saveSettings({ thresholds: th, missedDoseGraceMinutes: grace, alertCooldownMinutes: cool, telemetryIntervalMs: intv }); toast("Thresholds saved"); }; },
    t_sms() {
      const c = S().sms;
      return `<div class="card" style="max-width:720px"><h2>SMS provider</h2><p class="small"><b>Simulate</b> writes messages to the SMS outbox only. <b>Live</b> calls the provider's API from this browser – fine for a quick test with your own key, but for real use send SMS from a server so the key stays secret (see <code>js/sms.js</code>).</p>
        <div class="row"><div class="field"><label>Mode</label><select id="sm-mode"><option value="simulate" ${c.mode !== "live" ? "selected" : ""}>Simulate (no real SMS)</option><option value="live" ${c.mode === "live" ? "selected" : ""}>Live</option></select></div>
        <div class="field"><label>Provider</label><select id="sm-prov">${[["arkesel", "Arkesel (Ghana)"], ["hubtel", "Hubtel (Ghana)"], ["twilio", "Twilio"]].map(([k, l]) => `<option value="${k}" ${c.provider === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>${fld("sm-sender", "Sender ID (max 11 chars)", c.senderId)}</div>
        <h3>Arkesel</h3>${fld("sm-ark", "API key", c.arkesel.apiKey, "password")}
        <h3>Hubtel</h3><div class="row">${fld("sm-hid", "Client ID", c.hubtel.clientId)}${fld("sm-hsec", "Client secret", c.hubtel.clientSecret, "password")}</div>
        <h3>Twilio</h3><div class="row">${fld("sm-tsid", "Account SID", c.twilio.accountSid)}${fld("sm-ttok", "Auth token", c.twilio.authToken, "password")}${fld("sm-tfrom", "From number", c.twilio.fromNumber)}</div>
        <h3>Who gets SMS</h3><div class="row">${fld("sm-clin", "On-call clinician line", c.clinicianPhone)}
        <label class="row small" style="margin:0"><input type="checkbox" style="width:auto" id="sm-camber" ${c.notifyCaretakerOn.includes("amber") ? "checked" : ""}> Caretakers also get amber alerts</label>
        <label class="row small" style="margin:0"><input type="checkbox" style="width:auto" id="sm-damber" ${c.notifyClinicianOn.includes("amber") ? "checked" : ""}> Clinicians also get amber alerts</label></div>
        <button class="btn primary" id="sm-save">Save SMS settings</button> <a class="btn" href="#/sms">Open outbox</a></div>`;
    },
    b_sms() { $("#sm-save").onclick = () => {
      if ($("#sm-mode").value === "live" && !confirm("Live mode will send REAL SMS (and may cost money) using your API key. Continue?")) return;
      Store.saveSettings({ sms: { mode: $("#sm-mode").value, provider: $("#sm-prov").value, senderId: $("#sm-sender").value.slice(0, 11), arkesel: { apiKey: $("#sm-ark").value }, hubtel: { clientId: $("#sm-hid").value, clientSecret: $("#sm-hsec").value },
        twilio: { accountSid: $("#sm-tsid").value, authToken: $("#sm-ttok").value, fromNumber: $("#sm-tfrom").value }, clinicianPhone: $("#sm-clin").value,
        notifyCaretakerOn: $("#sm-camber").checked ? ["red", "amber"] : ["red"], notifyClinicianOn: $("#sm-damber").checked ? ["red", "amber"] : ["red"] } }); toast("SMS settings saved"); renderTop(); }; },
    t_voice() {
      const langs = Object.keys(LANGS());
      return `<div class="card"><h2>🔊 Voice messages by language</h2>
        <p class="small">Phrases are in <code>js/phrases.js</code> (one editable file). Audio files are in <code>audio/&lt;lang&gt;/&lt;key&gt;.mp3</code>; drop in a native-speaker recording with the same name to replace any message. If a file is missing, the browser reads the text aloud instead.</p>
        <p class="small" style="background:#fef3c7;padding:8px;border-radius:8px">⚠️ <b>Needs native-speaker check:</b> the Twi and especially the Kusaal sentences are drafts, and the current Twi/Kusaal/English audio is machine-generated (Meta MMS text-to-speech, non-commercial licence). Please have a native Twi speaker and a native Kusaal (Kusaasi) speaker correct the text and record the audio before real use.</p>
        <div class="row" style="margin-bottom:8px"><label style="margin:0">Default language for new caretakers</label><select id="vc-def" style="max-width:200px">${langs.map(l => `<option value="${l}" ${S().defaultVoiceLang === l ? "selected" : ""}>${esc(LANGS()[l])}</option>`).join("")}</select></div>
        <div style="overflow:auto"><table><tr><th>Message</th>${langs.map(l => `<th>${esc(LANGS()[l])}</th>`).join("")}</tr>${Object.entries(window.PHRASES).map(([k, ph]) => `<tr><td><span style="font-size:1.4rem">${ph.icon}</span> <code class="tiny">${k}</code></td>${langs.map(l => `<td class="small">${esc(ph[l] || "—")}<br><button class="btn sm" data-play="${k}" data-lang="${l}">▶ Play</button></td>`).join("")}</tr>`).join("")}</table></div></div>`;
    },
    b_voice() { $$("[data-play]").forEach(b => b.onclick = async () => { Sound.unlock(); Sound.stop(); const how = await Sound.voice(b.dataset.play, b.dataset.lang); toast(how === "file" ? "Played audio file" : "Played with browser speech (no audio file)"); });
      $("#vc-def").onchange = (e) => { Store.saveSettings({ defaultVoiceLang: e.target.value }); toast("Saved"); }; },
    t_device() { return deviceDocs(); }, b_device() { bindDeviceDocs(); },
    t_data() {
      return `<div class="card"><h2>🗄 Data</h2><p class="small">All data is stored in this browser (localStorage) through <code>js/store.js</code>. To use a real database, replace the <code>LocalAdapter</code> there with one that calls your API – the rest of the app doesn't change.</p>
        <div class="row"><button class="btn" id="dt-export">⬇ Export JSON</button><button class="btn red" id="dt-reset">↺ Reset demo data</button></div></div>`;
    },
    b_data() {
      $("#dt-reset").onclick = () => { if (confirm("Reset all demo data?")) { Store.resetDemo(); markAllSeen(); toast("Demo data reset"); location.hash = "#/"; } };
      $("#dt-export").onclick = () => { const o = {}; Object.keys(localStorage).filter(k => k.startsWith(Store.db.prefix)).forEach(k => o[k] = JSON.parse(localStorage.getItem(k))); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(o, null, 2)], { type: "application/json" })); a.download = "eldercare-data.json"; a.click(); };
    }
  };

  /* ---------- ALERT POP-UP (overlay) + sounds ---------- */
  const SEEN_KEY = Store.db.prefix + "seen";
  const getSeen = () => new Set(JSON.parse(sessionStorage.getItem(SEEN_KEY) || "[]"));
  const setSeen = (s) => sessionStorage.setItem(SEEN_KEY, JSON.stringify([...s].slice(-500)));
  function markAllSeen() { const s = getSeen(); Store.getAlerts().forEach(a => s.add(a.id)); setSeen(s); }
  function relevant(a, u) {
    if (!u || a.status !== "open") return false;
    if (u.role === "caretaker") return (u.patients || []).includes(a.patientId) && (a.level !== "info" || ["med_reminder", "doctor_coming"].includes(a.type));
    if (u.role === "clinician") return a.level === "red" || a.level === "amber";
    return a.level === "red";
  }
  let queue = [], showing = null;
  function checkNewAlerts() {
    const u = user(); if (!u) return; const seen = getSeen(); let added = false;
    Store.getAlerts().slice().reverse().forEach(a => { if (!seen.has(a.id)) { seen.add(a.id); if (relevant(a, u)) { queue.push(a.id); added = true; } } });
    setSeen(seen);
    const rank = (id) => { const a = Store.getAlerts().find(x => x.id === id); return !a ? 9 : a.level === "red" ? 0 : a.level === "amber" ? 1 : 2; };
    queue.sort((x, y) => rank(x) - rank(y));
    if (showing) { const cur = Store.getAlerts().find(x => x.id === showing); if (!cur || cur.status !== "open") closeOverlay(); else if (added && rank(queue[0]) < rank(showing)) { queue.push(showing); closeOverlay(true); } }
    if (!showing && queue.length) showOverlay(queue.shift());
  }
  function showOverlay(id) {
    const a = Store.getAlerts().find(x => x.id === id); if (!a || a.status !== "open") { if (queue.length) showOverlay(queue.shift()); return; }
    const u = user(), p = Store.getPatient(a.patientId) || { name: "?" }, ph = window.PHRASES[a.type] || { icon: "🔔" };
    const care = u.role === "caretaker", lang = care ? caretakerLang() : "en";
    const cls = a.type === "doctor_coming" ? "green" : a.level === "info" ? "info" : a.level;
    showing = id;
    let btns;
    if (a.type === "med_reminder") btns = `<button class="btn huge green" data-ov="taken"><span class="e">✅</span>Taken</button><button class="btn huge" data-ov="repeat"><span class="e">🔊</span>Repeat</button><button class="btn huge" data-ov="later"><span class="e">⏰</span>Later</button>`;
    else if (a.type === "doctor_coming") btns = `<button class="btn huge green" data-ov="ok"><span class="e">👍</span>OK</button><button class="btn huge" data-ov="repeat"><span class="e">🔊</span>Repeat</button>`;
    else if (care) btns = `<button class="btn huge green" data-ov="going"><span class="e">🏃🏾</span>I'm going</button><button class="btn huge amber" data-ov="call"><span class="e">👩🏾‍⚕️</span>Call nurse</button><button class="btn huge" data-ov="repeat"><span class="e">🔊</span>Repeat</button>`;
    else btns = `<button class="btn huge" data-ov="ack"><span class="e">✔</span>Acknowledge</button><button class="btn huge primary" data-ov="attend"><span class="e">🩺</span>Attend to</button><a class="btn huge" href="#/patient/${a.patientId}" data-ov="open"><span class="e">📋</span>Open patient</a>`;
    $("#overlay-root").innerHTML = `<div class="overlay"><div class="ov ${cls}" role="alertdialog" aria-live="assertive" style="position:relative">
      <div class="icon">${ph.icon}</div><div class="t">${p.sex === "F" ? "👵🏾" : "👴🏾"} ${esc(p.name)}</div>
      ${care && ph[lang] ? `<div class="local">“${esc(ph[lang])}”</div>` : ""}<div class="who">${esc(a.msg)}</div><div class="tiny" style="opacity:.8">${fmtT(a.ts)}${queue.length ? " · " + queue.length + " more" : ""}</div>
      <div class="btns">${btns}</div><button class="ov-x" data-ov="close" aria-label="Close" style="position:absolute;top:10px;right:14px;background:none;border:0;color:#fff;font-size:1.4rem;cursor:pointer">✕</button></div></div>`;
    const play = () => { Sound.stop(); setTimeout(() => {
      const kind = a.type === "med_reminder" ? "med" : a.type === "doctor_coming" ? "green" : a.level;
      const times = a.level === "red" ? (care ? 3 : 2) : a.level === "amber" ? (care ? 2 : 1) : (a.type === "med_reminder" ? 2 : 1);
      Sound.announce(a.type, lang, kind, times); if (navigator.vibrate && a.level === "red") navigator.vibrate([400, 200, 400, 200, 400]); }, 60); };
    play();
    $$("[data-ov]", $("#overlay-root")).forEach(b => b.onclick = () => {
      const act = b.dataset.ov; Sound.unlock();
      if (act === "repeat") return play();
      if (act === "taken") { Engine.markTaken(a.doseId, u.name); Store.updateAlert(a.id, { status: "resolved" }, u.name, "dose taken"); Sound.stop(); Sound.alarm("green"); setTimeout(() => Sound.voice("med_taken", lang), 600); }
      if (act === "later") Store.updateAlert(a.id, { status: "ack", ackBy: u.name }, u.name, "reminder snoozed");
      if (act === "ok") Store.updateAlert(a.id, { status: "resolved" }, u.name, "seen by caretaker");
      if (act === "going") Store.updateAlert(a.id, { status: "ack", ackBy: u.name + " (going)" }, u.name, "caretaker going");
      if (act === "call") { callNurse(p, "From alert: " + a.msg); Store.updateAlert(a.id, { status: "ack", ackBy: u.name + " (called nurse)" }, u.name, "caretaker called nurse"); }
      if (act === "ack" || act === "attend") alertAction(a.id, act);
      if (act !== "taken") Sound.stop();
      closeOverlay();
    });
  }
  function closeOverlay(keepSound) { if (!keepSound) Sound.stop(); $("#overlay-root").innerHTML = ""; showing = null; if (queue.length) setTimeout(() => { if (!showing && queue.length) showOverlay(queue.shift()); }, 400); }

  /* ---------- ROUTER ---------- */
  const ACCESS = { caretaker: ["care", "alerts", "patient", "watch"], clinician: ["clinic", "alerts", "requests", "sms", "patient", "watch", "device"], admin: ["clinic", "alerts", "requests", "sms", "patient", "watch", "device", "admin"] };
  const HOME = { caretaker: "care", clinician: "clinic", admin: "clinic" };
  let cur = null, curParam = null;
  function route() {
    const [r, param] = location.hash.replace(/^#\/?/, "").split("/");
    const u = user();
    let name = r || "";
    if (!u) { name = "login"; queue = []; if (showing) closeOverlay(); }
    else if (!ACCESS[u.role].includes(name)) { const h = "#/" + HOME[u.role]; if (location.hash !== h) { location.hash = h; return; } name = HOME[u.role]; }
    cleanup(); cur = V[name]; curParam = param;
    renderTop();
    $("#app").innerHTML = cur.render(param); window.scrollTo(0, 0);
    try { cur.after && cur.after(param); } catch (e) { console.error(e); }
    if (u) checkNewAlerts();
  }
  function render() { route(); }

  /* ---------- live updates ---------- */
  let pending = new Set(), timer = null;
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
  // changes made in another tab (e.g. the leader tab running the simulator)
  window.addEventListener("storage", (e) => {
    if (!e.key || !e.key.startsWith(Store.db.prefix) || e.key.endsWith("leader")) return;
    const k = e.key.slice(Store.db.prefix.length);
    const what = k.startsWith("readings_") || k.startsWith("locs_") ? "readings" : k.startsWith("scen_") || k === "feed_status" ? null : k;
    if (what) Store.emit(what);
  });
  document.addEventListener("click", () => { if (Sound.ctxState !== "running") Sound.unlock(); }, true);
  window.addEventListener("hashchange", route);
  window.addEventListener("keydown", (e) => { if (e.key === "Escape" && showing) closeOverlay(); });

  // init
  if (user()) markAllSeen();
  route();
  window.ECW = { route, markAllSeen, checkNewAlerts };
})();

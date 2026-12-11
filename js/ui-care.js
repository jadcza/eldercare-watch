/* ===========================================================
   Caretaker views (simple, picture-based, big buttons):
   home with ONE "what to do now", daily check-in, first-aid
   library & cards, simplified care plan.
   =========================================================== */
(function () {
  const U = window.UI, { $, $$, esc, fmtT, fmtD, ago, S, H, user, toast, tel } = U, V = U.V;
  const FA = window.FirstAid;

  /* ---------- "what to do now": exactly one clear action ---------- */
  function doNow(p) {
    const lang = U.caretakerLang();
    if (p.status !== "active") return { cls: "grey", icon: "⌚", title: "Monitoring has finished", text: "Please return the watch to " + H().name + ". Keep following the care plan.", btn: "" };
    const al = U.openAlerts(p.id).filter(a => a.level === "red" || a.level === "amber").sort((a, b) => (a.level === "red" ? 0 : 1) - (b.level === "red" ? 0 : 1))[0];
    if (al) {
      const card = al.faCard && FA.CARDS[al.faCard]; const ph = window.PHRASES[al.type] || {};
      return { cls: al.level, icon: card ? FA.icon(card.symbol, 72) : (ph.icon || "⚠️"), title: card ? U.cardTitle(card, "en") : al.msg, text: card ? card.steps[0][1] : (ph[lang] || ph.en || al.msg),
        btn: (card ? `<a class="btn huge ${al.level === "red" ? "red" : "amber"}" href="#/firstaid/${card.id}/${p.id}"><span class="e">🩹</span>Open first aid</a>` : "") + `<a class="btn huge primary" href="${tel(H().emergencyLine)}"><span class="e">🏥</span>Call hospital</a>` };
    }
    const due = U.todaysDoses(p.id).find(d => d.status === "due");
    if (due) return { cls: "info", icon: FA.icon("pill", 72), title: "Give medicine now", text: due.med.drug + " " + due.med.dose + " (" + due.time + ")", btn: `<button class="btn huge green" data-act="taken" data-dose="${due.dose.id}"><span class="e">💊✅</span>Taken</button>` };
    const ap = Store.getAppointments(p.id).find(a => a.status === "scheduled" && a.date === Store.today());
    if (ap) return { cls: "info", icon: FA.icon("calendar", 72), title: "Hospital visit TODAY " + ap.time, text: (Engine.APPT_TYPES[ap.type] || "Appointment") + " – " + ap.place, btn: `<a class="btn huge" href="#/plan/${p.id}"><span class="e">📅</span>See plan</a>` };
    if (!Store.getCheckins(p.id).some(c => c.date === Store.today())) return { cls: "info", icon: FA.icon("first_aid", 72), title: "Do today's check-in", text: "6 quick picture questions for the hospital.", btn: `<a class="btn huge green" href="#/checkin/${p.id}" data-go="checkin"><span class="e">📝</span>Check-in</a>` };
    const ds = U.deviceStatus(p);
    if (ds.txt === "Offline" || ds.txt === "Not worn" || ds.txt === "Low battery") return { cls: "amber", icon: FA.icon(ds.txt === "Low battery" ? "battery" : "watch", 72), title: ds.txt === "Not worn" ? "Put the watch back on" : ds.txt === "Low battery" ? "Charge the watch" : "Watch not sending – check it", text: "The hospital needs the watch on the wrist, switched on and charged.", btn: "" };
    const nx = U.nextAppt(p.id);
    return { cls: "green", icon: "😊", title: "All good now", text: nx ? "Next hospital visit: " + fmtD(nx.date) + " " + nx.time : "Keep following the care plan.", btn: "" };
  }

  function ctCard(p) {
    const st = U.patientStatus(p), r = st.latest || {};
    const dist = r.lat != null ? Math.round(Engine.distM(p.home, r)) : null, out = dist != null && dist > p.safeRadius;
    const doses = U.todaysDoses(p.id), dn = doNow(p);
    const req = Store.getRequests().find(q => q.patientId === p.id && q.status !== "done");
    const bi = (e, n, unit, lvl, title) => `<div class="bi ${lvl}" title="${title}" aria-label="${title}: ${n}${unit}"><div class="e">${e}</div><div class="n">${n == null ? "–" : n}<span class="tiny">${unit}</span></div><div class="lbl">${title}</div></div>`;
    const lvMark = { ok: "✓", warn: "!", bad: "!!" };
    const B = (e, n, unit, k, title) => { const lv = U.vitalLevel(p, k, n); return bi(e, n, unit, lv, title + (lv && lv !== "ok" ? " " + lvMark[lv] : "")); };
    if (p.status !== "active") return `<div class="ct-card grey" data-pid="${p.id}"><div class="ct-head"><span class="ct-face">${U.pFace(p)}</span><div style="flex:1"><div class="ct-name">${esc(p.name)}</div>${U.dayBadge(p)}</div></div>
      <div class="donow grey"><div class="dn-ic">⌚</div><div><div class="dn-t">Monitoring has finished</div><div>Please return the watch to ${esc(H().name)}.</div></div></div><a class="btn" href="#/plan/${p.id}">📄 Care plan</a></div>`;
    return `<div class="ct-card ${st.level}" data-pid="${p.id}">
      <div class="ct-head"><span class="ct-face">${U.pFace(p)}</span><div style="flex:1;min-width:0"><div class="ct-name">${esc(p.name)}</div><div>${U.dayBadge(p)}</div><div class="mut small">${esc(U.condLabel(p))} · ⌚ ${ago(r.ts)}</div></div><span class="ct-status" aria-label="Status ${U.lvlWord[st.level]}">${U.lvlIcon[st.level]}<small>${U.lvlWord[st.level]}</small></span></div>
      <div class="donow ${dn.cls}" id="donow-${p.id}"><div class="dn-ic">${dn.icon}</div><div class="dn-body"><div class="dn-k">WHAT TO DO NOW</div><div class="dn-t">${esc(dn.title)}</div><div>${esc(dn.text)}</div></div>${dn.btn ? `<div class="dn-btns">${dn.btn}</div>` : ""}</div>
      <div class="big-icons">
        ${B("❤️", r.hr, "", "hr", "Heart")}
        ${B("🫁", r.spo2, "%", "spo2", "Oxygen")}
        ${B("🌡️", r.temp, "°", "temp", "Temp")}
        ${bi("🩸", r.bpSys != null ? r.bpSys + "/" + r.bpDia : null, "", U.vitalLevel(p, "bpSys", r.bpSys), "Blood pressure")}
        ${bi(out ? "🚶‍➡️" : "🏠", dist, "m", out ? "warn" : "ok", out ? "Away from home !" : "Home")}
        ${bi("👣", r.steps, "", "", "Steps")}
        ${bi("🔋", r.battery, "%", U.vitalLevel(p, "battery", r.battery), "Watch battery")}
        ${bi(r.fall ? "🧓⬇️" : r.worn === false ? "⌚❌" : "🧍", r.fall ? "!" : r.worn === false ? "!" : "✓", "", r.fall ? "bad" : r.worn === false ? "warn" : "ok", r.worn === false ? "Watch off" : "No fall")}
      </div>
      <div class="pillrow" aria-label="Medicine today">${doses.map(d => `<span class="pillbox ${d.status === "pending" ? "missed" : d.status}" title="${esc(d.med.drug)} ${esc(d.med.dose)}">💊 ${d.time} ${d.status === "taken" ? "✅" : d.status === "missed" || d.status === "pending" ? "❌" : d.status === "due" ? "⏰" : "🕒"}</span>`).join("") || '<span class="mut">No medicine today</span>'}</div>
      ${req ? `<div class="pill ${req.status === "accepted" ? "st-green" : "st-info"}" style="font-size:1rem;margin-bottom:10px">👩🏾‍⚕️ ${req.status === "accepted" ? "Coming / calling: " + esc(req.assignee || "") : "Request sent – waiting"}</div>` : ""}
      <div class="ct-actions">
        <a class="btn huge" href="#/checkin/${p.id}"><span class="e">📝</span>Check-in</a>
        <a class="btn huge" href="#/firstaid"><span class="e">🩹</span>First aid</a>
        <a class="btn huge" href="#/plan/${p.id}"><span class="e">📄</span>Care plan</a>
        <button class="btn huge" data-act="hear" data-pid="${p.id}"><span class="e">🔊</span>Hear</button>
        <button class="btn huge" data-act="map" data-pid="${p.id}"><span class="e">📍</span>Where?</button>
        <button class="btn huge amber" data-act="call" data-pid="${p.id}"><span class="e">👩🏾‍⚕️</span>Ask nurse to call</button>
        <a class="btn huge" href="#/watch/${p.id}"><span class="e">⌚</span>Watch</a>
      </div></div>`;
  }
  function hearStatus(p) {
    const st = U.patientStatus(p), lang = U.caretakerLang();
    const al = U.openAlerts(p.id).sort((a, b) => (a.level === "red" ? -1 : 1))[0];
    const due = U.todaysDoses(p.id).find(d => d.status === "due");
    if (al && window.PHRASES[al.type]) Sound.announce(al.type, lang, al.level === "info" ? "med" : al.level, 1);
    else if (due) Sound.announce("med_reminder", lang, "med", 1);
    else if (!Store.getCheckins(p.id).some(c => c.date === Store.today())) Sound.announce("checkin_due", lang, "med", 1);
    else if (st.level !== "green") Sound.announce("emergency", lang, st.level, 1);
    else { Sound.alarm("green"); setTimeout(() => Sound.voice("all_ok", lang), 700); }
  }
  function bindCareActions(root) {
    $$("[data-act]", root).forEach(b => b.onclick = (e) => {
      e.preventDefault(); Sound.unlock(); const p = Store.getPatient(b.dataset.pid);
      if (b.dataset.act === "hear") hearStatus(p);
      if (b.dataset.act === "taken") { Engine.markTaken(b.dataset.dose, user().name); Sound.alarm("green"); setTimeout(() => Sound.voice("med_taken", U.caretakerLang()), 600); }
      if (b.dataset.act === "map") { const el = $("#care-map"); el.scrollIntoView({ behavior: "smooth" }); const r = Store.latest(p.id); if (U.maps[0] && r) U.maps[0].setView([r.lat, r.lng], 16); }
      if (b.dataset.act === "call") U.callNurse(p);
    });
  }
  function hospitalStrip() {
    const h = H();
    return `<div class="hstrip">${U.hospitalBadge(h, 48)}<div style="flex:1;min-width:0"><b>${esc(h.name)}</b><div class="small mut">Your hospital care team · ${esc(h.phone)}</div></div></div>${U.callButtons({ local: true })}`;
  }
  V.care = {
    render() {
      const ps = U.myPatients(true);
      return `${U.soundGate()}${hospitalStrip()}<div class="row between" style="margin-top:14px"><h1>👪 My people</h1><span class="mut small">🔊 Voice: ${esc(U.LANGS()[U.caretakerLang()])}</span></div>
        <div class="grid g2" id="ct-cards">${ps.map(ctCard).join("")}</div>
        <div class="card" style="margin-top:16px"><h2>📍 Where are they?</h2><div id="care-map" class="map tall"></div>
        <p class="tiny mut">🏠 home · dashed circle = safe zone · 🏥 hospital · label = person (✅ OK ⚠️ check 🚨 emergency)</p></div>
        <div class="card" style="margin-top:16px"><h2>🎨 Colours, symbols & sounds</h2><div class="grid g3 small">
          <div class="row"><span style="font-size:2rem">✅</span><div><b>Green ✓</b> – all OK<br><button class="btn sm" data-demo="green">▶ sound</button></div></div>
          <div class="row"><span style="font-size:2rem">⚠️</span><div><b>Amber !</b> – go and check (beep-boop)<br><button class="btn sm" data-demo="amber">▶ sound</button></div></div>
          <div class="row"><span style="font-size:2rem">🚨</span><div><b>Red !!</b> – emergency (siren)<br><button class="btn sm" data-demo="red">▶ sound</button></div></div>
          <div class="row"><span style="font-size:2rem">💊</span><div><b>Blue</b> – medicine / visit / check-in (chime)<br><button class="btn sm" data-demo="med">▶ sound</button></div></div></div></div>`;
    },
    after() {
      U.bindSoundGate(); bindCareActions($("#ct-cards"));
      $$("[data-demo]").forEach(b => b.onclick = () => { Sound.unlock(); const k = b.dataset.demo; const key = { green: "all_ok", amber: "missed_dose", red: "emergency", med: "med_reminder" }[k]; Sound.announce(key, U.caretakerLang(), k, 1); });
      const ps = U.myPatients(); if (!ps.length) return;
      const m = U.makeMap("care-map", [ps[0].home.lat, ps[0].home.lng], 13); U.hospitalMarker(m);
      this.layers = ps.map(p => U.patientLayer(m, p, true));
      m.fitBounds(L.featureGroup(this.layers.map(l => l.zone)).getBounds().pad(0.3));
    },
    update() { const c = $("#ct-cards"); if (!c) return; c.innerHTML = U.myPatients(true).map(ctCard).join(""); bindCareActions(c); (this.layers || []).forEach(l => l.update()); }
  };

  /* ---------- DAILY CHECK-IN (tap pictures) ---------- */
  const Q = [
    { k: "pain", q: "Pain", opts: [[0, () => FA.face(0), "No pain"], [1, () => FA.face(1), "A little"], [2, () => FA.face(2), "Some"], [3, () => FA.face(3), "Bad"], [4, () => FA.face(4), "Worst"]] },
    { k: "breathing", q: "Breathing", opts: [["normal", () => FA.icon("lungs", 56), "Normal"], ["bit", () => FA.icon("breath", 56), "A bit hard"], ["hard", () => FA.icon("blue_lips", 56), "Very hard"]] },
    { k: "wound", q: "Wound", opts: [["ok", () => FA.icon("bandage", 56), "Clean, OK"], ["red", () => FA.icon("wound_bad", 56), "Red / swollen"], ["bleeding", () => FA.icon("drop", 56), "Bleeding / pus"], ["none", () => FA.icon("no_bandage", 56), "No wound"]] },
    { k: "ate", q: "Ate today", opts: [["yes", () => FA.icon("plate", 56), "Yes"], ["little", () => FA.icon("bread", 56), "A little"], ["no", () => FA.icon("no_plate", 56), "No"]] },
    { k: "walked", q: "Walked / moved", opts: [["yes", () => FA.icon("walk", 56), "Yes"], ["little", () => FA.icon("cane", 56), "A little"], ["no", () => FA.icon("bed", 56), "Stayed in bed"]] },
    { k: "mood", q: "Mood / mind", opts: [["good", () => FA.face(0), "Good"], ["ok", () => FA.face(2), "OK"], ["low", () => FA.face(3), "Low / sad"], ["confused", () => FA.icon("confused", 56), "Confused / very sleepy"]] }
  ];
  V.checkin = {
    render(pid) {
      const p = Store.getPatient(pid); if (!p || !U.canSee(pid)) return `<div class="card">Not found. <a href="#/">Back</a></div>`;
      if (p.status !== "active") return `<div class="card">Monitoring for ${esc(p.name)} has ended. <a href="#/care">Back</a></div>`;
      const done = Store.getCheckins(pid).find(c => c.date === Store.today());
      this.ans = {};
      return `<a href="#/care" class="small">← Home</a><div class="row between"><h1>📝 Daily check-in · ${esc(p.name)}</h1>${U.dayBadge(p)}</div>
        ${done ? `<div class="pill st-${done.level}" style="margin-bottom:10px">Already done today at ${fmtT(done.ts)} – you can send another one if things changed.</div>` : ""}
        <p class="mut">Tap one picture in each row. The answers go to the hospital care team.</p>
        <div id="ci-form">${Q.map(q => `<div class="ci-q card" data-q="${q.k}"><div class="ci-qt">${esc(q.q)} <span class="ci-tick" aria-hidden="true"></span></div><div class="ci-opts" role="radiogroup" aria-label="${esc(q.q)}">
          ${q.opts.map(o => `<button type="button" class="ci-opt" role="radio" aria-checked="false" data-k="${q.k}" data-v="${o[0]}">${o[1]()}<span>${esc(o[2])}</span></button>`).join("")}</div></div>`).join("")}</div>
        <div class="row" style="margin:14px 0"><button class="btn huge green" id="ci-send" disabled style="flex:1"><span class="e">📤</span>Send to hospital</button><button class="btn huge" id="ci-hear"><span class="e">🔊</span>Hear</button></div>
        <div id="ci-result"></div>`;
    },
    after(pid) {
      const p = Store.getPatient(pid); if (!p || p.status !== "active") return;
      $$(".ci-opt").forEach(b => b.onclick = () => { const k = b.dataset.k; let v = b.dataset.v; if (k === "pain") v = +v;
        this.ans[k] = v; $$(`.ci-opt[data-k="${k}"]`).forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-checked", x === b ? "true" : "false"); });
        $(`[data-q="${k}"]`).classList.add("answered"); $("#ci-send").disabled = Q.some(q => this.ans[q.k] === undefined); });
      $("#ci-hear").onclick = () => { Sound.unlock(); Sound.voice("checkin_due", U.caretakerLang()); };
      $("#ci-send").onclick = () => {
        const c = Engine.submitCheckin(pid, this.ans, user().name);
        const card = c.faCard && FA.CARDS[c.faCard];
        $("#ci-form").style.display = "none"; $("#ci-send").parentNode.style.display = "none";
        $("#ci-result").innerHTML = c.level === "green" ? `<div class="donow green"><div class="dn-ic">😊</div><div><div class="dn-t">Thank you! Sent to the hospital.</div><div>Everything looks OK today.</div></div></div><a class="btn huge" href="#/care" style="margin-top:12px"><span class="e">🏠</span>Home</a>`
          : `<div class="donow ${c.level}"><div class="dn-ic">⚠️</div><div><div class="dn-t">The hospital has been told.</div><div>${esc(c.reasons.join(" · "))}</div></div></div>${U.callButtons({ local: true })}${card ? U.faStepsHTML(card, { lang: U.caretakerLang() }) : ""}<a class="btn huge" href="#/care" style="margin-top:12px"><span class="e">🏠</span>Home</a>`;
        if (c.level === "green") { Sound.alarm("green"); setTimeout(() => Sound.voice("all_ok", U.caretakerLang()), 600); }
        window.scrollTo(0, 0);
      };
    }
  };

  /* ---------- FIRST AID library + card ---------- */
  function visibleCards() {
    const u = user();
    if (u.role !== "caretaker") return FA.list();
    const ids = new Set(); U.myPatients().forEach(p => (p.firstAidCards || []).forEach(id => ids.add(id)));
    return FA.list().filter(c => ids.has(c.id));
  }
  V.firstaid = {
    render(id, pid) {
      const lang = user().role === "caretaker" ? U.caretakerLang() : "en";
      if (id && FA.CARDS[id]) {
        const c = FA.CARDS[id];
        return `<a href="#/firstaid" class="small no-print">← All first-aid cards</a>
          <div class="disclaimer small">⚠️ ${esc(FA.LINES.disclaimer.en)} ${esc(FA.LINES.callFirst.en)}</div>
          ${U.callButtons({ local: true })}
          ${U.faStepsHTML(c, { lang })}
          <div class="row no-print" style="margin-top:12px"><button class="btn huge" id="fa-read"><span class="e">🔊</span>Read aloud (English)</button><button class="btn huge" onclick="window.print()"><span class="e">🖨</span>Print card</button></div>`;
      }
      const cards = visibleCards(), u = user();
      return `<h1>🩹 First aid</h1>${U.callButtons({ local: true })}
        <div class="disclaimer small">⚠️ <b>Call for help first.</b> These picture cards are simple first-aid steps based on Red Cross, St John Ambulance and American Heart Association guidance. They do not replace a doctor, nurse or ambulance.</div>
        ${u.role === "caretaker" ? '<p class="small mut">These are the cards your hospital chose for your patient(s). When the watch raises an alarm, the matching card opens automatically.</p>' : '<p class="small mut">Full library. The hospital chooses which cards each patient\'s caretaker sees (Manage patient → First-aid cards).</p>'}
        <div class="fa-grid">${cards.map(c => `<a class="fa-tile ${c.color}" href="#/firstaid/${c.id}">${FA.icon(c.symbol, 84, c.title.en)}<b>${esc(c.title.en)}</b>${lang !== "en" && c.title[lang] ? `<span class="small">${esc(c.title[lang])} <span class="draft">draft</span></span>` : ""}</a>`).join("") || '<p class="mut">No cards selected yet – ask the hospital.</p>'}</div>`;
    },
    after(id) {
      const b = $("#fa-read"); if (b && FA.CARDS[id]) b.onclick = () => { const c = FA.CARDS[id]; Sound.unlock(); Sound.stop(); Sound.say(c.title.en + ". " + FA.LINES.callFirst.en + " " + c.steps.map((s, i) => "Step " + (i + 1) + ". " + s[1]).join(" "), "en"); };
    }
  };

  /* ---------- simplified CARE PLAN for the caretaker (read-only) ---------- */
  V.plan = {
    render(pid) {
      const p = Store.getPatient(pid); if (!p || !U.canSee(pid)) return `<div class="card">Not found. <a href="#/">Back</a></div>`;
      const d = p.discharge || {}, h = H();
      const row = (ic, title, body) => `<div class="plan-row">${FA.icon(ic, 56, title)}<div><b>${esc(title)}</b><div>${body}</div></div></div>`;
      const meds = Store.getMeds(pid).filter(m => m.active !== false);
      const ap = Store.getAppointments(pid).filter(a => a.status === "scheduled" && a.date >= Store.today());
      return `<a href="#/care" class="small no-print">← Home</a><div class="row between"><h1>📄 Care plan · ${esc(p.name)}</h1>${U.dayBadge(p)}</div>
        <div class="card">${row("hospital", "Why they were in hospital", esc(d.diagnosis) + "<div class='small mut'>" + esc(d.ward) + " · home on " + fmtD(d.dischargeDate) + " · doctor " + esc(d.doctor) + "</div>")}
          ${row("calendar", "Watch monitoring", "From " + fmtD(p.monitoring.start) + " to " + fmtD(p.monitoring.end) + " (" + p.monitoring.days + " days). Keep the watch on day and night; charge it while they bathe.")}</div>
        <div class="card warnbox" style="margin-top:12px"><h2>⚠️ Danger signs – call the hospital</h2><ul class="bigli">${(d.warningSigns || []).map(w => `<li>${FA.icon("warning", 32)} ${esc(w)}</li>`).join("")}</ul>${U.callButtons({ local: true, small: true })}</div>
        <div class="card" style="margin-top:12px">${row("bandage", "Wound", esc(d.wound))}${row("walk", "Activity", esc(d.activity))}${row("plate", "Food & drink", esc(d.diet))}</div>
        <div class="card" style="margin-top:12px"><h2>💊 Medicines</h2>${meds.map(m => `<div class="plan-row">${FA.icon("pill", 44)}<div><b>${esc(m.drug)}</b> ${esc(m.dose)}<div class="small">⏰ ${m.times.join(" · ")} – ${esc(m.notes || "")}</div></div></div>`).join("") || '<p class="mut">None</p>'}</div>
        <div class="card" style="margin-top:12px"><h2>📅 Hospital visits</h2>${ap.map(a => `<div class="plan-row">${FA.icon(a.type === "lab" ? "labtube" : a.type === "wound" ? "bandage" : a.type === "physio" ? "cane" : "calendar", 44)}<div><b>${fmtD(a.date)} · ${a.time}</b><div>${esc(Engine.APPT_TYPES[a.type] || "Appointment")} – ${esc(a.place)}</div>${a.notes ? `<div class="small mut">${esc(a.notes)}</div>` : ""}</div></div>`).join("") || '<p class="mut">No upcoming visits</p>'}</div>
        <div class="card" style="margin-top:12px"><h2>🩹 First-aid cards for ${esc(p.name.split(" ")[0])}</h2><div class="fa-grid small-tiles">${(p.firstAidCards || []).map(id => FA.CARDS[id]).filter(Boolean).map(c => `<a class="fa-tile ${c.color}" href="#/firstaid/${c.id}">${FA.icon(c.symbol, 56)}<b>${esc(c.title.en)}</b></a>`).join("")}</div></div>
        <p class="small mut">Plan set by ${esc(h.name)}. Only the hospital can change it. Questions: ${esc(h.phone)}.</p>`;
    }
  };
})();

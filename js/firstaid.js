/* ===========================================================
   FIRST AID: pictogram library (inline SVG, drawn for this app –
   no third-party logos) + first-aid cards.
   Content follows basic public guidance from the American Red Cross,
   St John Ambulance, the American Heart Association (hands-only CPR)
   and WHO/stroke-association FAST messaging. It is simplified for
   caretakers and DOES NOT replace professional medical care.
   Twi (tw) / Kusaal (kus) lines are DRAFTS – need native-speaker review.
   =========================================================== */
(function () {
  const INK = "#0f172a";
  const lying = '<circle cx="11" cy="38" r="5.5" fill="' + INK + '"/><path d="M17 40h26M43 40l14-2M43 40l13 5M24 40l6-7M4 50h56"/>';
  const ICONS = {
    first_aid: '<rect x="6" y="6" width="52" height="52" rx="10" fill="#16a34a" stroke="none"/><path d="M32 15v34M15 32h34" stroke="#fff" stroke-width="10" stroke-linecap="butt"/>',
    person: '<circle cx="32" cy="11" r="6" fill="' + INK + '"/><path d="M32 18v20M20 27l12-4 12 4M32 38l-8 18M32 38l8 18"/>',
    lying,
    fallen: lying + '<path d="M44 12l4 7M54 18l-7 3M36 18l4 6" stroke="#dc2626"/>',
    head_bump: '<circle cx="30" cy="38" r="16" fill="#fff"/><circle cx="24" cy="35" r="1.8" fill="' + INK + '"/><circle cx="36" cy="35" r="1.8" fill="' + INK + '"/><path d="M24 45q6-4 12 0"/><path d="M46 4l2.5 6.5 6.5.5-5 4.5 1.5 6.5-5.5-3.5-5.5 3.5 1.5-6.5-5-4.5 6.5-.5z" fill="#facc15" stroke="#a16207" stroke-width="2"/>',
    eye: '<path d="M6 32q26-24 52 0q-26 24-52 0z" fill="#fff"/><circle cx="32" cy="32" r="8" fill="' + INK + '"/>',
    breath: '<circle cx="22" cy="32" r="14" fill="#fff"/><circle cx="26" cy="28" r="1.8" fill="' + INK + '"/><path d="M28 38h6"/><path d="M42 26q5 6 0 12M49 21q9 11 0 22" stroke="#2563eb"/>',
    shout: '<circle cx="18" cy="40" r="10" fill="#fff"/><path d="M12 56q6-6 12 0"/><path d="M30 6h28v20H44l-7 7v-7h-7z" fill="#fef3c7"/><path d="M44 11v7"/><circle cx="44" cy="22" r="1.2" fill="' + INK + '"/>',
    phone: '<rect x="18" y="4" width="24" height="56" rx="5" fill="#e2e8f0"/><rect x="22" y="10" width="16" height="32" rx="2" fill="#fff"/><circle cx="30" cy="51" r="4" fill="#16a34a" stroke="none"/><path d="M46 16q5 6 0 12M51 11q9 11 0 22" stroke="#16a34a"/>',
    ambulance: '<rect x="4" y="22" width="38" height="24" rx="3" fill="#fff"/><path d="M42 30h10l8 8v8H42z" fill="#fff"/><path d="M23 27v14M16 34h14" stroke="#dc2626" stroke-width="5"/><rect x="14" y="15" width="9" height="7" fill="#2563eb" stroke="none"/><circle cx="16" cy="48" r="5" fill="' + INK + '"/><circle cx="50" cy="48" r="5" fill="' + INK + '"/>',
    hospital: '<rect x="10" y="14" width="44" height="42" fill="#fff"/><path d="M26 25v20M38 25v20M26 35h12" stroke="#0f766e" stroke-width="5"/><path d="M4 56h56"/>',
    cpr: '<path d="M4 52h56"/><path d="M8 44q24-8 48 0" fill="#fff"/><ellipse cx="32" cy="35" rx="10" ry="5" fill="#fde68a"/><ellipse cx="32" cy="29" rx="10" ry="5" fill="#fcd34d"/><path d="M32 4v14M26 12l6 6 6-6" stroke="#dc2626"/>',
    fast: '<path d="M4 40l8-16 8 16 8-16 8 16 8-16 8 16" stroke="#dc2626"/><path d="M8 52h48" stroke-dasharray="4 5"/>',
    clock: '<circle cx="32" cy="35" r="22" fill="#fff"/><path d="M32 21v14l9 6"/><path d="M26 6h12M32 6v7"/>',
    back_blows: '<circle cx="16" cy="24" r="6" fill="' + INK + '"/><path d="M22 27l22 6M44 33l-4 22M44 33l9 20M30 30l-6 14"/><path d="M42 6l-6 14M31 15l5 7 7-4" stroke="#dc2626"/>',
    abdo: '<path d="M20 8q-9 24 0 48M44 8q9 24 0 48" fill="#fff"/><circle cx="32" cy="40" r="6" fill="#fcd34d"/><path d="M32 58V48M27 52l5-5 5 5" stroke="#dc2626"/><path d="M32 22v8" stroke-dasharray="2 4"/>',
    cough: '<circle cx="24" cy="32" r="16" fill="#fff"/><circle cx="20" cy="27" r="1.8" fill="' + INK + '"/><ellipse cx="30" cy="38" rx="4" ry="3"/><path d="M44 28h8M44 36h13M44 44h8" stroke="#2563eb"/>',
    choke: '<circle cx="32" cy="18" r="12" fill="#fff"/><circle cx="27" cy="16" r="1.6" fill="' + INK + '"/><circle cx="37" cy="16" r="1.6" fill="' + INK + '"/><ellipse cx="32" cy="23" rx="3" ry="2"/><path d="M32 30v8"/><path d="M12 56q4-14 16-14M52 56q-4-14-16-14"/><circle cx="28" cy="39" r="4.5" fill="#fcd34d"/><circle cx="36" cy="39" r="4.5" fill="#fcd34d"/>',
    heart: '<path d="M32 54C10 38 6 26 12 18c6-8 16-6 20 2 4-8 14-10 20-2 6 8 2 20-20 36z" fill="#dc2626" stroke="#991b1b"/>',
    heart_bolt: '<path d="M32 54C10 38 6 26 12 18c6-8 16-6 20 2 4-8 14-10 20-2 6 8 2 20-20 36z" fill="#dc2626" stroke="#991b1b"/><path d="M35 18l-8 13h9l-6 13" stroke="#fff" stroke-width="3.5"/>',
    sit: '<circle cx="28" cy="10" r="6" fill="' + INK + '"/><path d="M28 17v21h14v18M28 25l11 7"/><path d="M16 26v30M16 40h30M46 40v16" stroke="#92400e"/>',
    pill: '<g transform="rotate(-35 32 32)"><rect x="12" y="24" width="40" height="16" rx="8" fill="#fff"/><path d="M12 32a8 8 0 0 1 8-8h12v16H20a8 8 0 0 1-8-8z" fill="#60a5fa"/></g>',
    face_droop: '<circle cx="32" cy="32" r="24" fill="#fff"/><circle cx="23" cy="27" r="2.5" fill="' + INK + '"/><path d="M38 29h7"/><path d="M19 41q8-3 14 0q6 4 10 9" stroke="#dc2626"/>',
    arm_weak: '<circle cx="28" cy="10" r="6" fill="' + INK + '"/><path d="M28 17v22M28 39l-8 17M28 39l8 17M28 23l-14-10M28 24l10 14"/><path d="M50 28v16M45 39l5 5 5-5" stroke="#dc2626"/>',
    speech: '<path d="M8 10h48v30H28l-12 11V40H8z" fill="#fff"/><path d="M15 26q4-7 8 0t8 0 8 0 8 0" stroke="#dc2626"/>',
    recovery: '<path d="M4 54h56"/><circle cx="12" cy="42" r="6" fill="' + INK + '"/><path d="M18 46h22M40 46l9-9 7 9M40 46l15 2M22 46l-2-10 10-2"/>',
    legs_up: '<path d="M4 56h56"/><circle cx="10" cy="48" r="5" fill="' + INK + '"/><path d="M15 50h22l12-14"/><rect x="42" y="40" width="16" height="16" fill="#e2e8f0"/><path d="M53 16v12M48 21l5-5 5 5" stroke="#16a34a"/>',
    juice: '<path d="M18 14h28l-4 44H22z" fill="#fff"/><path d="M20 28h24l-3 29H23z" fill="#fb923c" stroke="none"/><path d="M18 14h28l-4 44H22z"/><path d="M36 14l8-10"/>',
    sweets: '<ellipse cx="32" cy="32" rx="12" ry="9" fill="#f472b6"/><path d="M20 32l-12-8v16zM44 32l12-8v16z" fill="#fbcfe8"/>',
    bread: '<path d="M14 28q0-14 18-14t18 14v26H14z" fill="#fcd34d"/><path d="M22 34v12M32 34v12M42 34v12" stroke="#b45309" stroke-width="2"/>',
    thermo: '<path d="M26 40V12a6 6 0 0 1 12 0v28a11 11 0 1 1-12 0z" fill="#fff"/><path d="M32 18v28" stroke="#dc2626" stroke-width="5"/><circle cx="32" cy="48" r="6" fill="#dc2626" stroke="none"/><path d="M44 16h6M44 24h6M44 32h6" stroke-width="2.5"/>',
    shirt: '<path d="M22 8l-14 8 6 12 6-3v31h24V25l6 3 6-12-14-8q-5 6-10 0z" fill="#fff"/><path d="M40 44h16M48 36l8 8-8 8" stroke="#16a34a"/>',
    water: '<path d="M18 12h28l-4 44H22z" fill="#fff"/><path d="M20 26h24l-3 30H23z" fill="#60a5fa" stroke="none"/><path d="M18 12h28l-4 44H22z"/>',
    press: '<path d="M4 48h56"/><rect x="12" y="38" width="40" height="10" rx="3" fill="#fff"/><path d="M20 36q0-10 10-10h10q8 0 8 8v2H20z" fill="#fcd34d"/><path d="M32 4v14M26 12l6 6 6-6" stroke="#dc2626"/><path d="M14 52q3 7 6 0" fill="#dc2626" stroke="#dc2626"/>',
    drop: '<path d="M32 6C24 22 16 30 16 40a16 16 0 0 0 32 0c0-10-8-18-16-34z" fill="#dc2626" stroke="#991b1b"/>',
    bandage: '<g transform="rotate(-35 32 32)"><rect x="6" y="22" width="52" height="20" rx="10" fill="#fde68a"/><rect x="24" y="22" width="16" height="20" fill="#fff"/></g>',
    wound_bad: '<g transform="rotate(-35 32 32)"><rect x="6" y="22" width="52" height="20" rx="10" fill="#fde68a"/><rect x="24" y="22" width="16" height="20" fill="#fecaca"/></g><circle cx="32" cy="32" r="5" fill="#dc2626" stroke="none"/>',
    raise: '<path d="M10 58l14-16 10-24" stroke-width="7"/><path d="M50 32V12M44 18l6-6 6 6" stroke="#16a34a"/>',
    lungs: '<path d="M32 6v20M32 26q-6-2-8 4M32 26q6-2 8 4"/><path d="M24 20c-10 0-16 14-16 28 0 6 6 8 14 4 4-2 4-8 4-14V22z" fill="#93c5fd"/><path d="M40 20c10 0 16 14 16 28 0 6-6 8-14 4-4-2-4-8-4-14V22z" fill="#93c5fd"/>',
    inhaler: '<rect x="24" y="6" width="14" height="30" rx="3" fill="#60a5fa"/><path d="M18 36h28v10q0 8-8 8H18z" fill="#fff"/><path d="M50 44h10M50 38l8-4M50 50l8 4" stroke="#2563eb"/>',
    window: '<rect x="6" y="8" width="34" height="46" fill="#dbeafe"/><path d="M23 8v46M6 31h34"/><path d="M45 22q6-4 13 0M45 32q6-4 13 0M45 42q6-4 13 0" stroke="#2563eb"/>',
    blue_lips: '<circle cx="32" cy="32" r="24" fill="#fff"/><circle cx="23" cy="27" r="2.5" fill="' + INK + '"/><circle cx="41" cy="27" r="2.5" fill="' + INK + '"/><ellipse cx="32" cy="43" rx="9" ry="4.5" fill="#3b82f6" stroke="#1e3a8a"/>',
    seizure: lying + '<path d="M12 26l4-6 4 6 4-6M36 26l4-6 4 6 4-6" stroke="#7c3aed"/>',
    cushion: '<path d="M4 56h56"/><rect x="4" y="42" width="22" height="10" rx="5" fill="#c4b5fd"/><circle cx="15" cy="36" r="6" fill="' + INK + '"/><path d="M21 40h33"/>',
    spoon: '<ellipse cx="22" cy="22" rx="8" ry="11" fill="#fff"/><path d="M28 30l22 24"/>',
    hands: '<path d="M14 42V24a4 4 0 0 1 8 0v10M22 34V18a4 4 0 0 1 8 0v16M30 34V20a4 4 0 0 1 8 0v18q0 14-12 14h-2q-12 0-12-12z" fill="#fcd34d"/>',
    tap: '<path d="M6 14h30v10H24v6h-6v-6H6z" fill="#cbd5e1"/><path d="M21 36v5M21 47v5M15 42v5M27 42v5" stroke="#2563eb"/><text x="48" y="30" font-size="15" font-weight="800" fill="#2563eb" stroke="none" text-anchor="middle" font-family="Arial">20</text><text x="48" y="44" font-size="10" font-weight="700" fill="#2563eb" stroke="none" text-anchor="middle" font-family="Arial">min</text>',
    flame: '<path d="M32 4c4 12 18 18 18 34a18 18 0 0 1-36 0c0-8 4-12 8-16 0 6 2 10 6 10-2-10 0-20 4-28z" fill="#f97316" stroke="#c2410c"/><path d="M32 34c2 6 8 8 8 14a8 8 0 0 1-16 0c0-4 4-8 8-14z" fill="#fde047" stroke="none"/>',
    ring: '<circle cx="26" cy="38" r="14"/><path d="M20 24l6-8 6 8" fill="#fde68a"/><path d="M44 22l12-12M46 10h10v10" stroke="#16a34a"/>',
    wrap: '<rect x="6" y="26" width="52" height="14" rx="7" fill="#fcd34d"/><rect x="18" y="18" width="26" height="30" rx="4" fill="#bfdbfe" fill-opacity=".6" stroke="#2563eb"/>',
    ice: '<rect x="16" y="16" width="32" height="32" rx="6" fill="#e0f2fe" stroke="#0369a1"/><path d="M22 24l8 0" stroke="#fff"/>',
    plate: '<circle cx="34" cy="34" r="20" fill="#fff"/><circle cx="34" cy="34" r="12"/><path d="M8 8v20M4 8v10q0 6 4 6M12 8v10q0 6-4 6" stroke-width="2.5"/>',
    wash: '<path d="M14 44q0-14 18-14t18 14v8H14z" fill="#fcd34d"/><path d="M22 8v7M32 12v7M42 8v7" stroke="#2563eb"/>',
    cane: '<circle cx="26" cy="10" r="6" fill="' + INK + '"/><path d="M26 17l-2 21M24 38l-6 18M24 38l8 18M26 24l12 6M38 30v26M38 30q0-4 4-4" />',
    walk: '<circle cx="34" cy="9" r="6" fill="' + INK + '"/><path d="M33 16l-4 20M29 36l-8 20M29 36l10 8 0 12M32 22l-10 8M32 22l12 6"/>',
    confused: '<circle cx="26" cy="36" r="18" fill="#fff"/><circle cx="20" cy="33" r="1.8" fill="' + INK + '"/><circle cx="32" cy="33" r="1.8" fill="' + INK + '"/><path d="M20 44q6-3 12 2"/><text x="50" y="26" font-size="24" font-weight="900" fill="#dc2626" stroke="none" text-anchor="middle" font-family="Arial">?</text>',
    stay: '<circle cx="20" cy="12" r="5" fill="' + INK + '"/><path d="M20 18v18M20 36l-6 18M20 36l6 18M12 26h8l12 4"/><circle cx="44" cy="12" r="5" fill="' + INK + '"/><path d="M44 18v18M44 36l-6 18M44 36l6 18M52 26h-8l-12 4"/>',
    warning: '<path d="M32 6L60 56H4z" fill="#fde047"/><path d="M32 24v16"/><circle cx="32" cy="48" r="2.2" fill="' + INK + '"/>',
    calendar: '<rect x="8" y="12" width="48" height="44" rx="5" fill="#fff"/><path d="M8 24h48M20 6v12M44 6v12"/><path d="M18 34h8M30 34h8M42 34h4M18 44h8M30 44h8" stroke-width="3"/>',
    labtube: '<path d="M24 6h16M28 6v40a4 4 0 0 0 8 0V6" fill="#fff"/><path d="M28 30h8v16a4 4 0 0 1-8 0z" fill="#dc2626" stroke="none"/>',
    scale: '<rect x="10" y="20" width="44" height="34" rx="6" fill="#fff"/><path d="M22 32a10 10 0 0 1 20 0"/><path d="M32 32l5-6"/>',
    salt: '<path d="M22 18h20v36H22z" fill="#fff"/><path d="M24 10h16v8H24z" fill="#cbd5e1"/><circle cx="28" cy="14" r="1" fill="' + INK + '"/><circle cx="36" cy="14" r="1" fill="' + INK + '"/>',
    bed: '<path d="M4 50V20M4 40h56v10M60 50V32M14 32h20"/><circle cx="12" cy="34" r="4" fill="' + INK + '"/>',
    watch: '<rect x="22" y="4" width="20" height="12" fill="#334155" stroke="none"/><rect x="22" y="48" width="20" height="12" fill="#334155" stroke="none"/><circle cx="32" cy="32" r="17" fill="#0b1220"/><path d="M32 22v10l6 4" stroke="#fff"/>',
    battery: '<rect x="8" y="20" width="44" height="24" rx="4" fill="#fff"/><path d="M52 28h4v8h-4"/><rect x="12" y="24" width="12" height="16" fill="#dc2626" stroke="none"/>',
    sun: '<circle cx="32" cy="32" r="10" fill="#facc15"/><path d="M32 6v8M32 50v8M6 32h8M50 32h8M14 14l6 6M44 44l6 6M14 50l6-6M44 20l6-6" stroke="#ca8a04"/>',
    moon: '<path d="M40 8a24 24 0 1 0 16 36A20 20 0 0 1 40 8z" fill="#c7d2fe"/>'
  };
  const NO = '<circle cx="32" cy="32" r="28" fill="none" stroke="#dc2626" stroke-width="5"/><path d="M12 12l40 40" stroke="#dc2626" stroke-width="5"/>';
  function icon(key, size, label) {
    let no = false; if (key && key.startsWith("no_")) { no = true; key = key.slice(3); }
    const body = ICONS[key] || ICONS.first_aid; size = size || 64;
    return '<svg class="pic" viewBox="0 0 64 64" width="' + size + '" height="' + size + '" role="img" aria-label="' + (label || key).replace(/"/g, "") + '"><g fill="none" stroke="' + INK + '" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">' + body + '</g>' + (no ? NO : "") + '</svg>';
  }
  // Pain / mood faces: colour AND shape (never colour alone)
  function face(level, size) {
    const col = ["#16a34a", "#65a30d", "#ca8a04", "#ea580c", "#dc2626"][level];
    const mouth = ["M20 40q12 10 24 0", "M20 41q12 5 24 0", "M20 42h24", "M20 45q12-6 24 0", "M20 47q12-10 24 0"][level];
    const brows = level >= 3 ? '<path d="M17 20l9 3M47 20l-9 3"/>' : "";
    const tear = level === 4 ? '<path d="M44 30q-3 6 0 8q3-2 0-8z" fill="#60a5fa" stroke="#2563eb" stroke-width="1.5"/>' : "";
    return '<svg class="pic" viewBox="0 0 64 64" width="' + (size || 56) + '" height="' + (size || 56) + '" role="img" aria-label="face ' + level + '"><g fill="none" stroke="' + INK + '" stroke-width="3" stroke-linecap="round"><circle cx="32" cy="32" r="27" fill="' + col + '" fill-opacity=".25" stroke="' + col + '"/><circle cx="23" cy="27" r="3" fill="' + INK + '"/><circle cx="41" cy="27" r="3" fill="' + INK + '"/>' + brows + '<path d="' + mouth + '"/>' + tear + '</g></svg>';
  }

  const CALL_AMB = "ambulance", CALL_HOSP = "hospital";
  // Each card: title (en/tw/kus), symbol, signs (when to use), steps [icon, en], donts [icon, en], call, callWhen, source
  const CARDS = {
    cpr: { symbol: "cpr", color: "red", call: CALL_AMB,
      title: { en: "Not breathing – hands-only CPR", tw: "Ɔnhome – miemie ne koko (CPR)", kus: "" },
      signs: "Does not wake up when you tap and shout, and is not breathing normally.",
      steps: [["shout", "Tap shoulders and shout. No answer and not breathing normally?"], ["phone", "Call 193 (ambulance) or 112. Put the phone on speaker."], ["cpr", "Heel of hand in the centre of the chest, other hand on top."], ["fast", "Push hard and fast: about 2 pushes every second (100–120 a minute), 5–6 cm deep."], ["clock", "Do not stop until help arrives or they start breathing."]],
      donts: [["no_plate", "Do not give food or drink."]],
      source: "American Heart Association & American Red Cross – Hands-Only CPR" },
    fall: { symbol: "fallen", color: "red", call: CALL_HOSP,
      title: { en: "Fall or head injury", tw: "Ɔhwee fam anaa ne ti pirae", kus: "" },
      signs: "The watch detected a fall, or the person fell or hit their head.",
      steps: [["eye", "Go to them. Do not lift them quickly. Are they awake and breathing?"], ["cpr", "Not breathing? Call 193 and start CPR."], ["press", "Bleeding from the head? Press with a clean cloth."], ["phone", "Head hit, cannot stand, on blood thinners, or new pain: call the hospital."], ["stay", "Help up slowly only if not hurt. Stay with them and watch for 24 hours."]],
      donts: [["no_walk", "Do not make them walk if hip, leg or back hurts."]],
      callWhen: "Call 193 at once if: vomiting, very sleepy, confused, fits, weakness, or cannot move.",
      source: "St John Ambulance & American Red Cross – falls and head injury basics" },
    choking: { symbol: "choke", color: "red", call: CALL_AMB,
      title: { en: "Choking", tw: "Biribi asi ne mene mu", kus: "" },
      signs: "Cannot speak, cough or breathe; holds the throat.",
      steps: [["cough", "Can they cough? Tell them to keep coughing."], ["back_blows", "Cannot cough: lean them forward, give up to 5 firm back blows between the shoulder blades."], ["abdo", "Still stuck: up to 5 quick thrusts in and up, just above the belly button."], ["phone", "Repeat back blows and thrusts. Call 193 if it does not come out."], ["cpr", "If they become unresponsive: start CPR."]],
      donts: [["no_hands", "Do not put your fingers blindly into the mouth."]],
      source: "American Red Cross & St John Ambulance – choking (adult)" },
    chest_pain: { symbol: "heart_bolt", color: "red", call: CALL_AMB,
      title: { en: "Chest pain – heart attack signs", tw: "Ne koko yɛ no ya", kus: "" },
      signs: "Pain or pressure in the chest, pain to arm, jaw or back, sweating, short of breath, or a very fast/slow heart on the watch.",
      steps: [["phone", "Call 193 (ambulance) now. Then call the hospital."], ["sit", "Sit them down to rest, half sitting. Loosen tight clothes."], ["pill", "Give medicine only as the hospital plan says (e.g. their own heart spray or aspirin)."], ["stay", "Stay with them. Keep them calm."], ["cpr", "If they collapse and stop breathing: start CPR."]],
      donts: [["no_walk", "Do not let them walk around."]],
      source: "American Heart Association & St John Ambulance – heart attack" },
    stroke: { symbol: "face_droop", color: "red", call: CALL_AMB,
      title: { en: "Stroke – think FAST", tw: "Stroke – hwɛ FAST", kus: "" },
      signs: "Sudden weak face/arm/leg, trouble speaking or seeing, very bad headache, or very high blood pressure.",
      steps: [["face_droop", "F – Face: ask them to smile. Does one side drop?"], ["arm_weak", "A – Arms: ask them to raise both arms. Does one fall?"], ["speech", "S – Speech: is speech slurred or strange?"], ["clock", "T – Time: call 193 now. Note the time it started."], ["recovery", "If not awake but breathing: turn them on their side."]],
      donts: [["no_plate", "Do not give food, drink or tablets."]],
      source: "American Red Cross & stroke-association FAST messaging (WHO)" },
    collapse: { symbol: "recovery", color: "red", call: CALL_AMB,
      title: { en: "Fainting or collapse – recovery position", tw: "Ɔtɔɔ fam – fa no to ne nkyɛn", kus: "" },
      signs: "Suddenly fell or fainted, pressed SOS, or does not answer.",
      steps: [["shout", "Tap and shout. Check breathing (look at the chest)."], ["cpr", "Not breathing? Call 193 and start CPR."], ["recovery", "Breathing but not awake: turn on the side, head tilted back. Call 193."], ["legs_up", "Fainted and now awake: lie flat, raise the legs."], ["phone", "Call the hospital. Call 193 if not fully awake in 1 minute."]],
      donts: [["no_water", "Do not give drink until fully awake."]],
      source: "St John Ambulance & American Red Cross – unresponsive person / fainting" },
    low_sugar: { symbol: "juice", color: "amber", call: CALL_HOSP,
      title: { en: "Low blood sugar", tw: "Ne mogya mu asikyire asi fam", kus: "" },
      signs: "Diabetes patient is shaky, sweaty, pale, confused or strange.",
      steps: [["sit", "Help them sit down."], ["juice", "Give something sugary: a glass (150 ml) of fruit juice or sweet drink, 3 spoons of sugar, or sweets."], ["clock", "Wait 10–15 minutes. Not better? Give sugar again."], ["bread", "Better: give a snack like bread or biscuits."], ["phone", "Call the hospital. Call 193 if they get sleepy or cannot swallow."]],
      donts: [["no_plate", "If very sleepy or cannot swallow: give nothing by mouth – side position, call 193."]],
      source: "St John Ambulance – diabetic emergencies (hypoglycaemia)" },
    fever: { symbol: "thermo", color: "amber", call: CALL_HOSP,
      title: { en: "Fever / high temperature", tw: "Ne ho ayɛ hyew", kus: "" },
      signs: "Temperature 38 °C or more, hot body, shivering.",
      steps: [["thermo", "Check the temperature on the watch or a thermometer."], ["shirt", "Remove extra clothes and blankets. Keep the room cool."], ["water", "Give sips of water often."], ["pill", "Give fever medicine only as the hospital plan says."], ["phone", "After an operation or delivery, fever can mean infection: call the hospital today."]],
      donts: [["no_ice", "Do not use ice or cold baths."]],
      callWhen: "Call 193 if: very sleepy, confused, stiff neck, fits, or breathing hard.",
      source: "American Red Cross & St John Ambulance – fever basics" },
    bleeding: { symbol: "drop", color: "red", call: CALL_HOSP,
      title: { en: "Bleeding or wound problem", tw: "Mogya retu anaa kuro no asɛe", kus: "" },
      signs: "Bleeding, or the wound is red, swollen, hot, smells, has pus or is opening.",
      steps: [["wash", "Wash your hands (gloves if you have)."], ["press", "Press firmly on the wound with a clean cloth."], ["clock", "Keep pressing for 10 minutes. If blood soaks through, add more cloth on top."], ["bed", "Help them lie down."], ["phone", "Heavy bleeding that will not stop: call 193. Red, smelly or opening wound: call the hospital today."]],
      donts: [["no_hands", "Do not remove a stuck object or the first cloth."]],
      source: "American Red Cross & St John Ambulance – severe bleeding / wound care" },
    breathing: { symbol: "lungs", color: "red", call: CALL_AMB,
      title: { en: "Breathing difficulty / low oxygen", tw: "Ɔnnya mframa yie", kus: "" },
      signs: "Breathing hard or fast, cannot speak full sentences, or low oxygen (SpO₂) on the watch.",
      steps: [["sit", "Sit them up, leaning slightly forward. Do not lie them flat."], ["window", "Loosen tight clothes. Fresh air. Keep calm."], ["inhaler", "Use their own inhaler or oxygen as the hospital showed you."], ["blue_lips", "Blue or grey lips, confused, or cannot speak: call 193 now."], ["phone", "Not better in a few minutes: call the hospital."]],
      donts: [["no_bed", "Do not lie them flat."]],
      source: "American Red Cross & St John Ambulance – breathing difficulty / asthma" },
    seizure: { symbol: "seizure", color: "red", call: CALL_AMB,
      title: { en: "Seizure (fits)", tw: "Ne ho rewosow (fits)", kus: "" },
      signs: "Sudden shaking or jerking, stiff body, not responding.",
      steps: [["clock", "Stay calm. Note the time it started."], ["cushion", "Move hard things away. Put something soft under the head."], ["recovery", "When the shaking stops: turn on the side."], ["stay", "Stay with them until fully awake."], ["phone", "Call 193 if it lasts over 5 minutes, they are hurt, or do not wake up."]],
      donts: [["no_spoon", "Do not put anything in the mouth."], ["no_hands", "Do not hold them down."]],
      source: "St John Ambulance & American Red Cross – seizures" },
    burns: { symbol: "flame", color: "amber", call: CALL_HOSP,
      title: { en: "Burns", tw: "Ogya ahye no", kus: "" },
      signs: "Skin burnt by fire, hot water, oil or chemicals.",
      steps: [["tap", "Cool under cool running water for 20 minutes."], ["ring", "Remove rings and tight clothes near the burn (not if stuck)."], ["wrap", "Cover loosely with clean cling film or a clean cloth."], ["pill", "Give pain medicine only as the hospital plan says."], ["phone", "Big, deep, or on face, hands or genitals: call the hospital or 193."]],
      donts: [["no_ice", "No ice, butter, oil or toothpaste."]],
      source: "American Red Cross & St John Ambulance – burns" }
  };
  Object.keys(CARDS).forEach(k => CARDS[k].id = k);

  // Which card the caretaker's alarm screen opens for each alert type
  const FOR_ALERT = { fall: "fall", sos: "collapse", high_hr: "chest_pain", low_hr: "collapse", low_spo2: "breathing", fever: "fever", high_bp: "stroke" };

  // Shared short lines (DRAFT translations – need native-speaker review)
  const LINES = {
    callFirst: { en: "In an emergency: call for help FIRST.", tw: "Asɛm a ɛhia ntɛm: di kan frɛ mmoa.", kus: "Bu'ol sɔŋa tɔ'ɔ!" },
    callAmb: { en: "Call ambulance", tw: "Frɛ ambulance", kus: "Bu'ol ambulance" },
    callHosp: { en: "Call hospital", tw: "Frɛ ayaresabea", kus: "Bu'ol asibiti" },
    disclaimer: { en: "First aid only. It does not replace a doctor or nurse." }
  };
  window.FirstAid = { ICONS, CARDS, FOR_ALERT, LINES, icon, face, list: () => Object.values(CARDS) };
})();

/* ===========================================================
   CONDITION TEMPLATES (set by the hospital).
   Picking a template at enrolment fills in default thresholds,
   monitoring period, first-aid cards, warning signs and home-care
   instructions. Clinicians can change everything per patient.
   ⚠ DEMO VALUES – thresholds and instructions must be set and
   approved by the hospital's clinicians before real use.
   =========================================================== */
window.CONDITIONS = {
  post_surgery: { label: "Post-surgery (general)", icon: "bandage", days: 30, risk: 1,
    thresholds: { temp: { high: 37.8, critHigh: 38.5 }, hr: { high: 105, critHigh: 125 } },
    cards: ["bleeding", "fever", "fall", "breathing", "collapse", "cpr"],
    warningSigns: ["Wound red, hot, swollen, smelly, pus or opening", "Fever 38 °C or more", "Severe or worsening pain", "Bleeding that will not stop", "Calf pain or swelling, or sudden breathlessness"],
    wound: "Keep the wound clean and dry. Change the dressing only as shown by the nurse. Do not apply herbs or creams.",
    activity: "Short walks several times a day. No heavy lifting (over 5 kg) for 6 weeks.",
    diet: "Eat protein (eggs, fish, beans) and drink plenty of water." },
  heart_failure: { label: "Heart failure", icon: "heart", days: 30, risk: 2,
    thresholds: { hr: { low: 50, high: 100, critLow: 40, critHigh: 125 }, spo2: { low: 93, critLow: 90 } },
    cards: ["chest_pain", "breathing", "collapse", "cpr", "fall"],
    warningSigns: ["Weight up more than 2 kg in 3 days", "More swelling of legs or belly", "Breathless lying flat or at night", "Chest pain", "Dizziness or fainting"],
    wound: "No wound.", activity: "Rest when tired. Short walks. Sleep with head raised if breathless.",
    diet: "Low salt. Limit fluids as the doctor advised. Weigh every morning." },
  stroke: { label: "Stroke", icon: "face_droop", days: 90, risk: 2,
    thresholds: { bpSys: { high: 140, critHigh: 180, low: 100 } },
    cards: ["stroke", "fall", "choking", "seizure", "collapse", "cpr"],
    warningSigns: ["New face, arm or leg weakness", "New trouble speaking or seeing", "Coughing or choking when eating", "Severe headache", "Fits (seizure)"],
    wound: "No wound.", activity: "Do the physiotherapy exercises daily. Walk with help or a stick. Prevent falls (clear floors, good light).",
    diet: "Soft food if swallowing is hard. Sit upright to eat. Low salt." },
  diabetes: { label: "Diabetes", icon: "juice", days: 30, risk: 1,
    thresholds: {},
    cards: ["low_sugar", "collapse", "bleeding", "fever", "fall", "cpr"],
    warningSigns: ["Shaky, sweaty or confused (low sugar)", "Very thirsty, passing much urine, drowsy (high sugar)", "Foot wound, redness or smell", "Fever", "Vomiting and cannot eat"],
    wound: "Check the feet every day. Keep any foot wound clean and covered.", activity: "Daily walk. Wear shoes at all times.",
    diet: "Regular meals – do not skip. Less sugar and sweet drinks." },
  hypertension: { label: "High blood pressure", icon: "heart", days: 30, risk: 1,
    thresholds: { bpSys: { high: 150, critHigh: 180, low: 95 } },
    cards: ["stroke", "chest_pain", "collapse", "cpr"],
    warningSigns: ["Severe headache", "Blurred vision", "Chest pain", "Face, arm or leg weakness", "Fainting"],
    wound: "No wound.", activity: "Daily walk. Rest well.", diet: "Low salt, more fruit and vegetables. No alcohol." },
  copd: { label: "COPD / chronic lung disease", icon: "lungs", days: 30, risk: 2,
    thresholds: { spo2: { low: 91, critLow: 88 }, hr: { high: 110, critHigh: 130 } },
    cards: ["breathing", "fever", "collapse", "cpr", "fall"],
    warningSigns: ["More breathless than usual", "Blue or grey lips", "Change in phlegm colour or fever", "Drowsy or confused", "Inhaler not helping"],
    wound: "No wound.", activity: "Pace activities. Breathing exercises. No smoke or cooking smoke indoors.",
    diet: "Small frequent meals. Drink water." },
  post_delivery: { label: "Post-delivery (mother)", icon: "drop", days: 42, risk: 1,
    thresholds: { bpSys: { high: 140, critHigh: 160, low: 90 }, temp: { high: 37.8, critHigh: 38.5 }, hr: { high: 110, critHigh: 130 } },
    cards: ["bleeding", "fever", "seizure", "collapse", "stroke", "cpr"],
    warningSigns: ["Heavy bleeding (soaking a pad in 1 hour)", "Severe headache or blurred vision", "Fits (seizure)", "Fever or smelly discharge", "Calf pain or breathlessness"],
    wound: "C-section wound: keep clean and dry; report redness or pus.", activity: "Rest, short walks. No heavy lifting for 6 weeks.",
    diet: "Eat well and drink plenty of water, especially when breastfeeding." }
};

/* ===========================================================
   Voice / alert phrases in local dialects.
   Each key has text per language and a pre-recorded audio file
   in /audio/<lang>/<key>.mp3. If a file is missing, the browser's
   speech synthesis reads the text instead.
   To add a language (e.g. Ga "gaa", Ewe "ee"): add a text entry for each
   key, record/generate audio/<lang>/<key>.mp3, and add it to LANGUAGES.
   =========================================================== */
window.LANGUAGES = { tw: "Twi (Akan)", kus: "Kusaal (Kusaasi)", en: "English" };

/* ⚠️ NATIVE-SPEAKER CHECK NEEDED
   The Twi (tw) and especially the Kusaal (kus) sentences below are DRAFTS written
   without a native speaker. Kusaal drafts were built from words in the GILLBT
   Kusaal–English dictionary and the grammar is a best guess. Before real use,
   have a native speaker correct each sentence and, ideally, RECORD it:
   save the recording as audio/<lang>/<key>.mp3 (e.g. audio/kus/fall.mp3) –
   a recorded file always wins over generated speech.
   Current audio: tw + kus = machine-generated (Meta MMS TTS, CC-BY-NC, demo only),
   en = machine-generated. Missing file -> browser speechSynthesis reads the text. */

/* Keys added in v2 (post-discharge): appointment, checkin_due, checkin_alert, not_worn, device_offline.
   Older keys say "Grandparent"/"Nana" – fine for elderly patients; record neutral versions for younger patients. */
window.PHRASES = {
  med_reminder: {
    icon: "💊", color: "blue",
    tw: "Nana, ɛberɛ aso sɛ wonom wo nnuro. Mesrɛ wo, nom wo nnuro seesei.",
    kus: "Yaab, tiim nuub saŋa paae. Nu fu tiim nannanna.",  // DRAFT – verify with native speaker
    en: "Grandparent, it is time to take your medicine. Please take your medicine now."
  },
  med_taken: {
    icon: "✅", color: "green",
    tw: "Ayekoo! Nana anom ne nnuro.",
    kus: "Barika! Yaab nu o tiim.",  // DRAFT – verify with native speaker
    en: "Well done! The medicine has been taken."
  },
  missed_dose: {
    icon: "💊❌", color: "amber",
    tw: "Kɔkɔbɔ! Nana nnomee ne nnuro. Mesrɛ wo, kɔhwɛ no ntɛm.",
    kus: "Yaab pu nu o tiim. Kenn gos o tɔ'ɔ!",  // DRAFT – verify with native speaker
    en: "Warning! The medicine was not taken. Please go and check on them quickly."
  },
  emergency: {
    icon: "🚨", color: "red",
    tw: "Asɛm asi! Nana hia mmoa ntɛm ara. Mesrɛ wo, kɔ ne nkyɛn seesei.",
    kus: "Yaab bɔɔd sɔŋa nannanna! Kenn o kpi'el tɔ'ɔ!",  // DRAFT – verify with native speaker
    en: "Emergency! Grandparent needs help right now. Please go to them immediately."
  },
  fall: {
    icon: "🧓⬇️", color: "red",
    tw: "Nana ahwe fam! Mesrɛ wo, kɔ ne nkyɛn ntɛm ara.",
    kus: "Yaab li tɛŋin! Kenn o kpi'el tɔ'ɔ!",  // DRAFT – verify with native speaker
    en: "Grandparent has fallen down! Please go to them immediately."
  },
  sos: {
    icon: "🆘", color: "red",
    tw: "Nana resu afrɛ mmoa! Kɔ ne nkyɛn ntɛm ara.",
    kus: "Yaab bu'oli sɔŋa! Kenn o kpi'el tɔ'ɔ!",  // DRAFT – verify with native speaker
    en: "Grandparent pressed the help button! Go to them immediately."
  },
  high_hr: {
    icon: "❤️", color: "red",
    tw: "Nana akoma rebɔ ntɛmntɛm dodo. Mesrɛ wo, kɔhwɛ no ntɛm.",
    kus: "Yaab nyoor tuodi tɔ'ɔ dabiem. Kenn gos o tɔ'ɔ!",  // DRAFT – verify with native speaker
    en: "Grandparent's heart is beating too fast. Please check on them quickly."
  },
  low_hr: {
    icon: "❤️", color: "red",
    tw: "Nana akoma rebɔ brɛoo dodo. Mesrɛ wo, frɛ dɔkota.",
    kus: "Yaab nyoor tuodi bɛɛla. Bu'ol dɔgita.",  // DRAFT – verify with native speaker
    en: "Grandparent's heart is beating too slowly. Please call the doctor."
  },
  low_spo2: {
    icon: "🫁", color: "red",
    tw: "Nana nnya mframa yie. Mesrɛ wo, frɛ dɔkota ntɛm.",
    kus: "Yaab pu nyɛt vʋʋr sʋŋa. Bu'ol dɔgita tɔ'ɔ!",  // DRAFT – verify with native speaker
    en: "Grandparent is not getting enough air. Please call the doctor quickly."
  },
  fever: {
    icon: "🌡️", color: "amber",
    tw: "Nana ho ayɛ hyew. Mesrɛ wo, kɔhwɛ no.",
    kus: "Yaab mɔr niŋtuulum. Kenn gos o.",  // DRAFT – verify with native speaker
    en: "Grandparent has a fever. Please check on them."
  },
  high_bp: {
    icon: "🩸", color: "amber",
    tw: "Nana mogya mmirika no akɔ soro. Mesrɛ wo, kɔhwɛ no.",
    kus: "Yaab ziim zuoya. Kenn gos o.",  // DRAFT – verify with native speaker
    en: "Grandparent's blood pressure is high. Please check on them."
  },
  geofence: {
    icon: "📍🚶", color: "amber",
    tw: "Nana afiri fie hɔ. Mesrɛ wo, kɔhwɛ baabi a ɔwɔ.",
    kus: "Yaab yi o yir. Kenn gos o zii.",  // DRAFT – verify with native speaker
    en: "Grandparent has left home. Please check where they are."
  },
  low_battery: {
    icon: "🔋", color: "amber",
    tw: "Nana nsa so dɔnhwerɛ no tumi resa. Mesrɛ wo, fa hyɛ chaja.",
    kus: "Saŋa nuudaug la pɔŋ ka'. Ke li chaaji.",  // DRAFT – verify with native speaker
    en: "The watch battery is low. Please charge it."
  },
  all_ok: {
    icon: "😊", color: "green",
    tw: "Nana ho yɛ. Biribiara kɔ yie.",
    kus: "Yaab mɔr laafi. Siakim.",  // DRAFT – verify with native speaker
    en: "Grandparent is well. Everything is fine."
  },
  doctor_coming: {
    icon: "👩‍⚕️", color: "green",
    tw: "Dɔkota anaa nɛɛse no reba. Mma wo koma ntu.",
    kus: "Dɔgita kenna. Da yɛ'ɛs.",  // DRAFT – verify with native speaker
    en: "The doctor or nurse is coming. Do not worry."
  },
  appointment: {
    icon: "📅", color: "blue",
    tw: "Nkaeɛ: ayaresabea nhyiamu bi reba. Mesrɛ wo, fa ayarefoɔ no kɔ ayaresabea hɔ ntɛm.",  // DRAFT
    kus: "Tiak: asibiti daar paae. Kenn ni ban'ad la asibiti.",  // DRAFT – verify with native speaker
    en: "Reminder: there is a hospital appointment. Please take the patient to the hospital on time."
  },
  checkin_due: {
    icon: "📝", color: "blue",
    tw: "Mesrɛ wo, yɛ ɛnnɛ nhwehwɛmu no. Mia mfoni no so na ka sɛnea ayarefoɔ no te kyerɛ ayaresabea.",  // DRAFT
    kus: "Ti'is asibiti ban'ad la an si'em zina.",  // DRAFT – verify with native speaker
    en: "Please do today's check-in. Tap the pictures to tell the hospital how the patient is."
  },
  checkin_alert: {
    icon: "⚠️", color: "red",
    tw: "Wo mmuaeɛ no ma yɛn ho dwiriw. Yɛaka akyerɛ ayaresabea. Di mmoa a edi kan no akyi na frɛ ayaresabea.",  // DRAFT
    kus: "Asibiti wum la. Bu'ol asibiti tɔ'ɔ!",  // DRAFT – verify with native speaker
    en: "Your answers are worrying. The hospital has been told. Follow the first aid steps and call the hospital."
  },
  not_worn: {
    icon: "⌚❌", color: "amber",
    tw: "Wɔnhyɛ dɔnhwerɛ no. Mesrɛ wo, fa dɔnhwerɛ no hyɛ ayarefoɔ no nsa.",  // DRAFT
    kus: "Ban'ad pu lɛb saŋa nuudaug. Lɛb li o nu'ug.",  // DRAFT – verify with native speaker
    en: "The watch is not being worn. Please put the watch back on the patient's wrist."
  },
  device_offline: {
    icon: "📵", color: "amber",
    tw: "Dɔnhwerɛ no mfa nsɛm mmrɛ. Mesrɛ wo, hwɛ sɛ ɛwɔ tumi na ɛso.",  // DRAFT
    kus: "Saŋa nuudaug pu tʋm. Gos ka li mɔr chaaji.",  // DRAFT – verify with native speaker
    en: "The watch is not sending data. Please check that it is charged and switched on."
  }
};

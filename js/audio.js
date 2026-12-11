/* ===========================================================
   Sound: distinctive alarm tones (Web Audio) + voice messages.
   Voice order: audio/<lang>/<key>.mp3  ->  browser speechSynthesis.
   =========================================================== */
(function () {
  let ctx = null, stopFlag = false, current = null;
  const ensure = () => { if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === "suspended") ctx.resume(); return ctx; };

  function tone(freq, start, dur, type, vol) {
    const c = ensure(); const o = c.createOscillator(), g = c.createGain();
    o.type = type || "square"; o.frequency.setValueAtTime(freq, c.currentTime + start);
    g.gain.setValueAtTime(0.0001, c.currentTime + start);
    g.gain.exponentialRampToValueAtTime(vol || 0.25, c.currentTime + start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
    o.connect(g).connect(c.destination); o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.05);
  }
  // Each alert type has its own sound so it can be recognised without reading.
  const PATTERNS = {
    // RED emergency: rising/falling siren (2.4 s)
    red: () => { const c = ensure(); const o = c.createOscillator(), g = c.createGain(); o.type = "sawtooth";
      const t = c.currentTime; for (let i = 0; i < 4; i++) { o.frequency.setValueAtTime(650, t + i * 0.6); o.frequency.linearRampToValueAtTime(1250, t + i * 0.6 + 0.3); o.frequency.linearRampToValueAtTime(650, t + i * 0.6 + 0.6); }
      g.gain.setValueAtTime(0.22, t); g.gain.setValueAtTime(0.22, t + 2.35); g.gain.linearRampToValueAtTime(0.0001, t + 2.4);
      o.connect(g).connect(c.destination); o.start(t); o.stop(t + 2.45); return 2500; },
    // AMBER warning: two-tone "beep-boop" x3 (1.8 s)
    amber: () => { for (let i = 0; i < 3; i++) { tone(880, i * 0.6, 0.25, "square", 0.2); tone(587, i * 0.6 + 0.28, 0.25, "square", 0.2); } return 1900; },
    // Medication: gentle 3-note chime (1.2 s)
    med: () => { tone(784, 0, 0.5, "sine", 0.35); tone(988, 0.3, 0.5, "sine", 0.35); tone(1319, 0.6, 0.7, "sine", 0.35); return 1400; },
    // Good news: two soft rising notes
    green: () => { tone(660, 0, 0.25, "sine", 0.3); tone(990, 0.22, 0.4, "sine", 0.3); return 700; }
  };

  const wait = (ms) => new Promise(r => setTimeout(r, ms));

  function playFile(url) {
    return new Promise((resolve, reject) => {
      const a = new Audio(url); current = a;
      a.onended = () => resolve(true); a.onerror = () => reject(new Error("missing " + url));
      a.play().catch(reject);
    });
  }
  function speak(text, lang) {
    return new Promise(resolve => {
      if (!("speechSynthesis" in window)) return resolve(false);
      const u = new SpeechSynthesisUtterance(text);
      // No Twi/Kusaal browser voices exist; use an African-English voice if available, otherwise default.
      const voices = speechSynthesis.getVoices();
      const v = lang === "en" ? (voices.find(v => /en-(GH|NG|KE|ZA)/i.test(v.lang)) || voices.find(v => /^en/i.test(v.lang))) : (voices.find(v => /en-(GH|NG)/i.test(v.lang)) || null);
      if (v) u.voice = v; u.rate = 0.85; u.onend = () => resolve(true); u.onerror = () => resolve(false);
      speechSynthesis.speak(u); setTimeout(() => resolve(false), 15000);
    });
  }

  const Sound = {
    unlocked: false,
    unlock() { try { ensure(); tone(1, 0, 0.01, "sine", 0.0002); this.unlocked = true; } catch (e) {} },
    get ctxState() { return ctx ? ctx.state : "none"; },
    alarm(kind) { try { return PATTERNS[kind] ? PATTERNS[kind]() : PATTERNS.amber(); } catch (e) { return 0; } },
    async voice(key, lang) {
      const ph = window.PHRASES[key]; if (!ph) return;
      lang = lang || "tw"; const text = ph[lang] || ph.en;
      try { await playFile(`audio/${lang}/${key}.mp3`); return "file"; }
      catch (e) { await speak(text, lang); return "tts"; }
    },
    // Alarm tone + voice message, repeated `times` (stops when Sound.stop() is called)
    async announce(key, lang, kind, times) {
      stopFlag = false; times = times || 1;
      for (let i = 0; i < times && !stopFlag; i++) {
        const ms = this.alarm(kind || window.PHRASES[key]?.color || "amber"); await wait(ms + 150);
        if (stopFlag) break; await this.voice(key, lang); if (i < times - 1) await wait(1500);
      }
    },
    say(text, lang) { return speak(text, lang || "en"); },
    stop() { stopFlag = true; if (current) { try { current.pause(); } catch (e) {} } if ("speechSynthesis" in window) speechSynthesis.cancel(); }
  };
  window.Sound = Sound;
  if ("speechSynthesis" in window) speechSynthesis.getVoices();
})();

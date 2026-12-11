/* ===========================================================
   SMS module (pluggable). mode "simulate" = NO real SMS is sent,
   the message is only written to the SMS Outbox.
   Providers: Arkesel, Hubtel (Ghana), Twilio (international).
   ⚠ For production, call these APIs from a SERVER (so API keys stay
   secret and CORS is not an issue). The browser calls below are
   reference implementations of each provider's HTTP API.
   =========================================================== */
(function () {
  const intl = (n) => { n = String(n).replace(/\s|-/g, ""); if (n.startsWith("+")) return n; if (n.startsWith("0")) return "+233" + n.slice(1); if (n.startsWith("233")) return "+" + n; return n; };

  const PROVIDERS = {
    arkesel: async (cfg, to, msg) => {
      const r = await fetch("https://sms.arkesel.com/api/v2/sms/send", { method: "POST",
        headers: { "api-key": cfg.arkesel.apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({ sender: cfg.senderId, message: msg, recipients: [intl(to).replace("+", "")] }) });
      return r.ok;
    },
    hubtel: async (cfg, to, msg) => {
      const q = new URLSearchParams({ clientid: cfg.hubtel.clientId, clientsecret: cfg.hubtel.clientSecret, from: cfg.senderId, to: intl(to), content: msg });
      const r = await fetch("https://smsc.hubtel.com/v1/messages/send?" + q.toString()); return r.ok;
    },
    twilio: async (cfg, to, msg) => {
      const t = cfg.twilio; const body = new URLSearchParams({ To: intl(to), From: t.fromNumber, Body: msg });
      const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${t.accountSid}/Messages.json`, { method: "POST",
        headers: { Authorization: "Basic " + btoa(t.accountSid + ":" + t.authToken), "Content-Type": "application/x-www-form-urlencoded" }, body });
      return r.ok;
    }
  };

  window.SMS = {
    providers: Object.keys(PROVIDERS),
    async send(to, message, meta) {
      const cfg = Store.getSettings().sms;
      const rec = { to, toIntl: intl(to), message, provider: cfg.provider, mode: cfg.mode, meta: meta || {} };
      if (cfg.mode !== "live") { Store.addSms(Object.assign(rec, { status: "SIMULATED" })); return true; }
      try { const ok = await PROVIDERS[cfg.provider](cfg, to, message); Store.addSms(Object.assign(rec, { status: ok ? "SENT" : "FAILED" })); return ok; }
      catch (e) { Store.addSms(Object.assign(rec, { status: "FAILED", error: String(e.message || e) })); return false; }
    }
  };
})();

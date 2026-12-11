"""Generate voice files audio/<lang>/<key>.mp3 from js/phrases.js using Meta MMS-TTS
(facebook/mms-tts-aka for Twi/Akan, mms-tts-kus for Kusaal, mms-tts-eng for English).
Model licence: CC-BY-NC 4.0 (demo / non-commercial). Replace with native-speaker recordings for real use.
Usage: python tools/make_audio.py [lang ...]   (existing files are skipped; set FORCE=1 to regenerate)"""
import json, re, subprocess, sys, os, torch, scipy.io.wavfile
from transformers import VitsModel, AutoTokenizer
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
js = open(os.path.join(root, "js/phrases.js"), encoding="utf8").read()
src = js[js.index("window.PHRASES"):]
node = "global.window={};" + src + ";console.log(JSON.stringify(window.PHRASES))"
phr = json.loads(subprocess.check_output(["node", "-e", node]))
models = {"tw": "facebook/mms-tts-aka", "kus": "facebook/mms-tts-kus", "en": "facebook/mms-tts-eng"}
langs = sys.argv[1:] or list(models)
for lang in langs:
    tok = AutoTokenizer.from_pretrained(models[lang]); model = VitsModel.from_pretrained(models[lang])
    os.makedirs(os.path.join(root, "audio", lang), exist_ok=True)
    for key, p in phr.items():
        text = p.get(lang)
        if os.path.exists(os.path.join(root, "audio", lang, key + ".mp3")) and not os.environ.get("FORCE"): continue
        if not text: continue
        t = text.lower().replace("’", "'")
        if lang == "kus":  # MMS Kusaal vocab has no ɛ/ɔ/ʋ – map to nearest letters
            t = t.replace("ɛ", "e").replace("ɔ", "o").replace("ʋ", "u").replace("ɩ", "i")
        t = re.sub(r"[.,!?;:]+", " ", t)
        t = re.sub(r"\s+", " ", t).strip()
        torch.manual_seed(7)
        inp = tok(t, return_tensors="pt")
        if inp["input_ids"].shape[1] == 0: print("EMPTY", lang, key); continue
        with torch.no_grad(): wav = model(**inp).waveform[0].numpy()
        tmp = f"/tmp/{lang}_{key}.wav"; scipy.io.wavfile.write(tmp, model.config.sampling_rate, wav)
        out = os.path.join(root, "audio", lang, key + ".mp3")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", tmp, "-af", "loudnorm=I=-14", "-ar", "22050", "-b:a", "48k", out], check=True)
        print("ok", lang, key)

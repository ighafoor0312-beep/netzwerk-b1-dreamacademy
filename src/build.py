"""Bundle chapter JSON + global JSON + audio offsets into data/*.js for the app, and copy the engine."""
import glob, json, os, re, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "src")
DATA = os.path.join(ROOT, "data")
os.makedirs(DATA, exist_ok=True)
idx = json.load(open(f"{SRC}/build/audio-index.json")) if os.path.exists(f"{SRC}/build/audio-index.json") else {}

def dump(o):
    return json.dumps(o, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")

manifest = []
for p in sorted(glob.glob(f"{SRC}/chapters/k*.json"), key=lambda p: int(re.findall(r"k(\d+)", p)[0])):
    d = json.load(open(p, encoding="utf-8"))
    n = d["n"]
    d["audio"] = {k: idx.get(f"k{n}-{k}") for k in "vegpdsrq"}
    d["tracks"] = [L["id"] for L in d["listen"] if idx.get(f"k{n}-{L['id']}")]
    open(f"{DATA}/k{n}.js", "w", encoding="utf-8").write(f"NW.add({dump(d)});\n")
    manifest.append({"n": n, "title": d["title"], "titleEn": d["titleEn"], "titleFa": d["titleFa"],
                     "words": len(d["vocab"]), "ex": len(d["exercises"]), "audio": all(v for k, v in d["audio"].items() if k in "vegpds")})
g = json.load(open(f"{SRC}/global.json", encoding="utf-8"))
g["audio"] = {k: idx.get(f"g-{k}") for k in ("pairs", "lab", "fa")}
cfg = json.load(open(f"{SRC}/config.json", encoding="utf-8")) if os.path.exists(f"{SRC}/config.json") else {}
open(f"{DATA}/global.js", "w", encoding="utf-8").write(f"NW.global={dump(g)};\nNW.list={dump(manifest)};\nNW.cfg={dump(cfg)};\n")
import hashlib
ver = hashlib.sha1(b"".join(open(f, "rb").read() for f in sorted(glob.glob(f"{DATA}/*.js")) + [f"{SRC}/app.html"])).hexdigest()[:10]
open(f"{DATA}/global.js", "a", encoding="utf-8").write(f"NW.ver={json.dumps(ver)};\n")
html = open(f"{SRC}/app.html", encoding="utf-8").read().replace('src="data/global.js"', f'src="data/global.js?v={ver}"')
if cfg.get("cfBeacon"):
    tok = json.dumps({"token": cfg["cfBeacon"], "spa": True})
    html = html.replace("</body>", f"<script defer src=\"https://static.cloudflareinsights.com/beacon.min.js\" data-cf-beacon='{tok}'></script>\n</body>", 1)
open(f"{ROOT}/classic.html", "w", encoding="utf-8").write(html)
print("chapters:", [m["n"] for m in manifest], "audio ok:", [m["n"] for m in manifest if m["audio"]])

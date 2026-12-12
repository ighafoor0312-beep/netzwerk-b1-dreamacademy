"""Validate chapter JSON files against SCHEMA.md. Usage: python3 validate.py src/chapters/k2.json [...]"""
import json, re, sys

TAGS = set("wortschatz artikel lesen hoeren schreiben sprechen verbpos konnektor modal praeteritum perfekt plusquamperfekt zu-inf wortbildung relativ konjunktiv2 passiv adjektiv praeposition pronomen futur n-dekl komparativ partizip reflexiv temporal final kausal indirekt other".split())
SECS = {"Wortschatz", "Grammatik", "Lesen", "Hören", "Schreiben", "Sprechen", "Wortbildung"}
VOICES = {"T", "C", "I", "J"}

def check(path):
    err = []
    E = err.append
    try:
        d = json.load(open(path, encoding="utf-8"))
    except Exception as e:
        return [f"JSON parse error: {e}"]
    for k in ["n", "title", "titleEn", "titleFa", "kb", "ub", "topics", "cando", "cats", "vocab", "families", "grammar", "redemittel", "exercises", "listen", "pron", "dict", "writing", "speaking", "contrast"]:
        if k not in d: E(f"missing key {k}")
    if err: return err
    cats = {c[0] for c in d["cats"]}
    if any(len(c) != 4 for c in d["cats"]): E("cats entries must have 4 fields")
    if len(d["vocab"]) < 60: E(f"only {len(d['vocab'])} vocab entries (expected all Lernwortschatz entries, usually 90+)")
    seen = set()
    for i, v in enumerate(d["vocab"]):
        if len(v) != 8: E(f"vocab[{i}] needs 8 fields: {v}"); continue
        if v[0] not in cats: E(f"vocab[{i}] unknown cat {v[0]}")
        if not all(isinstance(x, str) for x in v): E(f"vocab[{i}] non-string")
        if any(not v[j].strip() for j in (1, 3, 4, 5, 6, 7)): E(f"vocab[{i}] empty field: {v[1]}")
        if v[1] in seen: E(f"duplicate vocab {v[1]}")
        seen.add(v[1])
        if re.match(r"^(der|die|das) ", v[1]) and not v[2]: E(f"vocab[{i}] noun without plural/Sg. info: {v[1]}")
    for f in d["families"]:
        if not f.get("c") or len(f.get("w", [])) < 3: E(f"family bad: {f}")
    for g in d["grammar"]:
        for k in ["id", "tag", "title", "en", "fa", "examples", "tip", "tipFa"]:
            if k not in g: E(f"grammar {g.get('id')} missing {k}")
        if g.get("tag") not in TAGS: E(f"grammar {g.get('id')} bad tag {g.get('tag')}")
        for x in g.get("examples", []):
            if len(x) != 3 or "*" not in x[0]: E(f"grammar {g.get('id')} example needs 3 fields and *verb*: {x}")
        t = g.get("table")
        if t and any(len(r) != len(t["head"]) for r in t["rows"]): E(f"grammar {g['id']} table row length mismatch")
    ids = set()
    for e in d["exercises"]:
        eid = e.get("id")
        if eid in ids: E(f"dup exercise id {eid}")
        ids.add(eid)
        for k in ["id", "ub", "sec", "tag", "t", "h", "en", "fa", "rule", "ruleFa", "type"]:
            if k not in e: E(f"exercise {eid} missing {k}")
        if e.get("sec") not in SECS: E(f"exercise {eid} bad sec {e.get('sec')}")
        if e.get("tag") not in TAGS: E(f"exercise {eid} bad tag {e.get('tag')}")
        ty = e.get("type")
        if ty == "gap":
            n = len(re.findall(r"\{[^}]+\}", e.get("text", "")))
            if n < 4: E(f"exercise {eid} gap needs >=4 {{}} gaps, has {n}")
            if re.search(r"\[[^\]]*\*", e.get("text", "")): E(f"exercise {eid} gap text contains choice syntax")
        elif ty == "choice":
            groups = re.findall(r"\[([^\]]+)\]", e.get("text", ""))
            if len(groups) < 4: E(f"exercise {eid} choice needs >=4 groups")
            for gr in groups:
                opts = gr.split("|")
                if len(opts) < 2 or not any(o.endswith("*") for o in opts): E(f"exercise {eid} choice group bad: [{gr}]")
        elif ty == "match":
            p = e.get("pairs", [])
            if len(p) < 4 or any(len(x) != 2 for x in p): E(f"exercise {eid} match pairs bad")
            rights = [x[1] for x in p] + e.get("extra", [])
            if len(set(rights)) != len(rights): E(f"exercise {eid} match right sides must be unique")
        elif ty == "order":
            if len(e.get("items", [])) < 4: E(f"exercise {eid} order needs >=4 items")
        elif ty == "build":
            for it in e.get("items", []):
                if len(it) != 2 or re.search(r"[,.!?]", it[1]): E(f"exercise {eid} build answer must have no punctuation: {it}")
        else:
            E(f"exercise {eid} bad type {ty}")
    if len(d["exercises"]) < 10: E(f"only {len(d['exercises'])} exercises (need 12–14)")
    for L in d["listen"]:
        for k in ["id", "title", "sub", "lines"]:
            if k not in L: E(f"listen {L.get('id')} missing {k}")
        for ln in L.get("lines", []):
            if len(ln) != 2 or ln[0] not in VOICES: E(f"listen {L.get('id')} bad line {ln}")
        if "q" in L:
            for q in L["q"]:
                if len(q) != 3 or not (0 <= q[2] < len(q[1])): E(f"listen {L['id']} bad q {q}")
        elif "statements" in L:
            if len(L["statements"]) != 6 or len(L.get("key", [])) != len(L["lines"]): E(f"listen {L['id']} statements need 6 and key per line")
        else:
            E(f"listen {L.get('id')} needs q or statements")
    p = d["pron"]
    for k in ["title", "en", "fa", "opts", "items"]:
        if k not in p: E(f"pron missing {k}")
    for it in p.get("items", []):
        if len(it) != 2 or it[1] not in p.get("opts", []): E(f"pron item answer not in opts: {it}")
    if len(d["dict"]) < 5: E("dict needs 6")
    w = d["writing"]
    for k in ["task", "en", "fa", "min", "max", "model", "checks"]:
        if k not in w: E(f"writing missing {k}")
    for c in w.get("checks", []):
        try:
            rx = re.compile(c[1], re.I)
            if not rx.search(w.get("model", "")): E(f"writing check not satisfied by model text: {c}")
        except Exception as ex:
            E(f"writing regex error {c}: {ex}")
    for s in d["speaking"]:
        for k in ["task", "en", "fa", "redemittel", "model"]:
            if k not in s: E(f"speaking missing {k}")
    for c in d["contrast"]:
        for k in ["de", "en", "fa", "note", "noteFa"]:
            if k not in c: E(f"contrast missing {k}")
    return err

ok = True
for p in sys.argv[1:]:
    errs = check(p)
    if errs:
        ok = False
        print(f"✗ {p}: {len(errs)} problem(s)")
        for e in errs[:60]: print("   -", e)
    else:
        d = json.load(open(p, encoding="utf-8"))
        print(f"✓ {p}: {len(d['vocab'])} words, {len(d['grammar'])} grammar, {len(d['exercises'])} exercises, {len(d['listen'])} tracks")
sys.exit(0 if ok else 1)

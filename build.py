#!/usr/bin/env python3
"""Build Field Medicine Handbook.

Validates content (every item must cite a known source; kit links must resolve;
banned terms absent), then inlines CSS, JS and data into one offline index.html.
Outputs: ./index.html (GitHub Pages) and ./www/ (Capacitor webDir).
"""
import json, re, shutil, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VERSION = "1.0.0"
CHECKED = "2026-11-29"
BANNED = [r"\bnamru\b", r"tccc-grade", r"namru-grade"]

def fail(msg):
    print("BUILD FAILED:", msg)
    sys.exit(1)

def main():
    sources = json.loads((ROOT / "content/sources.json").read_text())
    chapters = json.loads((ROOT / "content/chapters.json").read_text())
    kit = json.loads((ROOT / "content/kit.json").read_text())
    src_ids = {s["id"] for s in sources}
    card_ids, items, used = set(), 0, set()
    for ch in chapters:
        for c in ch["cards"]:
            if c["id"] in card_ids:
                fail(f"duplicate card id {c['id']}")
            card_ids.add(c["id"])
            for key in ("look", "call", "steps", "avoid"):
                for text, refs in c[key]:
                    items += 1
                    if not refs:
                        fail(f"{c['id']}.{key}: no source for: {text}")
                    for r in refs:
                        sid = r.split(":")[0]
                        if sid not in src_ids:
                            fail(f"{c['id']}: unknown source {r}")
                        used.add(sid)
    for it in kit:
        for f in it["for"]:
            if f not in card_ids:
                fail(f"kit {it['id']} links missing card {f}")
    unused = src_ids - used
    if unused:
        fail(f"sources never cited: {sorted(unused)}")

    css = (ROOT / "src/app.css").read_text()
    js = (ROOT / "src/app.js").read_text()
    data = json.dumps({"version": VERSION, "checked": CHECKED, "sources": sources,
                       "chapters": chapters, "kit": kit}, ensure_ascii=False, separators=(",", ":"))
    data = data.replace("</", "<\\/")
    html = (ROOT / "src/shell.html").read_text()
    html = html.replace("/*CSS*/", css).replace("/*DATA*/", data).replace("/*JS*/", js)

    low = html.lower()
    for pat in BANNED:
        if re.search(pat, low):
            fail(f"banned term matched: {pat}")
    if "http://" in html or "<script src" in low or "@import" in low:
        fail("external dependency found; app must be fully offline")

    (ROOT / "index.html").write_text(html)
    www = ROOT / "www"
    if www.exists():
        shutil.rmtree(www)
    www.mkdir()
    (www / "index.html").write_text(html)
    for name in ("sw.js", "manifest.webmanifest", "privacy.html"):
        shutil.copy(ROOT / name, www / name)
    shutil.copytree(ROOT / "icons", www / "icons")
    print(f"OK v{VERSION}: {len(chapters)} chapters, {len(card_ids)} cards, {items} cited items, "
          f"{len(sources)} sources, {len(kit)} kit items, {len(html)//1024} KB")

if __name__ == "__main__":
    main()

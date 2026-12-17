#!/usr/bin/env python3
"""data/issues.json → data/issues.js

The newspaper page reads its data from `window.KIDS_NEWS_DATA` (data/issues.js).
A mini-app cannot fetch its own JSON file, so the same data is also shipped as a
plain script the page can load offline. Run this after editing issues.json:

    python3 build_data.py
"""
import json
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
SRC = HERE / "data" / "issues.json"
DST = HERE / "data" / "issues.js"

with SRC.open(encoding="utf-8") as f:
    data = json.load(f)

header = (
    "/* 하루 한 장 키즈 신문 — data/issues.json을 그대로 담은 사본입니다. "
    "(미니앱은 이 파일을 읽습니다) */\n"
)
with DST.open("w", encoding="utf-8") as f:
    f.write(header)
    f.write("window.KIDS_NEWS_DATA = ")
    f.write(json.dumps(data, ensure_ascii=False, indent=1))
    f.write(";\n")

print(f"wrote {DST.relative_to(HERE)} ({DST.stat().st_size / 1024:.1f} KB), "
      f"{len(data.get('issues', []))} issue(s)")

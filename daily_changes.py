"""Record dated, per-posting changes. Unchanged repeat checks leave the day's entries intact."""
from difflib import SequenceMatcher
from datetime import datetime
import re
from zoneinfo import ZoneInfo

LABELS = {
    "title":"職名", "team":"部門", "place":"勤務地", "also":"その他の勤務地", "work":"仕事内容",
    "must":"応募条件", "plus":"歓迎条件", "experience":"経験年数・レベル", "elig":"応募対象", "pay":"給与・報酬"
}
def day_key(stamp):
    return datetime.fromisoformat(stamp).astimezone(ZoneInfo("Asia/Tokyo")).date().isoformat()

def summary(row):
    return {key:row.get(key,"") for key in ("id","title","short","url","team")}

def as_text(value):
    if isinstance(value, list): return "\n".join(str(s) for s in value)
    if isinstance(value, dict): return value.get("text", "")
    return str(value or "")

def diff_text(old, new):
    if not old or not new: return old, new
    def sentences(text):
        return [s.strip() for s in re.split(r"\n+|(?<=[。！？])|(?<=[.!?])\s+(?=[A-Z0-9])", text) if s.strip()]
    a, b = sentences(old), sentences(new)
    left, right = [], []
    for kind, i, j, k, l in SequenceMatcher(None,a,b,autojunk=False).get_opcodes():
        if kind != "equal":
            left.extend(a[i:j])
            right.extend(b[k:l])
    return "\n".join(left), "\n".join(right)

def field_diff(old, new):
    a, b = old.get("sourceHashes", {}), new["sourceHashes"]
    if not a: return []
    differences = []
    for key, label in LABELS.items():
        if a.get(key) == b.get(key): continue
        x,y = as_text(old.get(key)), as_text(new.get(key))
        if x == y: continue
        if key in ("work","must","plus","experience"): x, y = diff_text(x,y)
        differences.append({"label":label,"before":x or "記載なし","after":y or "記載なし"})
    if a.get("source_revision") != b.get("source_revision"):
        # Keep source-only changes identifiable even when fields were summarized.
        x,y = diff_text(as_text(old.get("_terms")), as_text(new.get("_terms")))
        if (x or y) and not differences:
            differences.append({"label":"募集要項の原文","before":x or "記載なし","after":y or "記載なし"})
    return differences

def record(days, company, before, after, state, stamp, baseline):
    date = day_key(stamp)
    if not days or days[0]["date"] != date:
        days.insert(0,{"date":date,"start":not days,"companies":{}})
        del days[90:]
    entry = days[0]["companies"].setdefault(company,{"added":[],"closed":[],"changed":[]})
    entry.update(state=state["state"],checked=state.get("checked",""))
    if state["state"] == "ok" and not baseline:
        old,new = ({j["id"]:j for j in rows} for rows in (before,after))
        def add(key,obj):
            existing = next((v for v in entry[key] if v["id"]==obj["id"]),None)
            if existing is None:
                entry[key].append(obj)
            elif key=="changed":
                merged = {x["label"]:x for x in existing["fields"]}
                for x in obj["fields"]:
                    if x["label"] in merged: merged[x["label"]]["after"] = x["after"]
                    else: merged[x["label"]]=x
                existing.update(obj,fields=list(merged.values()))
        for row in after:
            if row["id"] not in old:
                add("added",summary(row))
            else:
                fields=field_diff(old[row["id"]],row)
                if fields: add("changed",{**summary(row),"fields":fields})
        for row in before:
            if row["id"] not in new: add("closed",summary(row))
    for name in ("added","closed","changed"):
        state[name] = len(entry[name])

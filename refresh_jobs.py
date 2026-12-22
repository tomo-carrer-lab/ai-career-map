"""Refresh each complete official Japan feed independently before publishing Pages."""
import gzip
import hashlib
import json
import os
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

import feed_anthropic
import feed_google
import feed_meta
import intelligence
import feed_openai
from translate_jobs import translate
from daily_changes import record, day_key

FEEDS = {"openai": feed_openai.collect, "anthropic": feed_anthropic.collect, "google": feed_google.collect}
GROUPS = {"sales": "営業・パートナー", "solutions": "技術導入・顧客支援", "admin": "事務・人事・法務",
          "product": "プロダクト・マーケ", "research": "研究・データ分析", "engineering": "開発・インフラ", "strategy": "事業企画・運営"}
HOSTS = {"meta": {"www.metacareers.com"}, "google": {"www.google.com", "careers.google.com"}, "openai": {"openai.com", "jobs.ashbyhq.com"},
         "anthropic": {"job-boards.greenhouse.io", "boards.greenhouse.io", "www.anthropic.com", "anthropic.com"}}
FIELDS = ("title", "team", "place", "work", "must", "plus", "experience", "also", "elig", "pay", "source_revision")
DETAILS = ("work", "must", "plus", "experience", "elig")
BASELINE = "2026-11-30"

def read_js(path, name):
    text = Path(path).read_text().strip()
    prefix = "const " + name + " = "
    if not text.startswith(prefix) or not text.endswith(";"):
        raise ValueError("Unexpected snapshot format: " + path)
    return json.loads(text[len(prefix):-1])

def write_js(path, name, value):
    temp = Path(path + ".tmp")
    temp.write_text("const " + name + " = " + json.dumps(value, ensure_ascii=False, separators=(",", ":")) + ";\n")
    temp.replace(path)

def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:20]

def group_for(title, team):
    for group, pattern in (
        ("admin", r"administrative|executive assistant|recruit|counsel|human resources|legal|accountant|paralegal"),
        ("research", r"research|scientist|economist|data analy|data scien|measurement"),
        ("product", r"product manage|product lead|marketing|growth|creative|designer"),
        ("solutions", r"architect|forward deployed|customer engineer|support|solutions engineer|consultant|customer success|technical account|implementation|deployment|applied ai"),
        ("engineering", r"engineer|developer|data cent[er]+|security|infrastructure|software|technician"),
        ("sales", r"account |sales|partnership|partner|business development|customer solution|market development|client "),
    ):
        if re.search(pattern, title.lower()):
            return group
    if re.search("sales|account", str(team).lower()):
        return "sales"
    return "strategy"

def canonical(url):
    return url.split("?")[0].rstrip("/")

def localized(value):
    if isinstance(value, list):
        return [translate(str(x)) for x in value]
    return translate(str(value))

def merge_company(company, before, incoming, prior, checked, region="jp", translation_budget=20):
    source_ids = [str(j["source_id"]) for j in incoming]
    if any(not i for i in source_ids) or len(source_ids) != len(set(source_ids)):
        raise ValueError("Invalid or duplicate official job IDs")
    if any(urlsplit(j["url"]).scheme != "https" or urlsplit(j["url"]).hostname not in HOSTS[company]
           or not j.get("title") or not j.get("place") for j in incoming):
        raise ValueError("Unrecognized official job link, title or location")
    # Confirm an unusually large removal with a second complete check on a later UTC date.
    if before and len(incoming) < len(before) * 0.5:
        signature = digest(sorted(source_ids))
        if prior.get("pending") != signature or day_key(prior["attempt"]) == day_key(checked):
            return before, {**prior, "pending": signature, "attempt": checked, "state": "confirming"}
    by_source = {j["sourceId"]: j for j in before if "sourceId" in j}
    by_url = {canonical(j["url"]): j for j in before}
    aliases = dict(prior.get("aliases", {}))
    updated, added, rows = 0, 0, []
    for raw in incoming:
        source_id = str(raw["source_id"])
        old = by_source.get(source_id) or by_url.get(canonical(raw["url"]))
        if not old and company == "google":
            old = next((j for j in before if "/"+source_id+"-" in j["url"]), None)
        j = dict(old or {})
        checks = {k: digest(raw.get(k)) for k in FIELDS}
        previous = j.get("sourceHashes")
        dirty = {k for k in FIELDS if not previous or checks[k] != previous.get(k)}
        edited = bool(previous and dirty)
        # Existing curated Japanese summaries were verified on the snapshot's creation date.
        # Adopt their first official fingerprints; always replace live location and compensation.
        use_editorial = old is not None and previous is None
        j.update(company=company, sourceId=source_id, url=raw["url"], title=raw["title"], team=raw.get("team") or "",
                 place=raw["place"], pay=raw.get("pay") or {"status":"unverified","text":"日本勤務の金額は要確認"})
        j["id"] = j.get("id") or aliases.get(source_id) or company + "-j" + digest(source_id)
        aliases[source_id] = j["id"]
        if not use_editorial and ("title" in dirty or "team" in dirty):
            j["group"] = group_for(j["title"], j["team"])
        j["cat"] = GROUPS[j["group"]]
        if raw.get("also"): j["also"] = raw["also"]
        else: j.pop("also", None)
        retry = set(j.get("originalFields", []))
        todo = (set() if use_editorial else dirty) | retry
        translate_now = region == "jp" or translation_budget > 0
        if region == "us" and todo and translate_now:
            translation_budget -= 1
        if not use_editorial and "title" in todo:
            j["short"] = j["title"]
        for field in ("title", *DETAILS):
            if field not in todo: continue
            key = "short" if field == "title" else field
            value = raw.get(field)
            if not value:
                j.pop(key, None)
                retry.discard(field)
                continue
            if not translate_now:
                j[key] = value
                retry.add(field)
                continue
            try:
                j[key] = localized(value)
                retry.discard(field)
            except Exception as exc:
                # Keep the verified original and retry translation at the next run.
                print("Translation fallback:", company, field, type(exc).__name__, file=sys.stderr)
                j[key] = value
                retry.add(field)
        if retry: j["originalFields"] = sorted(retry)
        else: j.pop("originalFields", None)
        if (not use_editorial and bool(todo & set(DETAILS))) or not old:
            j["automaticText"] = True
        if edited: updated += 1
        if not old: added += 1
        if company == "google":
            j["googleRole"] = {"revision": checks["source_revision"], "duties": raw["work"],
                               "minimum": raw["must"], "preferred": raw.get("plus") or []}
        else:
            # Preserve bullet boundaries even when the Japanese text is a summary.
            # "experience" is a second excerpt of these same lines, not another requirement.
            j["criteria"] = {key: raw.get(key) or [] for key in ("must", "plus")}
        j["sourceHashes"] = checks
        j["_terms"] = raw.get("source_text", [])
        rows.append(j)
    rows.sort(key=lambda j:(int(j.get("num") or 999999),j["title"].casefold(),j["sourceId"]))
    for i, j in enumerate(rows, 1):
        j["num"] = str(i).zfill(2)
    active = {j["id"] for j in rows}
    closed = sum(j["id"] not in active for j in before)
    return rows, {"state":"ok","checked":checked,"attempt":checked,"added":added,"closed":closed,
                  "changed":updated,"aliases":aliases}

def merge_meta(before, scan, prior, checked, region):
    seen, details, failures = scan
    # Only replace details actually read. Retain an earlier verified description
    # while the posting remains on Meta's complete sitemap.
    incoming = [rows[region] for rows in details.values() if region in rows]
    rechecked = [job for job in before if job["sourceId"] in details and region in details[job["sourceId"]]]
    rows, state = merge_company("meta", rechecked, incoming, prior, checked, region)
    for job in rows:
        if job["title"].startswith("Network Engineer"):
            job["group"], job["cat"] = "engineering", GROUPS["engineering"]
        job["detailChecked"] = checked[:10]
        job["detailRevision"] = digest(job["sourceHashes"])
        if region == "jp":
            job["officialText"] = details[job["sourceId"]][region]["source_text"]
    rows.extend(job for job in before if job["sourceId"] in seen and job["sourceId"] not in details)
    rows.sort(key=lambda job: (job["title"].casefold(), job["sourceId"]))
    for i, job in enumerate(rows, 1):
        job["num"] = str(i).zfill(2)
    state.update(scanned=sum(bool(stamp) for stamp in seen.values()), total=len(seen), failures=failures)
    if region == "jp":
        state["seen"] = seen
    return rows, state


def refresh_region(region, feeds, checked, meta_scan, benchmark):
    prefix = "" if region == "jp" else "us-"
    data, meta = prefix+"data.js", prefix+"refresh-status.js"
    old = read_js(data, "JOBS") if Path(data).exists() else []
    status = read_js(meta, "REFRESH") if Path(meta).exists() else {}
    cache = Path("source-"+region+".json.gz")
    originals = json.loads(gzip.decompress(cache.read_bytes())) if cache.exists() else {}
    for j in old:
        if j["id"] in originals:
            j.update(originals[j["id"]])
    if benchmark:
        status["intelligence"] = benchmark
    days = status.setdefault("days", [])
    all_rows, partial = [], False
    with ThreadPoolExecutor(max_workers=3) as pool:
        futures = {name:pool.submit(fetch) for name, fetch in feeds.items()}
        for company, future in futures.items():
            before = [j for j in old if j["company"] == company]
            prior = status.get(company, {"checked":BASELINE if region=="jp" else ""})
            baseline = region == "us" and not prior.get("checked")
            try:
                rows, state = merge_company(company, before, future.result(), prior, checked, region,
                    translation_budget=int(os.environ.get("US_TRANSLATIONS_PER_COMPANY", "6")))
            except Exception as exc:
                rows = before
                state = {**prior, "state":"error", "attempt":checked}
                print(f"::warning::{region}/{company}: {type(exc).__name__}: {exc}", file=sys.stderr, flush=True)
            record(days, company, before, rows, state, checked, baseline)
            print(region, company, state["state"], len(rows), "jobs", {k:state.get(k) for k in ("added","changed","closed")}, flush=True)
            status[company] = state
            all_rows.extend(rows)
            partial |= state["state"] != "ok"
    before = [job for job in old if job["company"] == "meta"]
    prior = status.get("meta", {})
    try:
        rows, state = merge_meta(before, meta_scan.result(), prior, checked, region)
    except Exception as exc:
        print(f"::warning::Meta {region}: {exc}", file=sys.stderr)
        rows, state = before, {**prior, "state":"error", "attempt":checked}
        partial = True
    record(days, "meta", before, rows, state, checked, not prior.get("checked"))
    status["meta"] = state
    all_rows.extend(rows)
    if len(set(j["id"] for j in all_rows)) != len(all_rows):
        raise ValueError("Refusing to publish duplicate site IDs")
    originals = {j["id"]:{k:j.pop(k) for k in ("sourceHashes","_terms") if k in j} for j in all_rows}
    cache.write_bytes(gzip.compress(json.dumps(originals,ensure_ascii=False,separators=(",",":")).encode(),mtime=0))
    write_js(data, "JOBS", all_rows)
    write_js(meta, "REFRESH", status)
    return partial

def publish_snapshot(checked, partial):
    # Generated into the Pages artifact only. Tie each region's files to the
    # same collection, even while a new deployment propagates through caches.
    snapshot = {"checked": checked, "partial": partial,
                "run": os.environ.get("GITHUB_RUN_ID", "")}
    for region, prefix in (("jp", ""), ("us", "us-")):
        snapshot[region] = {
            key: hashlib.sha256(Path(prefix + name).read_bytes()).hexdigest()
            for key, name in (("jobs", "data.js"), ("status", "refresh-status.js"))
        }
    write_js("job-snapshot.js", "JOB_SNAPSHOT", snapshot)


def main():
    from feed_anthropic_us import collect as anthropic_us
    from feed_google_us import collect as google_us
    from feed_openai_us import collect as openai_us
    checked = datetime.now(timezone.utc).isoformat(timespec="seconds")
    try:
        benchmark = intelligence.collect(checked)
    except (OSError, ValueError) as exc:
        print(f"::warning::Artificial Analysis: {exc}", file=sys.stderr)
        benchmark = None
    previous = read_js("refresh-status.js", "REFRESH").get("meta", {}).get("seen", {})
    with ThreadPoolExecutor(max_workers=1) as pool:
        japan_ids = [job["sourceId"] for job in read_js("data.js", "JOBS") if job["company"] == "meta"]
        scan = pool.submit(feed_meta.scan, previous, checked, japan_ids)
        jp = refresh_region("jp", FEEDS, checked, scan, benchmark)
        us = refresh_region("us", {"openai":openai_us,"anthropic":anthropic_us,"google":google_us}, checked, scan, benchmark)
    publish_snapshot(checked, jp or us)
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as f:
            f.write("partial=" + str(jp or us).lower() + "\n")

if __name__ == "__main__":
    main()

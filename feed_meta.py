"""Read Meta Careers' job sitemap and the public JobPosting data on each listing."""
import concurrent.futures
import html
import json
import re
import xml.etree.ElementTree as ET
from urllib.request import urlopen
from datetime import datetime, timezone

SITEMAP = "https://www.metacareers.com/jobsearch/sitemap.xml"
LINK = re.compile(r"https://www\.metacareers\.com/profile/job_details/(\d+)/?")
POST = re.compile(rb'<script[^>]+type="application/ld\+json"[^>]*>(.*?)</script>', re.S)


def links():
    with urlopen(SITEMAP, timeout=30) as response:
        root = ET.parse(response).getroot()
    urls = [el.text for el in root.findall("{*}url/{*}loc")]
    if not urls or not all(LINK.fullmatch(url or "") for url in urls):
        raise ValueError("Unexpected Meta job sitemap")
    return list(dict.fromkeys(urls))


def posting(url):
    with urlopen(url, timeout=20) as response:
        page = b""
        while len(page) < 256_000:
            chunk = response.read(8192)
            if not chunk:
                break
            page += chunk
            for script in POST.findall(page):
                data = json.loads(script)
                if data.get("@type") == "JobPosting":
                    return data
    raise ValueError("No JobPosting on " + url)


def lines(value):
    parts = value if isinstance(value, list) else re.split(r"&nbsp;|\xa0|\n+|<br\s*/?>|</li>", value or "", flags=re.I)
    return [line for part in parts if (line := html.unescape(re.sub(r"<[^>]+>", " ", part)).strip())]


def regional_rows(url, data):
    close = data.get("validThrough")
    if close and datetime.fromisoformat(close.replace("Z", "+00:00")).date() < datetime.now(timezone.utc).date():
        return {}
    locations = data.get("jobLocation") or []
    if isinstance(locations, dict):
        locations = [locations]
    if not locations:
        raise ValueError("Missing locations on " + url)
    by_region = {}
    for region in ("JP", "US"):
        places = []
        for loc in locations:
            addr = loc.get("address") or {}
            country = addr.get("addressCountry", "")
            if isinstance(country, dict):
                country = country.get("name", "")
            if country in (region, {"JP":"Japan", "US":"United States"}[region]):
                places.append(loc.get("name") or addr.get("addressLocality") or country)
        if not places:
            continue
        work = lines(data.get("responsibilities")) or lines(data.get("description"))
        must = lines(data.get("qualifications"))
        if not data.get("title") or not work:
            raise ValueError("Incomplete job description on " + url)
        pay = {"status":"unverified","text":"勤務地に適用される報酬は公式求人票で確認してください。"}
        salary = data.get("baseSalary") or {}
        if isinstance(salary, dict):
            val = salary.get("value") or {}
            if isinstance(val, dict) and val.get("minValue") and val.get("maxValue"):
                pay = {"status":"disclosed","text":f'{salary.get("currency", "")} {val["minValue"]:,}–{val["maxValue"]:,} / {val.get("unitText","")}'}
        by_region[region.lower()] = {"source_id":LINK.fullmatch(url)[1], "title":data["title"], "url":url,
            "place":" / ".join(dict.fromkeys(places)), "work":work, "must":must, "pay":pay,
            "source_text":work+must}
    return by_region


def scan(previous, stamp, priority=(), budget=120):
    """Check membership daily. Prioritize unread postings, then the oldest detail."""
    urls = links()
    current = {LINK.fullmatch(url)[1]: url for url in urls}
    if previous and len(current) < len(previous) / 2:
        raise ValueError("Unexpected drop in Meta's global sitemap")
    seen = {key: previous.get(key, "") for key in current}
    checked = {}
    failed = []
    def check(key):
        try:
            return key, regional_rows(current[key], posting(current[key]))
        except (OSError, ValueError) as exc:
            return key, str(exc)
    priority = {key for key in priority if key in current}
    queue = sorted(current.keys() - priority, key=lambda k: (k in previous, seen[k], k))
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        for key, result in pool.map(check, [*sorted(priority), *queue[:budget]]):
            if isinstance(result, str):
                failed.append(key)
                continue
            seen[key] = stamp
            checked[key] = result
    if not checked:
        raise ValueError("No Meta job detail could be verified")
    return seen, checked, len(failed)

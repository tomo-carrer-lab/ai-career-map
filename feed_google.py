"""Fetch Japan vacancies from the English edition of Google Careers.

The Japanese-language edition omits some jobs and assigns different posting IDs.
The country-filtered official search embeds full descriptions and qualifications.
"""

import hashlib
import json
import math
import re
import time
from html import unescape
from html.parser import HTMLParser
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


SEARCH = "https://www.google.com/about/careers/applications/jobs/results"
CAREERS = "https://www.google.com/about/careers/applications/"
PAGE_DATA = re.compile(r"AF_initDataCallback\(\{key:\s*'ds:1',\s*hash:\s*'[^']*',\s*data:\s*")
JOB_LINK = re.compile(r'\bhref="(jobs/results/([0-9]+)(?:-[a-zA-Z0-9%-]+)?)(?:\?[^"]*)?"')
PAY_AMOUNT = re.compile(r"(?:\bJPY\s*|[￥¥]\s*)\d[\d,.]*(?:\s*(?:million|thousand|万))?|\d[\d,.]*(?:\s*(?:million|thousand))?\s*(?:JPY\b|yen\b|万円|円)", re.I)
PAY_CONTEXT = re.compile(r"\b(?:salary|compensation|pay range|pay rate|remuneration|stipend|hourly pay|base pay|wages?)\b|時給|月給|年俸|年収|基本給|給与|報酬", re.I)
JAPAN_LABELS = {"Tokyo, Japan": "東京", "Osaka, Japan": "大阪", "Inzai, Chiba, Japan": "千葉・印西"}


class Sections(HTMLParser):
    """Keep readable paragraphs/requirements while stripping formatting and links."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if tag in ("li", "p", "h3", "h4"):
            self.parts.append("\n")
        elif tag == "br":
            self.parts.append(" ")

    def handle_endtag(self, tag):
        if tag in ("li", "p", "h3", "h4"):
            self.parts.append("\n")

    def handle_data(self, value):
        self.parts.append(value)


def lines(fragment):
    parser = Sections()
    parser.feed(fragment)
    parser.close()
    return [value for line in "".join(parser.parts).splitlines() if (value := " ".join(line.split()))]


def field(row, index):
    if index < len(row) and isinstance(row[index], list) and len(row[index]) > 1:
        return row[index][1] or ""
    return ""


def salary(paragraphs):
    """Use yen amounts only. Never attribute a foreign-office pay band to Japan."""
    amounts = [p for p in paragraphs if PAY_AMOUNT.search(p)]
    described = [p for p in amounts if PAY_CONTEXT.search(p)]
    if described:
        return {"status": "disclosed", "text": " ".join(dict.fromkeys(described))}
    if amounts:
        return {"status": "unverified", "text": "日本勤務の給与額は公式求人で要確認"}
    return {"status": "unlisted", "text": "日本勤務の給与額は公式求人に記載なし"}


def get_page(page):
    request = Request(f"{SEARCH}?location=Japan&page={page}", headers={
        "User-Agent": "CareerOrbit/1.0 (public job index)",
        "Accept-Language": "en-US,en;q=0.9",
    })
    for attempt in range(3):
        try:
            with urlopen(request, timeout=30) as response:
                return response.read().decode("utf-8")
        except (HTTPError, URLError, TimeoutError) as error:
            if isinstance(error, HTTPError) and error.code not in (429, 500, 502, 503, 504):
                raise
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


def parse_page(body):
    marker = PAGE_DATA.search(body)
    if not marker:
        raise ValueError("Google Careers search data was unavailable")
    data, _ = json.JSONDecoder().raw_decode(body[marker.end():])
    if not isinstance(data, list) or len(data) < 4 or not isinstance(data[2], int) or not isinstance(data[3], int):
        raise ValueError("Unexpected Google Careers pagination metadata")
    ads = data[0] or []
    total, size = data[2:4]
    if not isinstance(ads, list) or size < 1 or total < 0:
        raise ValueError("Invalid Google Careers page size or total")

    links = {job_id: CAREERS + href for href, job_id in JOB_LINK.findall(body)}
    # Each job card contains its own experience label and Learn More link.
    levels = {}
    cards = re.split(r"<h3\b[^>]*>", body, flags=re.I)
    for card in cards:
        link = JOB_LINK.search(card)
        level = re.search(r'aria-label="([^",]+), Learn more about experience filters\.', card)
        if not level:
            level = re.search(r"bar_chart</i>\s*<span>([^<]+)</span>", card)
        if link and level:
            levels[link[2]] = unescape(level[1])
    return [parse_job(row, links, levels) for row in ads], total, size


def parse_job(row, links, levels):
    job_id, title = row[:2]
    if not re.fullmatch(r"[0-9]+", str(job_id)) or not title or job_id not in links:
        raise ValueError(f"Incomplete Google job identity: {job_id}")
    jp = [loc[0] for loc in row[9] if loc[-1] == "JP" or loc[0].endswith(", Japan")]
    if not jp:
        raise ValueError(f"Japan-filtered Google role has no Japan location: {job_id}")
    others = [loc[0] for loc in row[9] if loc[0] not in jp]
    duties = lines(field(row, 3))
    qualifications = lines(field(row, 4))
    minimum = lines(field(row, 19))
    preferred_heading = next((i for i, line in enumerate(qualifications) if line.lower().rstrip(":") == "preferred qualifications"), len(qualifications))
    preferred = qualifications[preferred_heading + 1:]
    if not minimum:
        minimum = [s for s in qualifications[:preferred_heading] if s.lower().rstrip(":") != "minimum qualifications"]
    about = lines(field(row, 10))
    if not minimum or not (duties or about):
        raise ValueError(f"Expected duties and minimum qualifications for Google role {job_id}")
    note = lines(field(row, 15)) + lines(field(row, 18))
    result = {
        "source_id": job_id, "source_text":about + note + duties + qualifications,
        "source_revision": hashlib.sha256(json.dumps([about, note, duties, qualifications, minimum], ensure_ascii=False).encode()).hexdigest(),
        "title": unescape(title),
        "url": links[job_id],
        "team": row[7],
        "place": " / ".join(JAPAN_LABELS.get(loc, loc) for loc in jp),
        "work": " ".join(duties or about),
        "must": minimum,
        "plus": preferred,
        "experience": levels.get(job_id, ""),
        "pay": salary(note + about + duties + qualifications),
    }
    if others:
        result["also"] = others
    return result


def collect():
    first, total, size = parse_page(get_page(1))
    if len(first) != min(total, size):
        raise ValueError("Google Careers first page does not match its advertised count")
    jobs = list(first)
    for page in range(2, math.ceil(total / size) + 1):
        batch, current_total, current_size = parse_page(get_page(page))
        expected_size = min(size, total - (page - 1) * size)
        if current_total != total or current_size != size or len(batch) != expected_size:
            raise ValueError(f"Google Careers listings changed or were incomplete on page {page}")
        jobs.extend(batch)
    if len(jobs) != total or len({j["source_id"] for j in jobs}) != total:
        raise ValueError("Google Careers returned an incomplete or duplicate set of job IDs")
    return jobs

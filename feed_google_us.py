"""Collect the US Google Careers search edition, with the pay terms for US hires."""

import hashlib
import json
import math
import re
import time
from concurrent.futures import ThreadPoolExecutor
from html import unescape
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from feed_google import CAREERS, JOB_LINK, PAGE_DATA, SEARCH, field, lines


MONEY = re.compile(r"(?:US\s*)?\$\s*\d|(?:\bUSD\s*)\d", re.I)
FOREIGN = re.compile(r"\b(?:CAD|AUD|NZD|HKD|SGD|JPY|INR|GBP|EUR|CHF)\b|\b(?:Canada|Australia|Singapore):", re.I)
PAY = re.compile(r"\b(?:base salary|salary range|compensation range|pay range|stipend|annual pay|hourly (?:pay|rate)|OTE|on.target earnings|bonus target|sign.on bonus)\b", re.I)
EQUITY = re.compile(r"\b(?:equity|RSUs?|restricted stock|stock (?:units?|grants?|options?))\b", re.I)
US = re.compile(r"\bUS\b|\bUnited States\b|\(USD\)", re.I)


def get_page(page):
    req = Request(f"{SEARCH}?location=United+States&page={page}", headers={
        "User-Agent": "CareerOrbit/1.0 (public job index)",
        "Accept-Language": "en-US,en;q=0.9",
    })
    for attempt in range(4):
        try:
            with urlopen(req, timeout=40) as response:
                return response.read().decode("utf-8")
        except (HTTPError, URLError, TimeoutError) as error:
            if isinstance(error, HTTPError) and error.code not in (429, 500, 502, 503, 504):
                raise
            if attempt == 3:
                raise
            delay = error.headers.get("Retry-After", "") if isinstance(error, HTTPError) else ""
            time.sleep(min(60, int(delay)) if delay.isdecimal() else 2 ** attempt)


def excerpts(fragment):
    # A single paragraph can contain several different countries' amounts, separated by <br>.
    paragraphs = lines(re.sub(r"<br\s*/?>", "<p></p>", fragment, flags=re.I))
    return [s for p in paragraphs for s in re.split(r"(?<=[.!?])\s+(?=[A-Z$])", p) if s]


def compensation(row, all_us):
    terms = []
    amounts = []
    ambiguous = False
    for index in (10, 15, 18):
        for statement in excerpts(field(row, index)):
            if FOREIGN.search(statement):
                continue
            if MONEY.search(statement):
                if US.search(statement) or (all_us and PAY.search(statement)):
                    amounts.append(statement)
                    terms.append(statement)
                else:
                    ambiguous = True
            elif EQUITY.search(statement) and re.search(r"\b(?:salary|compensation|incentives?|bonuses?|benefits?|grants?|RSUs?)\b", statement, re.I):
                terms.append(statement)
    amounts = list(dict.fromkeys(amounts))
    if amounts:
        pay = {"status": "disclosed", "text": " ".join(amounts)}
    elif ambiguous:
        pay = {"status": "unverified", "text": "米国勤務の適用額は公式求人で要確認"}
    else:
        pay = {"status": "unlisted", "text": "米国勤務の給与額は公式求人に記載なし"}
    return pay, list(dict.fromkeys(terms))


def is_career_directory(title, apply_url):
    """Google also lists referral pages for jobs at other Alphabet/portfolio companies."""
    return not apply_url and title.startswith("Open ") and "Career Opportunities" in title


def condition_text(row, minimum, preferred, duties, pay_terms):
    # Keep factual eligibility, office, timing and benefits terms for per-field comparisons.
    criteria = re.compile(
        r"visa|sponsor|relocat|remote|hybrid|in.office|work authori|citizenship|"
        r"clearance|work permit|travel|application window|application deadline|"
        r"fixed.term|contract|hours per week|on.call|shift|\bbenefits for this role\b|"
        r"health, dental|paid time off|retirement benefits|sick time|parental leave|"
        r"maternity leave|paternity leave|holidays:|\b401\(k\)|minimum of|"
        r"our salary ranges|excluding bonus|base salary only",
        re.I,
    )
    terms = list(pay_terms) + lines(field(row, 18))
    for index in (15, 10):
        terms.extend(s for s in excerpts(field(row, index)) if criteria.search(s))
    return list(dict.fromkeys(terms + minimum + preferred + duties))


def job(row, links, experience):
    job_id, title = row[:2]
    if not re.fullmatch(r"[0-9]+", str(job_id)) or not title or job_id not in links:
        raise ValueError(f"Missing official Google job identity {job_id}")
    locations = row[9] or []
    us_places = [loc[0] for loc in locations if loc[-1] == "US" or loc[0].endswith(", USA")]
    others = [loc[0] for loc in locations if loc[0] not in us_places]
    if not us_places:
        raise ValueError(f"Google US search returned a posting without a US location: {job_id}")
    work_locations = field(row, 18)
    remote_match = re.search(r"Remote locations?:\s*(.+)", " ".join(lines(work_locations)), re.I)
    remote = remote_match[1].rstrip(".") if remote_match else ""
    place = " / ".join(loc + (" (Remote)" if loc in remote else "") for loc in us_places)
    duties = lines(field(row, 3))
    quals = lines(field(row, 4))
    minimum = lines(field(row, 19))
    pref_index = next((i for i, line in enumerate(quals) if line.lower().rstrip(":") == "preferred qualifications"), len(quals))
    preferred = quals[pref_index + 1:]
    if not minimum:
        minimum = [s for s in quals[:pref_index] if s.lower().rstrip(":") != "minimum qualifications"]
    about = lines(field(row, 10))
    if not (duties or about):
        raise ValueError(f"Google job {job_id} is missing its description")
    note = lines(field(row, 15))
    revision = json.dumps([about, note, duties, minimum, preferred, work_locations], ensure_ascii=False)
    pay, terms = compensation(row, not others)
    result = {
        "source_id": job_id, "source_revision": hashlib.sha256(revision.encode()).hexdigest(),
        "title": unescape(title), "url": links[job_id], "team": row[7], "place": place,
        "work": " ".join(duties or about), "must": minimum, "plus": preferred,
        "experience": experience.get(job_id, ""), "pay": pay,
        "source_text": condition_text(row, minimum, preferred, duties, terms),
    }
    if others:
        result["also"] = others
    if is_career_directory(title, row[2]):
        result["_directory"] = True
    return result


def parse_page(body):
    marker = PAGE_DATA.search(body)
    if not marker:
        raise ValueError("Missing Google Careers search data")
    data, _ = json.JSONDecoder().raw_decode(body[marker.end():])
    if not isinstance(data, list) or len(data) < 4 or not isinstance(data[2], int) or not isinstance(data[3], int):
        raise ValueError("Invalid Google Careers pagination metadata")
    rows, total, size = data[0] or [], data[2], data[3]
    if not isinstance(rows, list) or total < 0 or size <= 0:
        raise ValueError("Invalid Google Careers page size or count")
    links = {job_id: CAREERS + href for href, job_id in JOB_LINK.findall(body)}
    experience = {}
    for card in re.split(r"<h3\b[^>]*>", body, flags=re.I):
        match = JOB_LINK.search(card)
        level = re.search(r'aria-label="([^",]+), Learn more about experience filters\.', card)
        if not level:
            level = re.search(r"bar_chart</i>\s*<span>([^<]+)</span>", card)
        if match and level:
            experience[match[2]] = unescape(level[1])
    return [job(row, links, experience) for row in rows], total, size


def read_page(page):
    return parse_page(get_page(page))


def collect():
    first, total, size = read_page(1)
    if len(first) != min(total, size):
        raise ValueError("Incomplete Google Careers US first page")
    jobs = list(first)
    pages = range(2, math.ceil(total / size) + 1)
    # Work with only a few simultaneous official listing requests; no per-job fetch is needed.
    with ThreadPoolExecutor(max_workers=6) as executor:
        for page, (items, page_total, page_size) in zip(pages, executor.map(read_page, pages)):
            expected = min(size, total - (page - 1) * size)
            if page_total != total or page_size != size or len(items) != expected:
                raise ValueError(f"Inconsistent Google Careers US page {page}")
            jobs.extend(items)
    if len(jobs) != total or len({j["source_id"] for j in jobs}) != total:
        raise ValueError("US Google Careers snapshot is incomplete or has duplicate IDs")
    # Reconcile the complete official count before excluding non-vacancy referral pages.
    return [posting for posting in jobs if not posting.get("_directory")]

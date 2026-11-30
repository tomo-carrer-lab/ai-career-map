"""Daily Japan job postings from Anthropic's official Greenhouse board."""
from concurrent.futures import ThreadPoolExecutor
from html import unescape
from html.parser import HTMLParser
import hashlib
import json
import re
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

API = "https://boards-api.greenhouse.io/v1/boards/anthropic/jobs"
JAPAN = re.compile(r"\b(japan|tokyo|osaka|kyoto|yokohama|fukuoka|nagoya|kobe|sapporo|sendai)\b|日本|東京|大阪|京都|横浜|福岡|名古屋|神戸|札幌|仙台", re.I)
EXPERIENCE = re.compile(r"\b(?:\d+[+]?(?:\s*(?:to|[-–])\s*\d+\+?)?|several)\s+years?\b|\d+\s*年以上", re.I)
MONEY = re.compile(r"(?:\bJPY|[￥¥])\s*[\d,.]+|[\d,.]+\s*(?:万?円|JPY\b|yen\b)", re.I)
COMP = re.compile(r"\b(?:salary|salaries|base pay|pay range|compensation|earnings|OTE)\b|給与|年俸|年収|月給|報酬", re.I)
BLOCKS = {"p", "li", "h1", "h2", "h3", "h4", "h5", "h6", "div", "br", "ul", "ol"}
SECTIONS = {
    "work": r"(?:key |core |main )?responsibilit|what you(?:'|’)?ll do|what you will do|your impact|業務内容|仕事内容",
    "intro": r"about (?:the|this) (?:role|position)|ポジション概要",
    "plus": r"preferred|strong candidates may|nice.to.have|bonus|歓迎",
    "fit": r"(?:you may be|you might be|you.re) a good fit|you (?:might|may) thrive",
    "must": r"minimum qualifications|qualifications|requirements|required skills|what you bring|必須|応募要件",
    "logistics": r"^logistics$",
    "off": r"about anthropic|what this role does not own|how this role works with the team|what makes this role unique|how we.re different|come work|^location$|representative projects|what we offer|about us",
}

def _fetch(url, as_json=True):
    req = Request(url, headers={"User-Agent": "JapanCareerBoard/1.0", "Accept": "application/json" if as_json else "text/html"})
    for attempt in range(3):
        try:
            with urlopen(req, timeout=35) as response:
                return json.load(response) if as_json else response.read().decode("utf-8")
        except (HTTPError, URLError, TimeoutError) as exc:
            if (isinstance(exc, HTTPError) and exc.code < 500 and exc.code != 429) or attempt == 2:
                raise
            time.sleep(2 ** attempt)

class _Lines(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.lines = []
        self.parts = []
        self.skip = 0

    def finish(self):
        line = " ".join("".join(self.parts).split())
        if line:
            self.lines.append(line)
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style"}:
            self.skip += 1
        if tag in BLOCKS:
            self.finish()

    def handle_endtag(self, tag):
        if tag in {"script", "style"}:
            self.skip -= 1
        if tag in BLOCKS:
            self.finish()

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)

def _lines(content):
    for _ in range(3):
        if re.search(r"<(?:div|p|li|h[1-6])\b", content, re.I):
            break
        content = unescape(content)
    parser = _Lines()
    parser.feed(content)
    parser.close()
    parser.finish()
    return parser.lines

def _sections(lines):
    groups = {key: [] for key in SECTIONS}
    current = "off"
    for line in lines:
        header = line.rstrip("：:").strip().lower()
        section = next((key for key, pattern in SECTIONS.items() if len(line) < 85 and re.match(pattern, header, re.I)), None)
        if section:
            current = section
        else:
            groups[current].append(line)
    return groups

def _revision(post, lines):
    # Content text and public term fields are stable across tracker and timestamp updates.
    fields = ("title", "absolute_url", "location", "application_deadline", "language",
              "metadata", "pay_input_ranges", "departments", "offices")
    terms = {key: post.get(key) for key in fields}
    terms["description"] = lines
    terms["links"] = re.findall(r"""href\s*=\s*["']([^"']+)["']""", unescape(post["content"]), re.I)
    return hashlib.sha256(json.dumps(terms, sort_keys=True, ensure_ascii=False,
                                     separators=(",", ":")).encode()).hexdigest()

def _salary(lines, post, url):
    def domestic_quote(items):
        matches = []
        for i, line in enumerate(items):
            prev = items[i-1] if i else ""
            quote = line if COMP.search(line) else (prev + " " + line if COMP.search(prev) and len(prev) < 210 else "")
            yen = MONEY.search(line)
            other_currency = re.search(r"(?:USD|US\$|\$|EUR|€)\s*[\d,.]+", line, re.I)
            foreign_only = re.search(r"\b(?:US|U\.S\.|United States|China|CNY|RMB)\b", quote, re.I) and not JAPAN.search(quote)
            if quote and not foreign_only and (yen or (other_currency and JAPAN.search(quote))):
                matches.append(quote)
        return " ／ ".join(dict.fromkeys(matches))
    quote = domestic_quote(lines)
    if quote:
        return {"status": "disclosed", "text": quote, "source": url}
    # The API's integer minor units do not specify a pay period. When a pay
    # band exists, prefer its rendered country-specific range with units.
    ranges = post.get("pay_input_ranges")
    if not isinstance(ranges, list):
        raise ValueError("Greenhouse failed to return pay transparency fields")
    if any(r.get("currency_type") == "JPY" or JAPAN.search(str(r.get("title", ""))) for r in ranges):
        shown = domestic_quote(_lines(_fetch(url, as_json=False)))
        return {"status": "disclosed" if shown else "unverified", "text": shown or "給与欄あり。国内向け金額・単位は公式ページで確認。", "source": url}
    notes = "日本勤務向け給与額は公式募集要項に記載なし。"
    if any(re.search(r"base salary and commission", line, re.I) for line in lines):
        notes += " 経験に応じた基本給とコミッションを記載。"
        if any(line.lower() == "equity participation" for line in lines):
            notes += "株式報酬への参加も記載。"
    return {"status": "unlisted", "text": notes, "source": url}

def _location(post):
    explicit = post["location"]["name"] or ""
    if JAPAN.search(explicit):
        return explicit
    matches = []
    for office in post["offices"]:
        for key in ("name", "location"):
            name = office.get(key) or ""
            if JAPAN.search(name):
                matches.append(name)
                break
    return " / ".join(dict.fromkeys(matches))

def _row(item):
    listing = item
    post_id = listing["id"]
    post = _fetch(f"{API}/{post_id}?pay_transparency=true")
    if post["id"] != post_id or not _location(post):
        raise ValueError(f"Greenhouse listing changed during collection: {post_id}")
    url = post["absolute_url"]
    if urlsplit(url).hostname not in {"job-boards.greenhouse.io", "boards.greenhouse.io", "www.anthropic.com", "anthropic.com"}:
        raise ValueError("Unexpected official job URL")
    lines = _lines(post["content"])
    if len(lines) < 3:
        raise ValueError(f"Empty or unreadable job description: {post_id}")
    groups = _sections(lines)
    work = list(dict.fromkeys(groups["work"] or groups["intro"]))
    must = list(groups["must"])
    must.extend("募集が示す人物像（原文） " + line for line in groups["fit"])
    must.extend(line for line in groups["logistics"]
                if re.match(r"(?:minimum education|required field of study):", line, re.I))
    exp = [label + " " + line
           for key, label in [("must", "応募条件"), ("fit", "人物像の目安"), ("plus", "歓迎")]
           for line in groups[key] if EXPERIENCE.search(line)]
    return {"source_id": str(post_id), "title": " ".join(post["title"].split()),
            "url": url, "place": _location(post), "team": " / ".join(d["name"] for d in post["departments"]),
            "work": work or ["担当業務は公式の募集要項を参照。"],
            "must": list(dict.fromkeys(must)) or ["必須条件の区分は公式の募集要項を参照。"],
            "plus": list(dict.fromkeys(groups["plus"])), "experience": exp,
            "pay": _salary(lines, post, url), "source_updated_at": post.get("updated_at", ""),
            "source_revision": _revision(post, lines), "source_text":lines}

def collect():
    """Return all JP-location postings, or raise rather than return partial data."""
    payload = _fetch(API + "?content=true")
    jobs = payload["jobs"]
    if not isinstance(jobs, list) or not jobs or len(jobs) != payload["meta"]["total"]:
        raise ValueError("Incomplete Greenhouse jobs list")
    if len({j["id"] for j in jobs}) != len(jobs):
        raise ValueError("Duplicate Greenhouse listing IDs")
    domestic = [j for j in jobs if j.get("internal_job_id") is not None and _location(j)]
    if not all(isinstance(j.get("location"), dict) and j["location"].get("name") for j in jobs):
        raise ValueError("Incomplete location metadata in Greenhouse directory")
    with ThreadPoolExecutor(max_workers=3) as pool:
        return list(pool.map(_row, domestic))

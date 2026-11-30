"""Read all listed Japanese openings from OpenAI's public Ashby job board."""

import hashlib
import json
import re
import time
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen


ENDPOINT = "https://api.ashbyhq.com/posting-api/job-board/openai?includeCompensation=true"
CAREERS = "https://openai.com/careers/search/"
TOKYO = CAREERS + "?l=07c3b9ba-5d64-40b5-a613-6fc23810a87f"

# OpenAI's own detail URLs for the original snapshot. The posting UUID from each
# official Apply link remains the cross-refresh identifier, even after a rename.
CAREER_SLUGS = {
    "2f3f416d-cc2a-4836-bcff-daee80c94e95": "account-associate-japan-tokyo-japan",
    "b65d4fb6-1624-4518-bf94-e57ddaa35193": "account-director-digital-natives-tokyo-japan",
    "570df8ac-dacb-4686-b59c-ef48eed0580c": "account-director-financial-services-industry-japan-tokyo-japan",
    "d00f2e0a-af1f-4d21-b9e8-129b079b2c42": "account-director-large-enterprise-tokyo-tokyo-japan",
    "772faf37-f0a0-4ea2-9f94-f9ea2c4a8914": "account-director-manufacturing-tokyo-tokyo-japan",
    "e6050096-9dcc-4054-8f3c-02af8b5bcbeb": "account-director-public-sector-tokyo-tokyo-japan",
    "32905f5c-9405-4073-bc65-c57fcf55a83d": "account-director-startups-or-tokyo-tokyo-japan",
    "f520fee9-859b-41e4-9f0b-ae03da7fca88": "ai-support-engineer-tokyo-tokyo-japan",
    "3dcfbfbf-9ac2-46fe-8cce-4e2660d98be4": "ai-support-engineer-tokyo-%28korean-speaking%29-tokyo-japan",
    "2535d647-d4f6-4745-9b97-90dfda3007f7": "ai-support-engineer-tokyo-%28weekend-shift%29-tokyo-japan",
    "0916f210-e851-493c-b8ec-51cf00152be1": "applied-ai-architect-partner-tokyo-japan",
    "57cfe1d3-27b6-4761-909c-fec7829e9227": "applied-ai-architect-tokyo-tokyo-japan",
    "6668417f-6878-4244-940f-9a99ae4ebcb0": "applied-ai-engineer-codex-or-tokyo-tokyo-japan",
    "1328e781-c66c-4f71-8eb0-6c684273833b": "applied-ai-engineer-cyber-or-tokyo-tokyo-japan",
    "eacbd123-83fb-42c6-a5d5-e914b8e135b8": "applied-ai-engineer-startups-tokyo-japan",
    "4762783e-61e1-4d36-af1d-8dee3c5f70e2": "applied-ai-engineer-tokyo-tokyo-japan",
    "9eabe3b6-7d42-4bd6-85f5-919117ad8056": "business-recruiter-tokyo-japan",
    "19755930-3377-49c2-949c-192629eb4119": "consumer-marketing-manager-japan-tokyo-japan",
    "171868ac-1070-4357-b990-acc918f68dc2": "creative-lead-japan-tokyo-japan",
    "73728d6c-8d8d-4aed-86c6-c2e73d9efec9": "dedicated-support-engineer-tokyo-tokyo-japan",
    "df514733-46ad-4777-be67-44667bc9fd45": "deployment-lead-%28dl%29-fde-tokyo-tokyo-japan",
    "77a73c98-cdc9-4cc2-9cf8-ec49ef952856": "forward-deployed-engineer-%28fde%29-cyber-tokyo-tokyo-japan",
    "51b17595-3a70-43be-a333-3a3952303284": "forward-deployed-engineer-tokyo-tokyo-japan",
    "135ab387-481d-4b63-8c7f-146945fe525a": "growth-lead-japan-tokyo-japan",
    "9cd24517-1055-45fb-a47c-e213452132d4": "head-of-smb-ads-marketing-japan-tokyo-japan",
    "50d89082-42a3-42ca-93f5-2110b87a3be6": "incident-commander-detection-and-response-apac-australia-remote",
    "69398837-5ceb-44d8-b95a-e53c2acf5230": "manager-applied-ai-architects-tokyo-japan",
    "bef38cc8-b13c-4ca8-8e1c-7d97139efdea": "manager-forward-deployed-engineer-tokyo-tokyo-japan",
    "9ea666f7-9b16-481f-a16d-f533d45ca795": "partner-director-aws-alliance-partnership-japan-tokyo-japan",
    "26aa2f13-c8b1-4abd-a94c-7be0c453d824": "product-marketing-manager-hardware-%28japan%29-tokyo-japan",
    "824f12fe-dd33-4d3c-afe8-5ac75e82def4": "sales-development-leader-tokyo-tokyo-japan",
    "110d820b-fcbe-4f02-9203-5b6145132e60": "sales-manager-enterprise-japan-tokyo-japan",
    "40b24015-76ad-4013-b52c-313defd6f9bd": "solutions-engineer-ads-solutions-tokyo-tokyo-japan",
    "f76d120b-7d1b-4e80-aaf8-5d2c6b38a7ca": "strategy-and-operations-lead-japan-tokyo-japan",
}

JAPAN = re.compile(r"\b(?:Japan|Tokyo|Osaka|Kyoto|Nagoya|Fukuoka|Yokohama|Sapporo|Kobe)\b|日本|東京|大阪", re.I)
SPACE = re.compile(r"\s+")
HEADERS = {
    "work": re.compile(r"(?:in this role|your responsibilit|you(?:'ll| will| would) (?:be responsible|work on|own)|key responsibilities|responsibilities|what you(?:'ll| will) do|what the role involves|the opportunity|what you(?:'ll| will) work on)", re.I),
    "must": re.compile(r"(?:must.have|minimum qualifications|what we(?:'re| are) (?:looking|seeking)|we(?:'re| are) (?:seeking|looking)|you (?:might|may|will|would) (?:thrive|be a good fit)|you'll thrive|what you(?:'ll| will) bring|what you bring|qualifications|requirements|your (?:skills|background|experience)|you have|to succeed in this role)", re.I),
    "plus": re.compile(r"(?:preferred qualifications|nice.to.have|bonus (?:points|if)|preferred (?:experience|skills)|additional experience|experience that would be especially valuable)", re.I),
    "about": re.compile(r"about (?:the|this) role|role overview", re.I),
}
STOP = re.compile(r"^(?:about openai|about the team|workplace (?:and|&) location|equal opportunity|benefits|compensation)\s*[:.]?$", re.I)
YEARS = re.compile(r"\b\d{1,2}\s*(?:[–—-]\s*\d{1,2})?\s*\+?\s*years?\b|\bat least \d{1,2} years?\b", re.I)
YEN = re.compile(r"(?:JPY\s*|[¥￥]\s*)[\d,.]+|\d[\d,.]*\s*(?:million\s+yen|yen\b|万円|円)", re.I)
PAY = re.compile(r"\b(?:salary|salaries|base pay|compensation|OTE|on.target earnings|pay range|hourly rate)\b|給与|基本給|年俸|報酬|時給|年収", re.I)


class Blocks(HTMLParser):
    """Collect readable block text from Ashby rich-text job descriptions."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.lines = []
        self.words = []

    def flush(self):
        value = SPACE.sub(" ", "".join(self.words)).strip()
        if value:
            self.lines.append(value)
        self.words.clear()

    def handle_starttag(self, tag, attrs):
        if tag in ("br", "li", "p", "div", "h1", "h2", "h3", "h4"):
            self.flush()

    def handle_endtag(self, tag):
        if tag in ("li", "p", "div", "h1", "h2", "h3", "h4"):
            self.flush()

    def handle_data(self, data):
        self.words.append(data)


def paragraphs(job):
    if job.get("descriptionHtml"):
        parser = Blocks()
        parser.feed(job["descriptionHtml"])
        parser.close()
        parser.flush()
        if parser.lines:
            return parser.lines
    return [line.strip() for line in (job.get("descriptionPlain") or "").splitlines() if line.strip()]


def extract_details(lines):
    sections = {section: [] for section in HEADERS}
    active = None
    for line in lines:
        heading = line.replace("’", "'").strip("*• :-")
        if STOP.fullmatch(heading):
            active = None
            continue
        section = next((name for name, pattern in HEADERS.items()
                        if len(heading) <= 86 and pattern.match(heading)), None)
        if section and not heading.endswith("."):
            active = section
            continue
        if active:
            sections[active].append(line.strip("*• "))
    def snippet(items):
        value = " ".join(items[:3])
        return value if len(value) <= 600 else value[:597].rsplit(" ", 1)[0] + "…"
    relevant = [entry for entry in sections["must"] + sections["plus"] if YEARS.search(entry)]
    # Hash the whole role body, including language, travel, and other conditions
    # that are often stated outside a formal qualifications section. Strip site
    # chrome and normalize whitespace/punctuation differences between the feeds.
    start = next((i for i, line in enumerate(lines)
                  if re.fullmatch(r"about (?:the team|the role|this role)", line.strip(":# "), re.I)), 0)
    stop = next((i for i, line in enumerate(lines[start:], start)
                 if re.fullmatch(r"about openai", line.strip(":# "), re.I) and i > start), len(lines))
    words = re.findall(r"\w+|[$€£¥￥%+]|(?<=\d)[.,](?=\d)", " ".join(lines[start:stop]).casefold())
    revision = hashlib.sha256(" ".join(words).encode("utf-8")).hexdigest()
    return {"work": snippet(sections["work"] or sections["about"]),
            "must": "\n".join(sections["must"]), "plus": "\n".join(sections["plus"]),
            "experience": snippet(relevant[:2]), "source_revision": revision, "source_text":lines[start:stop]}


def in_japan(location):
    address = location.get("address") or {}
    address = address.get("postalAddress") or address
    country = (address.get("addressCountry") or "").strip().casefold()
    if country:
        return country in {"jp", "jpn", "japan", "日本", "日本国"}
    return bool(JAPAN.search(location.get("location") or ""))


def locations(job):
    entries = [job, *(job.get("secondaryLocations") or [])]
    labels = [entry.get("location") for entry in entries if in_japan(entry)]
    if not labels:
        return "", False
    unique = list(dict.fromkeys(label or "Japan" for label in labels))
    foreign = any(not in_japan(entry) for entry in entries)
    place = " / ".join(unique)
    return place + ("（海外にも勤務地あり）" if foreign else ""), foreign


def salary(job, foreign, lines):
    comp = job.get("compensation") or {}
    results = []
    inconclusive = False
    for tier in comp.get("compensationTiers") or []:
        tier_name = " ".join(str(tier.get(k) or "") for k in ("title", "additionalInformation"))
        for part in tier.get("components") or []:
            kind = str(part.get("compensationType") or "")
            if kind.casefold() not in {"salary", "on-target earnings", "ontargetearnings", "ote"}:
                continue
            currency = part.get("currencyCode")
            low, high = part.get("minValue"), part.get("maxValue")
            if not currency or low is None and high is None:
                continue
            local = currency == "JPY" or bool(JAPAN.search(tier_name))
            if not local:
                inconclusive = True
                continue
            amount = "–".join(f"{v:,.0f}" if float(v).is_integer() else f"{v:,}" for v in dict.fromkeys([low, high]) if v is not None)
            interval = part.get("interval") or ""
            period = {"1 YEAR": "年", "1 MONTH": "月", "1 HOUR": "時間", "1 WEEK": "週", "1 DAY": "日"}.get(interval, interval)
            results.append(f"{'基本給' if kind.lower() == 'salary' else '目標達成時報酬'} {currency} {amount}" + (f"／{period}" if period and period != "NONE" else ""))
    if results:
        return {"status": "disclosed", "text": " / ".join(dict.fromkeys(results))}
    for line in lines:
        if PAY.search(line) and YEN.search(line) and len(line) <= 650:
            return {"status": "disclosed", "text": line}
    if inconclusive or comp.get("scrapeableCompensationSalarySummary"):
        return {"status": "unverified", "text": "日本勤務に適用される給与額は未確認"}
    return {"status": "unlisted", "text": "公式求人票に日本勤務の給与額の記載なし"}


def parse_board(payload):
    # Ashby's documented v1 endpoint returns one complete job array without pagination.
    if str(payload.get("apiVersion")) != "1" or not isinstance(payload.get("jobs"), list):
        raise ValueError("Unexpected Ashby public job board schema")
    if payload.get("nextCursor") or payload.get("hasMore"):
        raise ValueError("Unexpected pagination on the full Ashby job board")
    found = {}
    for job in payload["jobs"]:
        if not isinstance(job, dict) or not isinstance(job.get("isListed"), bool):
            raise ValueError("Unexpected OpenAI listing data")
        if not job["isListed"]:
            continue
        if not job.get("location") and not job.get("address") and not job.get("secondaryLocations"):
            raise ValueError("Listed OpenAI job is missing all location information")
        place, foreign = locations(job)
        if not place:
            continue
        title = (job.get("title") or "").strip()
        url = urlsplit(job.get("jobUrl") or "")
        path = re.fullmatch(r"/openai/([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})/?", url.path, re.I)
        if not title or url.scheme != "https" or url.hostname != "jobs.ashbyhq.com" or not path:
            raise ValueError("Unexpected OpenAI posting URL or missing title")
        uid = path[1].lower()
        if uid in found:
            raise ValueError(f"Duplicate OpenAI posting UUID: {uid}")
        link = f"https://openai.com/careers/{CAREER_SLUGS[uid]}/" if uid in CAREER_SLUGS else f"https://jobs.ashbyhq.com/openai/{uid}"
        lines = paragraphs(job)
        if not lines:
            raise ValueError(f"Missing official job description: {uid}")
        found[uid] = {"source_id": uid, "title": title, "url": link, "team": job.get("team") or job.get("department") or "",
                      "place": place, **extract_details(lines), "pay": salary(job, foreign, lines)}
    if not found:
        raise ValueError("No Japan postings returned; verify before clearing existing data")
    return sorted(found.values(), key=lambda row: (row["title"].casefold(), row["source_id"]))


def fetch(url, accept):
    request = Request(url, headers={"Accept": accept, "User-Agent": "Japan-Jobs-Board/1.0", "Accept-Language": "en"})
    for attempt in range(3):
        try:
            with urlopen(request, timeout=60) as response:
                return response.read()
        except HTTPError as error:
            if error.code not in {408, 429, 500, 502, 503, 504} or attempt == 2:
                raise
        except (URLError, TimeoutError):
            if attempt == 2:
                raise
        time.sleep(2 ** attempt)


class CareersPage(Blocks):
    def __init__(self, html):
        super().__init__()
        self.anchors = []
        self.anchor = None
        self.labels = []
        self.page_title = ""
        self.in_title = False
        self.ignored = False
        self.feed(html.decode("utf-8"))
        self.close()
        self.flush()

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "noscript"):
            self.ignored = True
        if self.ignored:
            return
        if tag == "title":
            self.in_title = True
        if tag == "a":
            self.anchor = urljoin(CAREERS, dict(attrs).get("href") or "")
            self.labels = []
        super().handle_starttag(tag, attrs)

    def handle_endtag(self, tag):
        if tag in ("script", "style", "noscript"):
            self.ignored = False
            return
        if self.ignored:
            return
        if tag == "title":
            self.in_title = False
            self.flush()
        if tag == "a" and self.anchor:
            self.anchors.append((self.anchor, SPACE.sub(" ", " ".join(self.labels)).strip()))
            self.anchor = None
        super().handle_endtag(tag)

    def handle_data(self, data):
        if self.ignored:
            return
        if self.in_title:
            self.page_title += data
        if self.anchor:
            self.labels.append(data)
        super().handle_data(data)


def listed_roles(url, data=None):
    page = CareersPage(data if data is not None else fetch(url, "text/html"))
    text = SPACE.sub(" ", " ".join(page.lines))
    count = re.search(r"(?:Showing\s+)?([\d,]+)\s+jobs\b", text, re.I)
    if not count:
        raise ValueError("OpenAI Careers HTML has no declared job count")
    roles = {}
    preceding_role = None
    for href, label in page.anchors:
        parts = urlsplit(href)
        if parts.hostname == "openai.com" and re.fullmatch(r"/careers/(?!search/)[^/]+/?", parts.path):
            preceding_role = (href, label)
        if parts.hostname == "jobs.ashbyhq.com" and preceding_role:
            match = re.fullmatch(r"/openai/([a-f0-9-]{36})(?:/application)?/?", parts.path, re.I)
            if match:
                roles[match[1].lower()] = preceding_role
                preceding_role = None
    expected = int(count[1].replace(",", ""))
    if expected == 0 or len(roles) != expected:
        raise ValueError(f"OpenAI Careers returned {len(roles)} distinct links, expected {expected}")
    return roles


def regional_ids(data, role_ids):
    """Resolve all primary/secondary location IDs embedded in the public directory."""
    html = data.decode("utf-8")
    decoder = json.JSONDecoder()
    parts = []
    for match in re.finditer(r"self\.__next_f\.push\(", html):
        frame = decoder.raw_decode(html[match.end():])[0]
        if len(frame) == 2 and isinstance(frame[1], str):
            parts.append(frame[1])
    flight = "".join(parts)
    marker = re.search(r'"jobs"\s*:\s*(?=\[)', flight)
    if not marker:
        raise ValueError("Missing global role-to-location directory")
    all_jobs = decoder.raw_decode(flight[marker.end():])[0]
    if {job["id"] for job in all_jobs} != role_ids:
        raise ValueError("Embedded role directory does not match the published count")
    known = {loc["id"]: loc for job in all_jobs for loc in job["locations"] if isinstance(loc, dict)}
    japan = set()
    for job in all_jobs:
        locations = job["locationIds"]
        ids = [locations["primaryLocationId"], *locations["secondaryLocationIds"]]
        for loc_id in ids:
            loc = known[loc_id]
            if in_japan({"location": loc.get("name"), "address": loc.get("address")}):
                japan.add(job["id"])
                break
    return japan


def html_role(item):
    uid, (url, label) = item
    page = CareersPage(fetch(url, "text/html"))
    lines = page.lines
    title = SPACE.sub(" ", re.sub(r"\s*[|–]\s*OpenAI\s*$", "", page.page_title, flags=re.I)).strip()
    if not title or title.lower() in {"careers", "openai"}:
        raise ValueError(f"Missing OpenAI job title: {url}")
    # Careers pages place their department and actual location immediately
    # below the title (before the first Apply button or About the Team heading).
    at = next((i for i, line in enumerate(lines) if line.strip() == title), None)
    if at is None:
        raise ValueError(f"Could not locate official title in the listing: {url}")
    meta = []
    for line in lines[at + 1:at + 12]:
        if re.search(r"Apply now|About the Team|About the Role", line, re.I):
            break
        meta.append(line)
    value = SPACE.sub(" ", " ".join(meta)).strip()
    split = re.split(r"\s+[-–—]\s+", value, maxsplit=1)
    if len(split) != 2 or not split[1]:
        raise ValueError(f"Unrecognized role location: {url}")
    team, place = split
    if not JAPAN.search(place):
        return None
    foreign = bool(re.search(r"\d+\s+locations?\b", label, re.I))
    return {"source_id": uid, "title": title, "url": url, "team": team, "place": place,
            **extract_details(lines[at + 1:]), "pay": salary({}, foreign, lines[at + 1:])}


def collect_careers():
    tokyo = listed_roles(TOKYO)
    data = fetch(CAREERS, "text/html")
    global_roles = listed_roles(CAREERS, data)
    if not tokyo.keys() <= global_roles.keys():
        raise ValueError("OpenAI's regional and global directories disagree; retry later")
    # Other city, Japan-remote, and multi-location postings can sit outside
    # Tokyo's location filter. Consult their detail metadata for actual coverage.
    try:
        ids = regional_ids(data, global_roles.keys())
    except (KeyError, IndexError, TypeError, ValueError):
        ids = {uid for uid, row in global_roles.items()
               if uid in tokyo or JAPAN.search(row[1]) or re.search(r"\d+\s+locations?\b", row[1], re.I)}
    candidates = {uid: global_roles[uid] for uid in sorted(ids)}
    with ThreadPoolExecutor(max_workers=4) as pool:
        data = [row for row in pool.map(html_role, candidates.items()) if row]
    if not tokyo.keys() <= {row["source_id"] for row in data}:
        raise ValueError("OpenAI Tokyo filter does not match job location details")
    return sorted(data, key=lambda row: (row["title"].casefold(), row["source_id"]))


def collect():
    """Either return a complete company dataset or raise, preserving the last snapshot."""
    try:
        return parse_board(json.loads(fetch(ENDPOINT, "application/json")))
    except (OSError, ValueError) as board_error:
        try:
            return collect_careers()
        except (OSError, ValueError) as careers_error:
            raise RuntimeError(f"OpenAI refresh failed (Ashby: {board_error}; Careers: {careers_error})") from careers_error


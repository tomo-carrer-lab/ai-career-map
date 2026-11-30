"""US jobs published on Anthropic's official Greenhouse board; one bulk request."""
import re
from urllib.parse import urlsplit

import feed_anthropic as gh

_US = re.compile(r"\b(?:United States(?: of America)?|U\.?S\.(?:A\.?)?|USA|US)\b", re.I)
_STATES = set("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR".split())
_CITY = re.compile(r"\b(?:San Francisco|New York(?: City)?|Boston|Seattle|Washington,? D\.?C\.?|Austin,? TX|San Jose,? CA|Mountain View,? CA)\b", re.I)
_CANADA = re.compile(r"\b(?:Canada|CAN|Ontario|British Columbia|Quebec|Alberta|Nova Scotia)\b", re.I)
_PAY_VALUE = re.compile(r"\$\s*[\d,]+(?:\.\d+)?\s*(?:[—–-]|to)\s*\$?\s*[\d,]+(?:\.\d+)?\s*USD\b", re.I)
_STIPEND_USD = re.compile(r"(?:USD\s*\$?\s*([\d,]+)|([\d,]+)\s*USD\b)", re.I)
_EXTRA = {
    "work": r"^(?:what you(?:.ll| will) own|what to expect|sample projects|representative projects)",
    "intro": r"^(?:job description|anthropic fellows program overview|about the team|about the [a-z -]+ team)$",
    "must": r"^(?:minimum requirements|required qualifications|technical skills|candidates must be)$",
    "fit": r"^(?:who you are|about you|what we.re looking for|unique candidate criteria|across the workstreams, you may be a good fit if you|you might be a particularly great fit for this workstream if you)$",
    "plus": r"^(?:preferred requirements|what will make you stand out|it.s a bonus if you(?: have)?)$",
    "off": r"^(?:compensation|annual salary|what we offer|interview process|mentors, research areas,? & past projects|(?:strong )?candidates need not have|role.specific location policy|logistics - fellows program|what this role is not|what we.re not looking for|you don.t need to|we can teach)$",
}
_CUTOFF = re.compile(r"^how we.re different$|^come work with us!?$", re.I)

def _us_segment(place):
    if _US.search(place) or _CITY.search(place):
        return True
    matches = re.findall(r",\s*([A-Z]{2})(?=\s*(?:,|$))", place)
    return bool(_STATES.intersection(matches)) and not _CANADA.search(place)

def _place(post):
    place = post["location"]["name"]
    geo = re.split(r"[;|]", place)
    if any(_us_segment(part.strip()) for part in geo):
        return place
    # Office.location is the ATS's separate country-level metadata. Helps with
    # vague or newly added city names without assuming "Remote" means US.
    offices = post["offices"]
    names = [o["name"] for o in offices if _US.search(o.get("location") or "") or _US.search(o["name"])]
    return " / ".join(dict.fromkeys(names))

def _sections(lines):
    grouped = {key: [] for key in gh.SECTIONS}
    current = "off"
    for line in lines:
        name = line.strip().rstrip(" :：").casefold()
        if _CUTOFF.match(name):
            break
        if (line.startswith("The annual compensation range") or line.startswith("For sales roles, the range provided")
                or name.startswith("deadline to apply:")):
            current = "off"
            continue
        group = None
        if len(name) < 90:
            group = next((k for k, p in _EXTRA.items() if re.search(p, name, re.I)), None)
            if not group:
                group = next((k for k, p in gh.SECTIONS.items() if re.match(p, name, re.I)), None)
        if group:
            current = group
        else:
            grouped[current].append(line)
    return grouped

def _pay(lines, url, sales_team):
    annual = []
    notes = []
    conditional_ote = any("For sales roles" in s and "OTE" in s for s in lines)
    for i, line in enumerate(lines):
        previous = lines[max(0, i-3):i]
        range_match = _PAY_VALUE.search(line)
        if range_match and any(re.search(r"annual salary|annual (?:base )?(?:compensation|pay)|annual (?:OTE|on.target earnings)", s, re.I)
                               for s in [line, *previous]):
            # Preserve levels/locality qualifiers on the amount line or label.
            label = previous[-1].strip(": ") if previous else ""
            if label.lower() not in ("annual salary", "") and len(label) < 115 and label not in line:
                line = label + " " + line
            annual.append(line)
        if re.search(r"\bstipend\b", line, re.I) and re.search(r"weekly|per week", line, re.I):
            match = _STIPEND_USD.search(line)
            if match:
                number = match.group(1) or match.group(2)
                notes.append(f"米国の週額給付金 {number} USD")
    if annual:
        text = "米国の年額 " + " ／ ".join(dict.fromkeys(annual))
        if conditional_ote and sales_team:
            text += "。営業職のレンジはコミッション・賞与の目標額を含むOTE。"
        return {"status": "disclosed", "text": text, "source": url}
    if notes:
        return {"status": "disclosed", "text": " ／ ".join(dict.fromkeys(notes)), "source": url}
    # If the board changes its pay template, show a scope-aware review status.
    pay_hint = any(re.search(r"\b(?:salary|compensation range|pay range|stipend|hourly pay)\b", s, re.I)
                   and not re.search(r"competitive compensation", s, re.I) for s in lines)
    return {"status": "unverified" if pay_hint else "unlisted",
            "text": "米国勤務の金額・単位は公式求人で要確認。" if pay_hint else "米国勤務の給与額は公式求人に掲載なし。",
            "source": url}

def _row(post, place):
    url = post["absolute_url"]
    if urlsplit(url).hostname not in {"job-boards.greenhouse.io", "boards.greenhouse.io", "www.anthropic.com", "anthropic.com"}:
        raise ValueError("Unexpected Anthropic job URL")
    lines = gh._lines(post["content"])
    if len(lines) < 3:
        raise ValueError("Incomplete Anthropic job description")
    groups = _sections(lines)
    work = groups["work"] or groups["intro"]
    source_text = []
    mission = False
    for line in lines:
        if _CUTOFF.match(line):
            break
        if line.casefold() == "about anthropic":
            mission = True
            continue
        if mission and line.startswith(("Anthropic’s mission", "Anthropic's mission")):
            mission = False
            continue
        mission = False
        source_text.append(line)
    if not work:
        work = [s for s in source_text[:4] if len(s) >= 88]
    must = groups["must"] + ["募集が示す人物像（原文） " + s for s in groups["fit"]]
    must += [s for s in groups["logistics"] if re.match(r"(?:minimum education|required field of study):", s, re.I)]
    exp = [label + " " + s for k, label in [("must", "応募条件"), ("fit", "人物像の目安"), ("plus", "歓迎")]
           for s in groups[k] if gh.EXPERIENCE.search(s)]
    dates = [s for s in source_text if re.search(r"\bapply (?:here )?by (?:January|February|March|April|May|June|July|August|September|October|November|December)\b", s, re.I)]
    return {"source_id": str(post["id"]), "title": " ".join(post["title"].split()), "url": url,
            "place": place, "team": " / ".join(d["name"] for d in post["departments"]),
            "work": list(dict.fromkeys(work)), "must": list(dict.fromkeys(must)),
            "plus": list(dict.fromkeys(groups["plus"])), "experience": exp,
            "elig": list(dict.fromkeys(dates)), "pay": _pay(lines, url, any(d["name"] == "Sales" for d in post["departments"])),
            "source_text": source_text, "source_updated_at": post.get("updated_at", ""),
            "source_revision": gh._revision(post, lines)}

def collect():
    payload = gh._fetch(gh.API + "?content=true")
    jobs = payload["jobs"]
    if not isinstance(jobs, list) or not jobs or len(jobs) != payload["meta"]["total"]:
        raise ValueError("Incomplete Anthropic Greenhouse directory")
    if len({j["id"] for j in jobs}) != len(jobs):
        raise ValueError("Duplicate Greenhouse posting IDs")
    results = []
    for post in jobs:
        if not post.get("internal_job_id"):
            continue
        if not isinstance(post.get("location"), dict) or not post["location"].get("name") or not isinstance(post.get("offices"), list):
            raise ValueError("Incomplete Anthropic location metadata")
        place = _place(post)
        if place:
            results.append(_row(post, place))
    return results

"""US openings and location-specific pay, from OpenAI's public Ashby board."""
import hashlib
import json
import re
from urllib.parse import urlsplit

import feed_openai as official


US_COUNTRIES = {"us", "usa", "united states", "united states of america"}
US_NAME = re.compile(r"\b(?:united states(?: of america)?|u\.?s\.?a?\.?|san francisco|new york(?: city)?|seattle|washington[,]? d\.?c\.?|mountain view)\b", re.I)
OTHER_MARKET = re.compile(r"\b(?:london|united kingdom|uk|toronto|ontario|vancouver|canada|dublin|ireland|munich|germany|singapore|tokyo|japan|sydney|australia)\b", re.I)
PERIOD = {"1 YEAR": "年", "1 MONTH": "月", "1 WEEK": "週", "1 DAY": "日", "1 HOUR": "時間"}
OTE = re.compile(r"\bOTE\b|\bon[\s-]+target[\s-]+earnings\b", re.I)
ALT_HEADER = re.compile(r"^(?:we expect you to|ideal candidate|you (?:may|might|could|will) (?:be a (?:strong |great |good )?fit|thrive)(?:[^.!?]{0,65})?|required qualifications|what we seek|who you are)$", re.I)
BOILERPLATE = re.compile(r"^(?:about openai|openai (?:us|global) applicant privacy policy|equal opportunity)\s*$", re.I)


def market(location):
    address = location.get("address") or {}
    address = address.get("postalAddress") or address
    name = str(location.get("location") or address.get("addressLocality") or "").strip()
    country = str(address.get("addressCountry") or "").strip().casefold()
    return name, country in US_COUNTRIES if country else bool(US_NAME.search(name))


def role_terms(job):
    lines = official.paragraphs(job)
    if not lines:
        raise ValueError("Missing official OpenAI job description")
    # Employer and application boilerplate can include age/disability/education
    # phrases unrelated to this opening. Keep actual duties and prerequisites.
    start = next((i for i, s in enumerate(lines) if re.fullmatch(r"about (?:the team|the role|this role)", s, re.I)), 0)
    end = next((i for i, s in enumerate(lines) if i > start and BOILERPLATE.fullmatch(s.strip(":# "))), len(lines))
    role = lines[start:end]
    normalized = []
    for line in role:
        header = line.strip().rstrip(": .…").replace("’", "'")
        if ALT_HEADER.fullmatch(header) or header.casefold() in {"you'll bring", "what makes you a fit"}:
            normalized.append("Qualifications")
        elif header.casefold() == "strongly preferred":
            normalized.append("Preferred Qualifications")
        elif header.casefold() in {"what success looks like", "what success looks like in this role", "working style", "why this team"}:
            normalized.append("About the Team")
        else:
            normalized.append(line)
    details = official.extract_details(normalized)
    if not details["must"]:
        # Some postings describe the candidate directly in standalone sentences.
        details["must"] = "\n".join(s for s in role if re.match(r"^(?:Have (?:\d|experience|strong)|You are a[n ]|You have |Bring .*experience|We['’]re hiring .+ with .+experience)", s))
    if not details["experience"]:
        details["experience"] = "\n".join(s for s in role if official.YEARS.search(s) and re.search(r"(?:experience|leadership|in a |leading|engineering|managing)", s, re.I))
    source = "\n".join(role)
    details["source_text"] = source
    details["source_revision"] = hashlib.sha256(source.encode("utf-8")).hexdigest()
    return details


def money(part):
    numbers = [n for n in (part.get("minValue"), part.get("maxValue")) if isinstance(n, (int, float))]
    if not numbers or not part.get("currencyCode"):
        return ""
    values = "–".join(f"{n:,.0f}" if float(n).is_integer() else f"{n:,}" for n in dict.fromkeys(numbers))
    interval = part.get("interval")
    return f"{part['currencyCode']} {values}" + (f"／{PERIOD.get(interval, interval)}" if interval and interval != "NONE" else "")


def compensation(job, us_only):
    # An unlabelled USD range can cover another country. Require a US-only
    # posting or a US location named in that specific tier/compensation item.
    if job.get("shouldDisplayCompensationOnJobPostings") is False:
        return {"status": "unlisted", "text": "公式求人票に米国勤務の給与額の記載なし"}
    applicable, ambiguous = [], []
    bands = []
    for tier in (job.get("compensation") or {}).get("compensationTiers") or []:
        label = tier.get("title") or ""
        parts = tier.get("components") or []
        for part in parts:
            kind = str(part.get("compensationType") or "").lower()
            if kind not in {"salary", "ontargetearnings", "ote"}:
                continue
            amount = money(part)
            if not amount:
                continue
            context = " ".join([label, tier.get("tierSummary") or "", part.get("summary") or ""])
            us_context, foreign_context = bool(US_NAME.search(context)), bool(OTHER_MARKET.search(context))
            if foreign_context and not us_context:
                continue
            is_ote = kind in {"ontargetearnings", "ote"} or bool(OTE.search(context))
            caption = "目標達成時報酬（OTE）" if is_ote else "基本給"
            value = (label + " ｜ " if label else "") + caption + " " + amount
            if foreign_context or not (us_only or us_context):
                ambiguous.append(value)
                continue
            extras = []
            for component in parts:
                comp_type = str(component.get("compensationType") or "").lower()
                if comp_type.startswith("equity"):
                    extras.append("株式報酬あり")
                elif comp_type == "commission":
                    comm = money(component)
                    extras.append("歩合 " + comm if comm else "歩合あり")
                elif comp_type == "bonus":
                    extras.append("賞与あり")
            applicable.append(value + ("（" + "・".join(dict.fromkeys(extras)) + "）" if extras else ""))
            bands.append({"scope": label or "米国募集", "type": "ote" if is_ote else "base", "currency":part["currencyCode"],
                          "period":part.get("interval"), "min":part.get("minValue"), "max":part.get("maxValue")})
    if applicable:
        return {"status":"disclosed", "text":" / ".join(dict.fromkeys(applicable)), "bands":bands}
    if ambiguous:
        return {"status":"unverified", "text":"米国への適用は未確認。複数国向け求人の掲載額 " + " / ".join(dict.fromkeys(ambiguous))}
    return {"status":"unlisted", "text":"公式求人票に米国勤務の給与額の記載なし"}


def parse_board(payload):
    if str(payload.get("apiVersion")) != "1" or not isinstance(payload.get("jobs"), list):
        raise ValueError("Unexpected OpenAI/Ashby board schema")
    if payload.get("hasMore") or payload.get("nextCursor"):
        raise ValueError("Incomplete OpenAI/Ashby board")
    rows = {}
    for job in payload["jobs"]:
        if not isinstance(job, dict) or not isinstance(job.get("isListed"), bool):
            raise ValueError("Malformed OpenAI posting")
        if not job["isListed"]:
            continue
        locations = [market(loc) for loc in [job, *(job.get("secondaryLocations") or [])]]
        if not all(name for name, _ in locations):
            raise ValueError("Missing official location label")
        us = list(dict.fromkeys(name for name, domestic in locations if domestic))
        if not us:
            continue
        other = list(dict.fromkeys(name for name, domestic in locations if not domestic))
        url = urlsplit(job["jobUrl"])
        match = re.fullmatch(r"/openai/([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})/?", url.path, re.I)
        if url.scheme != "https" or url.hostname != "jobs.ashbyhq.com" or not match or not job.get("title"):
            raise ValueError("Malformed official US job URL or title")
        uid = match[1].lower()
        if uid in rows:
            raise ValueError("Duplicate OpenAI US posting ID: " + uid)
        row = {"source_id": uid, "title": job["title"], "url": "https://jobs.ashbyhq.com/openai/" + uid,
               "team": job.get("team") or job.get("department") or "", "place": " / ".join(us),
               **role_terms(job), "pay": compensation(job, not other)}
        if other:
            row["also"] = " / ".join(other)
        rows[uid] = row
    if not rows:
        raise ValueError("Received zero USA listings; keep previous snapshot")
    return sorted(rows.values(), key=lambda row: (row["title"].casefold(), row["source_id"]))


def collect():
    return parse_board(json.loads(official.fetch(official.ENDPOINT, "application/json")))


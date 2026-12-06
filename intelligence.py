"""Capture the best displayed Intelligence Index per lab in AA's public table."""
from html.parser import HTMLParser
from urllib.request import urlopen

URL = "https://artificialanalysis.ai/leaderboards/models"
LABS = {"OpenAI", "Anthropic", "Google", "Meta"}


class Leaderboard(HTMLParser):
    def __init__(self):
        super().__init__()
        self.cells = []
        self.cell = None
        self.lab = ""
        self.index_table = False
        self.best = {}

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.cells, self.lab = [], ""
        elif tag in ("td", "th"):
            self.cell = []
        elif tag == "img" and self.cell is not None and not self.cells:
            self.lab = dict(attrs).get("alt", "")

    def handle_data(self, value):
        if self.cell is not None:
            self.cell.append(value)

    def handle_endtag(self, tag):
        if tag in ("th", "td") and self.cell is not None:
            self.cells.append(" ".join("".join(self.cell).split()))
            self.cell = None
        elif tag == "table":
            self.index_table = False
        elif tag == "tr" and len(self.cells) > 1:
            model, value = self.cells[:2]
            if value == "Artificial Analysis Intelligence Index":
                self.index_table = True
            if self.index_table and self.lab in LABS and value.replace(".", "", 1).isdigit():
                score = float(value)
                if self.lab not in self.best or score > self.best[self.lab]["score"]:
                    self.best[self.lab] = {"company": self.lab, "model": model, "score": score}


def collect(stamp, document=None):
    if document is None:
        with urlopen(URL, timeout=25) as response:
            document = response.read().decode()
    parser = Leaderboard()
    parser.feed(document)
    if set(parser.best) != LABS:
        raise ValueError("Missing company or Intelligence Index column")
    return {"date":stamp[:10], "rows":sorted(parser.best.values(), key=lambda row:-row["score"])}

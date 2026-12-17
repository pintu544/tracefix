#!/usr/bin/env python3
"""Regenerate the three TraceFix summary graphics from bench-summary.json.

    python3 screenshots/make_graphics.py

Writes screenshots/tracefix-bench.png, tracefix-runs.png, tracefix-spans.png
(1600x900, dark style). Every number is read from bench-summary.json; the
script refuses to draw if the file is internally inconsistent, and refuses
to save any image whose text would overflow its box (no silent clipping).

Naming rule: the request goes to the Fireworks Nexus router alias `auto`.
`auto` is a router, not a model; the served model is whatever the responses
report in bench-summary.json `servedModels`.
"""
import json
import pathlib
from datetime import datetime

from PIL import Image, ImageDraw, ImageFont

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
W, H = 1600, 900
MARGIN = 64

BG = (16, 16, 21)
PANEL = (24, 26, 38)
PANEL_EDGE = (44, 46, 62)
RULE = (40, 43, 58)
FG = (240, 240, 245)
MUTED = (160, 165, 180)
DIM = (175, 178, 192)
ACCENT = (167, 139, 250)
PILL = (42, 34, 74)
RED = (248, 113, 113)
GREEN = (74, 222, 128)

FONT_DIRS = ["/usr/share/fonts/truetype/noto/", "/usr/share/fonts/truetype/dejavu/"]
FONT_FILES = {
    "regular": ["NotoSans-Regular.ttf", "DejaVuSans.ttf"],
    "semibold": ["NotoSans-SemiBold.ttf", "DejaVuSans-Bold.ttf"],
    "bold": ["NotoSans-Bold.ttf", "DejaVuSans-Bold.ttf"],
    "mono": ["NotoSansMono-Regular.ttf", "DejaVuSansMono.ttf"],
}


def font(kind, size):
    for name in FONT_FILES[kind]:
        for base in FONT_DIRS:
            p = pathlib.Path(base) / name
            if p.exists():
                return ImageFont.truetype(str(p), size)
    raise SystemExit(f"no {kind} font found in {FONT_DIRS}")


class Canvas:
    """Image + draw helpers that fail loudly if any text leaves its box."""

    def __init__(self):
        self.img = Image.new("RGB", (W, H), BG)
        self.d = ImageDraw.Draw(self.img)

    def _check(self, bbox, box, text):
        x0, y0, x1, y1 = box
        if bbox[0] < x0 or bbox[1] < y0 or bbox[2] > x1 or bbox[3] > y1:
            raise SystemExit(f"text overflows its box: {text!r} bbox={bbox} box={box}")

    @staticmethod
    def _glyphs(text, fnt):
        """Refuse characters the font would draw as a missing-glyph box (tofu)."""
        notdef = bytes(fnt.getmask("\U000F0000"))
        for ch in set(text) - {" "}:
            if bytes(fnt.getmask(ch)) == notdef:
                raise SystemExit(f"font {fnt.getname()} has no glyph for {ch!r} in {text!r}")

    def text(self, xy, text, fnt, fill, box=(MARGIN, 0, W - MARGIN, H), anchor="la"):
        self._glyphs(text, fnt)
        self._check(self.d.textbbox(xy, text, font=fnt, anchor=anchor), box, text)
        self.d.text(xy, text, font=fnt, fill=fill, anchor=anchor)

    def runs(self, xy, parts, fnt, box=(MARGIN, 0, W - MARGIN, H)):
        """Draw [(text, color), ...] left to right on one baseline-aligned line."""
        x, y = xy
        for text, fill in parts:
            self.text((x, y), text, fnt, fill, box)
            x += self.d.textlength(text, font=fnt)
        return x

    def width(self, text, fnt):
        return self.d.textlength(text, font=fnt)

    def pill(self, text, y=48):
        f = font("regular", 20)
        w = self.width(text, f)
        self.d.rounded_rectangle((MARGIN, y, MARGIN + w + 36, y + 39), radius=20, fill=PILL)
        self.text((MARGIN + 18, y + 20), text, f, ACCENT, anchor="lm")

    def panel(self, box):
        self.d.rounded_rectangle(box, radius=18, fill=PANEL, outline=PANEL_EDGE, width=1)

    def save(self, name):
        out = HERE / name
        self.img.save(out, optimize=True)
        print(f"wrote {out.relative_to(ROOT)} {self.img.size[0]}x{self.img.size[1]}")


def load():
    s = json.loads((ROOT / "bench-summary.json").read_text())
    b, a, runs = s["before"], s["after"], s["perRun"]
    served = s["servedModels"]
    if len(served) != 1:
        raise SystemExit(f"expected exactly one served model, got {served}")
    model = served[0]
    for r in runs:
        for side in ("before", "after"):
            if r[side]["servedModels"] != [model]:
                raise SystemExit(f"run served {r[side]['servedModels']}, summary says {model}")
            if r[side]["passed"] != r[side]["total"]:
                raise SystemExit("a run has failing verdicts; graphics claim 6/6 every run")
    pct = round((1 - a["totalTokens"] / b["totalTokens"]) * 100)
    if pct != s["tokenReductionPct"]:
        raise SystemExit(f"tokenReductionPct {s['tokenReductionPct']} != computed {pct}")
    calls = sum(r[side]["modelCalls"] for r in runs for side in ("before", "after"))
    date = datetime.fromisoformat(s["generatedAt"].replace("Z", "+00:00"))
    return {
        "s": s, "b": b, "a": a, "runs": runs, "model": model, "pct": pct, "calls": calls,
        "requested": s["requestedModel"], "provider": s["provider"],
        "date": f"{date.day} {date:%b %Y}",
    }


def secs(ms):
    return f"{ms / 1000:.1f} s"


def bench(D):
    b, a = D["b"], D["a"]
    c = Canvas()
    c.pill(f"TraceFix · Nexus re-bench · {D['date']}")
    title = font("bold", 56)
    c.runs((MARGIN, 120), [("Same verdicts. ", FG), (f"{D['pct']}% fewer tokens.", ACCENT)], title)
    sub = font("regular", 23)
    c.text((MARGIN, 200), f"Paired bench, median of {D['s']['runs']} runs · real provider token usage · Sentry-traced", sub, MUTED)
    c.text((MARGIN, 234), f"{D['provider']}: requested router {D['requested']} -> served {D['model']} (all {D['calls']} calls)", sub, MUTED)

    top, bottom = 284, 830
    c.panel((MARGIN, top, W - MARGIN, bottom))
    left, right = MARGIN + 60, W - MARGIN - 60
    col_b = 990
    head = font("semibold", 25)
    cell = font("regular", 27)
    cell_b = font("semibold", 27)
    y = top + 54
    c.text((left, y), "Metric (median)", head, MUTED, anchor="lm")
    c.text((col_b, y), "Before fix", head, MUTED, anchor="rm")
    c.text((right, y), "After fix", head, MUTED, anchor="rm")
    rows = [
        ("Source reads", str(b["sourceReads"]), RED, f"{a['sourceReads']} (+{a['cacheHits']} cache hits)"),
        ("Model calls", str(b["modelCalls"]), RED, str(a["modelCalls"])),
        ("Prompt tokens", str(b["promptTokens"]), FG, str(a["promptTokens"])),
        ("Total tokens", str(b["totalTokens"]), RED, f"{a['totalTokens']} (-{D['pct']}%)"),
        ("Model latency (summed)", secs(b["latencyMs"]), FG, secs(a["latencyMs"])),
        ("Verdicts correct", b["passed"], FG, a["passed"]),
    ]
    row_h = 68
    y = top + 92
    for label, bv, bcol, av in rows:
        c.d.line((left - 24, y, right + 24, y), fill=RULE, width=1)
        mid = y + row_h // 2
        c.text((left, mid), label, cell, FG, anchor="lm")
        c.text((col_b, mid), bv, cell, bcol, anchor="rm")
        c.text((right, mid), av, cell_b, GREEN, anchor="rm")
        y += row_h
    c.d.line((left - 24, y, right + 24, y), fill=RULE, width=1)
    note = font("regular", 20)
    c.text((MARGIN, 862), f"6 synthetic claims · 1 served model · {D['s']['runs']} runs — mechanism shown, not a universal number",
           note, MUTED, anchor="lm")
    c.save("tracefix-bench.png")


def runs_chart(D):
    c = Canvas()
    c.pill(f"Per-run total tokens · {len(D['runs'])} paired runs")
    c.runs((MARGIN, 120), [("Every run: ", FG), ("before vs after", ACCENT)], font("bold", 56))
    c.text((MARGIN, 200), f"Real provider usage tokens · served {D['model']} via router {D['requested']} · verdicts 6/6 every run, both versions",
           font("regular", 23), MUTED)

    top, bottom = 260, 790
    c.panel((MARGIN, top, W - MARGIN, bottom))
    bars = []
    for i, r in enumerate(D["runs"], 1):
        bars.append((f"Run {i} before", r["before"]["totalTokens"], RED))
        bars.append((f"Run {i} after", r["after"]["totalTokens"], GREEN))
    label_f, val_f = font("regular", 25), font("bold", 25)
    x0 = 380
    val_room = 110
    x_max = W - MARGIN - 40 - val_room
    vmax = max(v for _, v, _ in bars)
    bar_h, gap = 46, 24
    y = top + (bottom - top - (len(bars) * bar_h + (len(bars) - 1) * gap)) // 2
    panel_box = (MARGIN, top, W - MARGIN, bottom)
    for label, v, col in bars:
        x1 = x0 + (x_max - x0) * v / vmax
        c.d.rounded_rectangle((x0, y, x1, y + bar_h), radius=8, fill=col)
        mid = y + bar_h // 2
        c.text((x0 - 20, mid), label, label_f, DIM, box=panel_box, anchor="rm")
        c.text((x1 + 20, mid), str(v), val_f, FG, box=panel_box, anchor="lm")
        y += bar_h + gap
    b, a = D["b"], D["a"]
    c.text((MARGIN, 845), f"Median {b['totalTokens']} -> {a['totalTokens']} (-{D['pct']}%) · summed model latency {secs(b['latencyMs'])} -> {secs(a['latencyMs'])}",
           font("regular", 28), MUTED, anchor="lm")
    c.save("tracefix-runs.png")


def spans(D):
    c = Canvas()
    c.pill("Schematic · not a dashboard screenshot")
    c.runs((MARGIN, 120), [("The same source, read ", FG), ("4 times", RED)], font("bold", 56))
    c.text((MARGIN, 200), "Schematic of the gen_ai span tree, drawn from the code — real Sentry dashboard screenshots go in the post",
           font("regular", 23), MUTED)

    mono = font("mono", 19)
    gap = 32
    pw = (W - 2 * MARGIN - gap) // 2
    top, bottom = 252, 796
    L = (MARGIN, top, MARGIN + pw, bottom)
    R = (MARGIN + pw + gap, top, W - MARGIN, bottom)
    req = D["requested"]
    chat = f"gen_ai.chat chat {req}"

    def tree(box, lines):
        c.panel(box)
        inner = (box[0] + 22, box[1] + 10, box[2] - 22, box[3] - 10)
        y = box[1] + 30
        for indent, text, col in lines:
            c.text((inner[0] + indent * 26, y), text, mono, col, box=inner)
            y += 35 if text else 10

    # Before: one read + one chat per claim, in TASKS order (src/agent.js).
    order = ["src/pricing", "src/pricing", "src/pricing", "src/limits", "src/sla", "src/pricing"]
    before = [(0, "gen_ai.invoke_agent claimcheck before-fix (live)", FG)]
    for src in order:
        before += [(1, f"gen_ai.execute_tool read_source {src}", DIM), (2, chat, DIM)]
    b = D["b"]
    before += [(0, "", FG), (0, f"{b['sourceReads']} reads · {b['modelCalls']} chats · {b['passed']} over {D['s']['runs']} runs", RED)]
    tree(L, before)

    a = D["a"]
    after = [(0, "gen_ai.invoke_agent claimcheck after-fix (live)", FG),
             (1, "gen_ai.execute_tool read_source src/pricing", DIM)]
    after += [(1, "gen_ai.execute_tool read_source (cache hit)", DIM)] * a["cacheHits"]
    after += [(2, f"{chat} (4 claims grouped)", GREEN),
              (1, "gen_ai.execute_tool read_source src/limits", DIM), (2, chat, DIM),
              (1, "gen_ai.execute_tool read_source src/sla", DIM), (2, chat, DIM),
              (0, "", FG),
              (0, f"{a['sourceReads']} reads + {a['cacheHits']} cache hits · {a['modelCalls']} chats · {a['passed']} over {D['s']['runs']} runs", GREEN)]
    tree(R, after)

    note = font("regular", 20)
    c.text((MARGIN, 828), f"“chat {req}” = span named for the requested Nexus router alias {req} (a router, not a model).",
           note, MUTED, anchor="lm")
    c.text((MARGIN, 862), f"gen_ai.response.model on every chat span: {D['model']} (all {D['calls']} calls).",
           note, MUTED, anchor="lm")
    c.save("tracefix-spans.png")


def main():
    D = load()
    bench(D)
    runs_chart(D)
    spans(D)


if __name__ == "__main__":
    main()

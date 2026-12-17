#!/usr/bin/env python3
"""Build a DRAFT TraceFix demo slideshow synced to demo/narration.mp3.

Draft only: slides 3 and 5 must be replaced with real Sentry dashboard
capture (see ../SCREENSHOTS.md) before this is submittable. A DRAFT footer
is burned in so the draft cannot be uploaded by mistake. Remove the footer
and swap the slides for the final cut; keep total <= 3:00.
"""
import pathlib, subprocess, tempfile
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
W, H = 1920, 1080
BG, FG, MUTED, ACCENT = (10, 10, 16), (240, 240, 245), (160, 165, 180), (167, 139, 250)

def font(size, bold=False):
    names = ["DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"]
    for base in ("/usr/share/fonts/truetype/dejavu/", "/usr/share/fonts/"):
        for n in names:
            p = pathlib.Path(base) / n
            if p.exists():
                return ImageFont.truetype(str(p), size)
    return ImageFont.load_default()

def card(title, lines, path):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    d.text((140, 150), title, font=font(72, True), fill=FG)
    y = 300
    for line in lines:
        d.text((140, y), line, font=font(44), fill=MUTED)
        y += 78
    d.text((140, H - 90), "DRAFT - replace with Sentry dashboard capture before submitting",
           font=font(32), fill=ACCENT)
    img.save(path)
    return path

def graphic(src, path):
    img = Image.open(ROOT / src).convert("RGB").resize((W, H))
    d = ImageDraw.Draw(img)
    d.rectangle((0, H - 84, W, H), fill=BG)
    d.text((60, H - 70), "DRAFT - replace with Sentry dashboard capture before submitting",
           font=font(32), fill=ACCENT)
    img.save(path)
    return path

# (slide builder, narration paragraph word count) - durations scale to audio
SLIDES = [
    (lambda p: graphic("screenshots/tracefix-bench.png", p), 40),
    (lambda p: card("The setup", ["6 claims - 3 sources", "4 claims point at src/pricing",
                                  "2 claims false on purpose", "ClaimCheck = prior work; tracing + fix = this challenge"], p), 61),
    (lambda p: graphic("screenshots/tracefix-spans.png", p), 60),
    (lambda p: card("The fix", ["Per-run source cache in the tool layer",
                                 "Claims grouped by source: source sent once",
                                 "Grouping cuts the tokens; cache cuts repeat reads"], p), 67),
    (lambda p: graphic("screenshots/tracefix-runs.png", p), 75),
    (lambda p: card("Honest limits", ["6 synthetic claims - 1 model - 3 runs",
                                       "Mechanism proven, not a universal 44%",
                                       "github.com/pintu544/tracefix  #sentrychallenge"], p), 36),
]

def main():
    audio = ROOT / "demo/narration.mp3"
    dur = float(subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "csv=p=0", str(audio)], text=True))
    total_words = sum(w for _, w in SLIDES)
    with tempfile.TemporaryDirectory() as td:
        td = pathlib.Path(td)
        concat = []
        for i, (build, words) in enumerate(SLIDES):
            slide = build(td / f"slide{i}.png")
            secs = dur * words / total_words
            concat.append(f"file '{slide}'\nduration {secs:.2f}")
        concat.append(f"file '{td}/slide{len(SLIDES)-1}.png'")
        (td / "concat.txt").write_text("\n".join(concat) + "\n")
        out = ROOT / "demo/tracefix-demo-draft.mp4"
        subprocess.run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(td / "concat.txt"),
                        "-i", str(audio), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", "30",
                        "-c:a", "aac", "-t", f"{dur:.2f}", str(out)], check=True,
                       capture_output=True, text=True)
        print(f"{out} audio={dur:.1f}s")

if __name__ == "__main__":
    main()

"""Render the profile cards (navy theme) and README.md from config.json + data.json.

Usage: python scripts/render.py        (standard library only)
"""
import datetime as dt
import json
import textwrap
from html import escape
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
ASSETS = ROOT / "assets"

cfg = json.loads((HERE / "config.json").read_text(encoding="utf-8"))
data = json.loads((HERE / "data.json").read_text(encoding="utf-8"))
icons = json.loads((HERE / "icons.json").read_text(encoding="utf-8"))

# levels = 5 shades from "empty" to "brightest"
THEMES = {
    "dark": dict(bg="#0a1128", tile="#111c3f", border="#1f3566", text="#f1f5ff",
                 muted="#9fb0d6", accent="#6ea8fe",
                 levels=["#14224a", "#1b3a7a", "#2555b0", "#3b7be8", "#8fbcff"]),
    "light": dict(bg="#f5f8ff", tile="#e7eefc", border="#c3d2f2", text="#0b1740",
                  muted="#4a5a85", accent="#0b2a80",
                  levels=["#dbe5fa", "#a9c0ee", "#6b8fdc", "#2c55b8", "#001f6b"]),
}
W = 900
FONT = "ui-monospace,SFMono-Regular,'JetBrains Mono',Consolas,Menlo,monospace"

PIXEL = {
    "A": "01110 10001 10001 11111 10001 10001 10001",
    "E": "11111 10000 10000 11110 10000 10000 11111",
    "H": "10001 10001 10001 11111 10001 10001 10001",
    "I": "11111 00100 00100 00100 00100 00100 11111",
    "N": "10001 11001 11001 10101 10011 10011 10001",
    "T": "11111 00100 00100 00100 00100 00100 00100",
    " ": "000 000 000 000 000 000 000",
}


def text(x, y, s, fill, size=16, weight=400, anchor="start"):
    return (f'<text x="{x}" y="{y}" fill="{fill}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}">{escape(str(s))}</text>')


def rect(x, y, w, h, fill, rx=2, extra=""):
    return f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rx}" fill="{fill}" {extra}/>'


def dots(t, right, y):
    cols = [t["levels"][i] for i in (0, 0, 1, 1, 2, 2, 3, 3, 4)]
    return "".join(rect(right - 9 * 14 + i * 14, y, 10, 10, c) for i, c in enumerate(cols))


def title(t, label, note=""):
    out = "".join(rect(26 + c * 7, 28 + r * 7, 5, 5, t["accent"], 1)
                  for r in range(3) for c in range(3) if (r + c) % 2 == 0)
    out += text(58, 45, label, t["text"], 21, 700)
    return out + (text(W - 28, 43, note, t["muted"], 14, anchor="end") if note else dots(t, W - 24, 32))


def svg(t, h, body, label, w=W):
    css = (f"text{{font-family:{FONT}}}"
           ".tw{animation:tw 3.2s ease-in-out infinite}@keyframes tw{50%{opacity:.55}}"
           ".bl{animation:bl 1.1s steps(1) infinite}@keyframes bl{50%{opacity:0}}"
           "@media(prefers-reduced-motion:reduce){.tw,.bl{animation:none}}")
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" role="img">'
            f'<title>{escape(label)}</title><style>{css}</style>'
            f'<rect x="1" y="1" width="{w - 2}" height="{h - 2}" rx="14" fill="{t["bg"]}" stroke="{t["border"]}" stroke-width="1.5"/>'
            f'{body}</svg>')


def header(t):
    b = ""
    avatar = data.get("avatar")
    if avatar:  # 40x40 brightness levels produced by fetch.py
        for r, row in enumerate(avatar):
            for c, v in enumerate(row):
                b += rect(26 + c * 5.8, 26 + r * 5.8, 4.8, 4.8, t["levels"][int(v)], 1)
    else:  # monogram until the first workflow run
        glyphs = [PIXEL[ch].split() for ch in cfg["monogram"]]
        for r in range(17):
            for c in range(17):
                on = False
                for i, g in enumerate(glyphs):
                    gc, gr = c - 3 - i * 6, r - 5
                    on |= 0 <= gr < 7 and 0 <= gc < 5 and g[gr][gc] == "1"
                b += rect(26 + c * 13.7, 26 + r * 13.7, 11.5, 11.5, t["levels"][4 if on else 0])
    x0 = 292
    b += text(x0, 46, ">_", t["accent"], 20, 700) + text(x0 + 36, 46, "@" + cfg["username"], t["muted"], 17)
    b += rect(x0 + 40 + len(cfg["username"]) * 10.4 + 10, 32, 9, 17, t["accent"], 1, 'class="bl"')
    b += dots(t, W - 24, 32)
    cols = [PIXEL[ch].split() for ch in cfg["bigTitle"]]
    total = sum(len(g[0]) + 1 for g in cols) - 1
    cell = (W - 26 - x0) / total
    col = 0
    for g in cols:
        for c in range(len(g[0]) + 1):
            if col >= total:
                break
            for r in range(7):
                on = c < len(g[0]) and g[r][c] == "1"
                fill, extra = (t["levels"][4], "") if on else (t["levels"][0], 'opacity=".45"')
                b += rect(x0 + col * cell, 66 + r * 19, cell - 2, 16, fill, 2, extra)
            col += 1
    b += text(x0, 228, cfg["role"], t["text"], 17, 700)
    b += text(x0, 260, "◉ " + cfg["location"], t["muted"], 15)
    b += text(W - 28, 260, "Visit portfolio ↗", t["accent"], 15, 700, "end")
    return svg(t, 284, b, f'{cfg["name"]} — {cfg["role"]} · {cfg["location"]}')


def about(t):
    b = title(t, "About me", "$ cat about.md")
    for i, line in enumerate(cfg["about"]):
        b += text(30, 88 + i * 32, "▸", t["accent"], 16, 700) + text(54, 88 + i * 32, line, t["text"], 16)
    return svg(t, 92 + len(cfg["about"]) * 32, b, "About me — " + " ".join(cfg["about"]))


def commits(t):
    b = title(t, "Recent commits", "$ git log --all --graph")
    items = data.get("commits", [])[:6]
    for i, c in enumerate(items):
        y = 86 + i * 54
        if i < len(items) - 1:
            b += rect(35, y - 2, 2, 54, t["levels"][2])
        b += rect(30, y - 10, 12, 12, t["levels"][4 if i == 0 else 2])
        when = dt.datetime.fromisoformat(c["date"].replace("Z", "+00:00")).astimezone(dt.timezone(dt.timedelta(hours=7)))
        msg = c["message"] if len(c["message"]) <= 74 else c["message"][:73] + "…"
        b += text(60, y, c["sha"], t["accent"], 15, 700) + text(150, y, c["repo"] + " / " + c["branch"], t["text"], 15, 700)
        b += text(W - 28, y, when.strftime("%d %b %Y %H:%M GMT+7"), t["muted"], 13, anchor="end")
        b += text(150, y + 22, msg, t["muted"], 14)
    label = "; ".join(f'{c["repo"]}: {c["message"]}' for c in items)
    return svg(t, 80 + len(items) * 54, b, "Recent commits — " + label)


def stack(t):
    b = title(t, "Tech stack")
    for i, (name, key) in enumerate(cfg["stack"]):
        x, y = 26 + (i % 6) * 143, 70 + (i // 6) * 118
        b += rect(x, y, 133, 108, t["tile"], 10)
        if key in icons:
            b += f'<g transform="translate({x + 45},{y + 16}) scale(1.8)"><path fill="{t["text"]}" d="{icons[key]}"/></g>'
        elif key == "db":
            b += (f'<g fill="none" stroke="{t["text"]}" stroke-width="3.5"><ellipse cx="{x + 66}" cy="{y + 24}" rx="18" ry="7"/>'
                  f'<path d="M{x + 48} {y + 24}v28c0 9 36 9 36 0v-28M{x + 48} {y + 38}c0 9 36 9 36 0"/></g>')
        else:
            b += text(x + 66, y + 48, "</>", t["text"], 24, 700, "middle")
        b += text(x + 66, y + 90, name, t["text"], 14, 700, "middle")
    rows = (len(cfg["stack"]) + 5) // 6
    return svg(t, 70 + rows * 118 + 12, b, "Tech stack — " + ", ".join(n for n, _ in cfg["stack"]))


def waiting(t, y, w=W):
    return text(w / 2, y, "Waiting for the first workflow run…", t["muted"], 14, anchor="middle")


def stats(t):
    w = 445
    b = "".join(rect(24 + c * 7, 46 - h * 5, 5, h * 5, t["accent"], 1) for c, h in enumerate((2, 3, 4)))
    b += text(56, 45, "GitHub stats", t["text"], 19, 700)
    s = data.get("stats")
    if not s:
        return svg(t, 270, b + waiting(t, 150, w), "GitHub stats", w)
    keys = [("Commits", "commits"), ("PRs", "prs"), ("Issues", "issues"), ("Stars", "stars"), ("Repos", "repos")]
    top = max(1, max(s[k] for _, k in keys))
    for i, (label, k) in enumerate(keys):
        x = 30 + i * 80
        n = 0 if not s[k] else max(1, round(s[k] / top * 10))
        for r in range(n):
            for c in range(4):
                b += rect(x + c * 13, 220 - r * 13, 11, 11, t["levels"][2 + (r * 3 // 10)])
        b += text(x + 25, 222 - n * 13, s[k], t["text"], 17, 700, "middle")
        b += text(x + 25, 252, label, t["muted"], 13, anchor="middle")
    return svg(t, 270, b, ", ".join(f"{l} {s[k]}" for l, k in keys), w)


def languages(t):
    w = 445
    b = "".join(rect(24 + c * 7, 28 + r * 7, 5, 5, t["accent"], 1) for r in range(3) for c in range(3))
    b += text(56, 45, "Languages", t["text"], 19, 700)
    langs = list(data.get("languages", {}).items())[:5]
    if not langs:
        return svg(t, 270, b + waiting(t, 150, w), "Languages", w)
    colors = [t["levels"][4], t["levels"][3], t["levels"][2], t["levels"][1], t["muted"]]
    total = sum(v for _, v in langs)
    cells, acc, start = [], 0, 0
    for i, (_, v) in enumerate(langs):
        acc += v
        end = round(acc / total * 100)
        cells += [colors[i]] * (end - start)
        start = end
    for i, c in enumerate(cells):
        b += rect(26 + (i % 10) * 18, 70 + (i // 10) * 18, 15, 15, c, 3)
    for i, (name, v) in enumerate(langs):
        y = 92 + i * 34
        b += rect(226, y - 11, 12, 12, colors[i]) + text(248, y, name, t["text"], 14, 700)
        b += text(w - 24, y, f"{v / total * 100:.1f}%", t["muted"], 14, anchor="end")
    return svg(t, 270, b, "Languages — " + ", ".join(f"{n} {v / total * 100:.1f}%" for n, v in langs), w)


def streaks(days):
    longest = run = 0
    for _, n in days:
        run = run + 1 if n else 0
        longest = max(longest, run)
    current = 0
    tail = days[:-1] if days and not days[-1][1] else days  # today may not be over yet
    for _, n in reversed(tail):
        if not n:
            break
        current += 1
    return current, longest


def streak(t):
    b = title(t, "Contribution streak", "GitHub · Last year")
    days = data.get("days") or []
    if not days:
        return svg(t, 200, b + waiting(t, 125), "Contribution streak")
    first = dt.date.fromisoformat(days[0][0])
    offset = (first.weekday() + 1) % 7  # column starts on Sunday
    top = max(1, max(n for _, n in days))
    month = None
    for i, (date, n) in enumerate(days):
        d = dt.date.fromisoformat(date)
        col, row = divmod(i + offset, 7)
        x = 64 + col * 10.6
        level = 0 if not n else min(4, 1 + int(n / top * 3.99))
        b += rect(x, 90 + row * 12, 9, 10, t["levels"][level])
        if d.month != month and d.day <= 7:
            b += text(x, 80, d.strftime("%b"), t["muted"], 11)
            month = d.month
    for name, row in (("Mon", 1), ("Wed", 3), ("Fri", 5)):
        b += text(28, 99 + row * 12, name, t["muted"], 11)
    current, longest = streaks(days)
    total = sum(n for _, n in days)
    b += rect(648, 66, 1.5, 140, t["border"], 0)
    for i, (label, value) in enumerate((("Contributions", total), ("Current streak", f"{current}d"), ("Longest streak", f"{longest}d"))):
        y = 92 + i * 48
        b += text(668, y, label, t["text"], 15, 700) + text(W - 28, y, value, t["accent"], 20, 700, "end")
    return svg(t, 228, b, f"Contributions {total}, current streak {current}d, longest streak {longest}d")


def section(t):
    b = rect(26, 18, 150, 24, t["tile"], 5) + text(38, 35, "// FEATURED", t["accent"], 14, 700)
    b += text(26, 76, "Featured Projects", t["text"], 29, 700) + dots(t, W - 24, 50)
    return svg(t, 98, b, "Featured projects")


def project(t, i, p):
    b = rect(26, 26, 62, 62, t["tile"], 10) + text(57, 67, f"{i:02}", t["accent"], 24, 700, "middle")
    b += text(108, 46, p["name"], t["text"], 21, 700)
    bw = len(p["badge"]) * 7.8 + 20
    b += rect(W - 26 - bw, 28, bw, 26, t["tile"], 5) + text(W - 26 - bw / 2, 46, p["badge"], t["accent"], 13, 700, "middle")
    y = 76
    for line in textwrap.wrap(p["description"], 86):
        b += text(108, y, line, t["muted"], 15)
        y += 22
    y += 14
    for key, value in p["rows"]:
        b += text(108, y, key, t["accent"], 13, 700) + text(208, y, value, t["text"], 14)
        y += 26
    return svg(t, y, b, f'{p["name"]} — {p["description"]} ' + " ".join(f"{k}: {v}." for k, v in p["rows"]))


def button(t, label, w):
    return svg(t, 52, text(w / 2, 32, label + "  ↗", t["accent"], 17, 700, "middle"), label, w)


def footer(t):
    b = text(28, 44, "$", t["accent"], 18, 700) + text(52, 44, "git push origin main", t["text"], 16, 700)
    b += "".join(rect(290 + i * 13, 32, 10, 10, t["levels"][min(4, 1 + i // 5)], 2,
                      f'class="tw" style="animation-delay:{i * .1:.1f}s"') for i in range(20))
    b += text(W - 28, 44, "Keep building, keep learning.", t["text"], 16, 700, "end")
    return svg(t, 72, b, "git push origin main — Keep building, keep learning.")


def write(name, fn):
    """Write the dark and light variants of one card."""
    for mode, t in THEMES.items():
        (ASSETS / f"{name}-{mode}.svg").write_text(fn(t), encoding="utf-8")


def pic(name, fn, width="100%", href=None):
    write(name, fn)
    alt = (ASSETS / f"{name}-light.svg").read_text(encoding="utf-8").split("<title>")[1].split("</title>")[0]
    tag = (f'<picture><source media="(prefers-color-scheme: dark)" srcset="assets/{name}-dark.svg">'
           f'<img align="top" width="{width}" src="assets/{name}-light.svg" alt="{alt}"></picture>')
    return f'<a href="{escape(href)}">{tag}</a>' if href else tag


def para(*items):
    return '<p align="center">\n  ' + "\n  ".join(items) + "\n</p>\n"


def main():
    ASSETS.mkdir(exist_ok=True)
    blocks = [
        "<!-- Generated by scripts/render.py. Edit scripts/config.json, then run: python scripts/render.py -->\n",
        para(pic("header", header, href=cfg["portfolio"])),
        para(pic("about", about)),
        para(pic("commits", commits)),
        para(pic("stack", stack)),
        para(pic("stats", stats, "49.4%"), pic("languages", languages, "49.4%")),
        para(pic("streak", streak)),
        para(pic("projects", section)),
    ]
    for i, p in enumerate(cfg["projects"], 1):
        blocks.append(para(pic(f"project-{i}", lambda t: project(t, i, p), href=p["actions"][0][1])))
        n = len(p["actions"])
        width, pct = (445, "49.4%") if n == 2 else (W, "100%")
        blocks.append(para(*[pic(f"project-{i}-action-{j}", lambda t: button(t, label, width), pct, url)
                             for j, (label, url) in enumerate(p["actions"], 1)]))
    links = [("Portfolio", cfg["portfolio"]), ("GitHub", "https://github.com/" + cfg["username"]),
             ("LinkedIn", cfg["linkedin"]), ("Email", "mailto:" + cfg["email"])]
    blocks.append(para(*[pic(f"link-{i}", lambda t: button(t, label, 220), "24%", url)
                         for i, (label, url) in enumerate(links, 1)]))
    blocks.append(para(pic("footer", footer)))
    (ROOT / "README.md").write_text("\n".join(blocks), encoding="utf-8")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Write the project cards in index.html from projects.json.

Everything between <!-- build:NAME --> and <!-- /build:NAME --> in index.html is
regenerated; the rest of the page is left alone. Standard library only.

    python3 scripts/build.py
"""
import datetime as dt
import html
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OWNER = "Just-Rice"
CATEGORIES = [
    ("games", "Games"),
    ("3d", "3D worlds"),
    ("learning", "Learning"),
    ("food", "Food & health"),
    ("money", "Money"),
    ("media", "News & video"),
    ("apps", "Apps & tools"),
]
LABELS = dict(CATEGORIES)
FALLBACK = "apps"  # where a project with a missing or unknown category goes


def esc(s):
    return html.escape(str(s), quote=True)


def live_url(p):
    if p.get("path"):
        return p.get("url") or f"https://just-rice.github.io/{p['path']}"
    return p.get("url") or f"https://just-rice.github.io/{p['repo']}/"


def repo_url(p):
    url = f"https://github.com/{OWNER}/{p['repo']}"
    # "path" marks a project that is one page inside a repo, not the whole repo.
    return f"{url}/blob/main/{p['path']}" if p.get("path") else url


def category(p):
    return p.get("category") if p.get("category") in LABELS else FALLBACK


def data(p):
    """What the page's search, filters and sorting read from each card."""
    words = " ".join([p.get("keywords", ""), *p.get("topics", [])])
    return (f'data-cat="{category(p)}" data-words="{esc(words)}" '
            f'data-updated="{esc(p.get("updated", "")[:19])}" data-added="{esc(p.get("added", ""))}"')


def month(iso):
    if not iso:
        return ""
    return dt.date.fromisoformat(iso[:10]).strftime("%b %Y")


def picture(p, eager=False):
    name = esc(p["name"])
    if p.get("image") and (ROOT / p["image"]).exists():
        loading = 'fetchpriority="high"' if eager else 'loading="lazy"'
        return (f'<img src="{esc(p["image"])}" alt="Screenshot of {name}" '
                f'width="1200" height="750" {loading} decoding="async">')
    # No screenshot yet: a coloured tile with the project's initial.
    return f'<span class="ph" aria-hidden="true">{esc(p["name"][:1].upper())}</span>'


def chips(p):
    return "".join(f"<li>{esc(s)}</li>" for s in p.get("stack", []))


def foot(p):
    updated = month(p.get("updated"))
    when = (f'<time datetime="{esc(p["updated"][:10])}">Updated {updated}</time>'
            if updated else "")
    return (f'<p class="foot"><span class="open">{esc(p.get("action", "Open"))} '
            f'<span class="arrow" aria-hidden="true">&rarr;</span></span>{when}'
            f'<a class="code" href="{repo_url(p)}">Code</a></p>')


def card(p, i, again=False):
    # The project in the big "Latest update" card is in the grid too, but only shows there
    # once someone searches, filters or sorts.
    return f"""
      <article class="card" {data(p)}{" data-again hidden" if again else ""} style="--i:{i};--c:{esc(p.get('color', '#6B7480'))}">
        <div class="shot">{picture(p)}</div>
        <div class="body">
          <span class="kind">{esc(p.get('kind', 'Project'))}</span>
          <h3 class="title"><a href="{esc(live_url(p))}">{esc(p['name'])}</a></h3>
          <p>{esc(p.get('blurb', ''))}</p>
          <ul class="stack">{chips(p)}</ul>
          {foot(p)}
        </div>
      </article>"""


def featured(p, i):
    return f"""
    <article class="card feature" style="--i:{i};--c:{esc(p.get('color', '#6B7480'))}">
      <div class="shot">{picture(p, eager=True)}</div>
      <div class="body">
        <span class="kind">Latest update &middot; {esc(p.get('kind', 'Project'))}</span>
        <h3 class="title"><a href="{esc(live_url(p))}">{esc(p['name'])}</a></h3>
        <p>{esc(p.get('blurb', ''))}</p>
        <ul class="stack">{chips(p)}</ul>
        {foot(p)}
      </div>
    </article>"""


def workshop(p, i):
    return (f'\n      <a {data(p)} style="--i:{i}" href="{repo_url(p)}"><strong>{esc(p["name"])}</strong>'
            f'<span>{esc(p.get("blurb", ""))}</span></a>')


def websites(live):
    """Every live address, grouped by category."""
    out = ""
    for key, label in CATEGORIES:
        group = sorted((p for p in live if category(p) == key), key=lambda p: p["name"].lower())
        if not group:
            continue
        rows = "".join(
            f'\n          <li><a href="{esc(live_url(p))}">{esc(p["name"])}'
            f'<span>{esc(live_url(p).removeprefix("https://"))}</span></a></li>' for p in group)
        out += f"\n      <div><h3>{esc(label)}</h3><ul>{rows}\n      </ul></div>"
    return out


def build():
    data = json.loads((ROOT / "projects.json").read_text())
    projects = data["projects"]
    live = [p for p in projects if p.get("live", True)]
    # The top card is whichever project was pushed to most recently ("pinned": true overrides).
    live.sort(key=lambda p: p.get("updated", ""), reverse=True)
    top = next((p for p in live if p.get("pinned")), live[0] if live else None)
    rest = [p for p in live if p is not top]
    shop = [p for p in projects if not p.get("live", True)]
    # --i staggers the entrance animation; the header's four lines take 0-3.

    counts = {k: sum(category(p) == k for p in live) for k, _ in CATEGORIES}
    filters = [f'<button type="button" data-filter="all" aria-pressed="true">All <b>{len(live)}</b></button>']
    filters += [f'<button type="button" data-filter="{k}" aria-pressed="false">{esc(label)} <b>{counts[k]}</b></button>'
                for k, label in CATEGORIES if counts[k]]

    newest = max((p.get("updated", "") for p in projects), default="")
    parts = {
        "count": f"{len(live)} live websites",
        "featured": featured(top, 4) + "\n    " if top else "",
        "filters": "\n      " + "\n      ".join(filters) + "\n      ",
        "grid": ((card(top, 5, again=True) if top else "")
                 + "".join(card(p, 5 + n) for n, p in enumerate(rest)) + "\n    "),
        "websites": websites(live) + "\n    ",
        "workshop": "".join(workshop(p, 5 + len(rest) + n) for n, p in enumerate(shop)) + "\n    ",
        "updated": (f'<time datetime="{esc(newest[:10])}">{dt.date.fromisoformat(newest[:10]).strftime("%-d %B %Y")}</time>'
                    if newest else ""),
    }

    page = (ROOT / "index.html").read_text()
    for name, content in parts.items():
        pattern = re.compile(rf"(<!-- build:{name} -->).*?(<!-- /build:{name} -->)", re.S)
        if not pattern.search(page):
            raise SystemExit(f"index.html is missing the build:{name} markers")
        page = pattern.sub(lambda m: m.group(1) + content + m.group(2), page)
    (ROOT / "index.html").write_text(page)
    print(f"Built index.html: {len(live)} live, {len(projects) - len(live)} in the workshop")


if __name__ == "__main__":
    build()

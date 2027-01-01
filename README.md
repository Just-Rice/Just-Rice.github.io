# Just-Rice.github.io

The landing page at https://just-rice.github.io/: an index of my projects.
Plain HTML, no build tools to install. GitHub Pages serves `index.html` from `main`.

## How it works

- **`projects.json`** is the list. Each entry has a name, blurb, category (`games`, `3d`, `learning`, `food`,
  `money`, `media`, `apps`; the list and its labels are `CATEGORIES` in `scripts/build.py`), colour, tech tags, screenshot and dates. `"live": false` puts a project under "Also in the workshop".
  The big "Latest update" card at the top is whichever project was pushed to most recently;
  add `"pinned": true` to an entry to hold it there instead.
  Two more fields feed the search box: `keywords`, hand-written words people might type that the
  card doesn't say ("ludo" for Chowka-Bhara), and `topics`, copied from GitHub by the sync.
  `"path"` lists a single page of a repo as its own project (Swara Pitch Graph is `swara_graph.html` here).
- **`scripts/build.py`** writes the cards, the category buttons and the "Every website" list into `index.html` between the `<!-- build:... -->` markers.
  Everything outside the markers is hand-written and left alone.
- **`scripts/sync.py`** checks my GitHub repos, refreshes each project's dates and topics, and adds any new repo
  that has GitHub Pages switched on, sorted into a category by its topics, name and description (`RULES`). It skips forks, archived repos, redirect-only repos and
  anything tagged `hide-from-home` or listed under `"skip"`.
- **`.github/workflows/sync.yml`** runs the sync every day (and on the Actions tab's "Run workflow"
  button), commits only if something changed, and the site updates itself.
- **`img/`** holds a 1200×750 WebP screenshot per project, plus `og.png` for link previews.
  A project without a screenshot shows a coloured tile with its initial.

## Search, categories and sorting

All in the page, with no library. Search looks through names, blurbs, tags, categories, topics and
keywords, forgives typos, and ranks names first. Every word has to match; if nothing does, it shows the
closest projects and says so. The line above the cards always says what is showing and has a way back.
`/` jumps to the box, Enter goes to the best match, Escape clears. The address keeps the search
(`?q=board+game`, `?show=money`, `?sort=az`), so it can be shared.

## Background and motion

Falling rice grains are drawn on a `<canvas>` behind the page and scatter from the pointer.
Cards rise in on load (each card's `--i` sets its place in the order), lean toward the mouse,
and glide to new places when you search, filter or sort. Visitors with reduced motion switched on get a
still background and no animation. All of it is plain inline CSS and JavaScript in `index.html`.

## Adding a project by hand

1. Add an entry to `projects.json` (copy a neighbour).
2. Save a screenshot as `img/<repo>.webp`.
3. `python3 scripts/build.py`, check `index.html` in a browser, commit and push.

New Pages repos also appear on their own within a day; editing the auto-added entry
(`"auto_added": true`) afterwards to polish its blurb, colour and screenshot is expected.

GitHub repo topics steer the sync: `just-rice-home` lists a repo even without Pages,
`hide-from-home` keeps one off, `redirect` marks a forwarding-only repo.

## License

Not open source. All rights reserved. You can use the site and read the code, but not reuse, modify or redistribute it without permission. See [LICENSE](LICENSE). Projects in other repos have their own licenses.

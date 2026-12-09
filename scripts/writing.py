"""Generate the Writing pages from private sources: posts, Writing, the series hub, the feed.

There is no build step for the site: this script writes plain HTML into the repository, and
those files are what get committed and served. The sources (post bodies and one metadata file)
stay private, by default in docs-dev/writing/ (git-ignored):

    posts.json                         every post: status, date, title, standfirst, ...
    series/<series-slug>/intro.html    the series hub's body
    series/<series-slug>/<slug>.html   one body per part
    standalone/<slug>.html             one body per post outside the series

A body is <section id=..><h2>..</h2>..</section> blocks, a friend line and a references <ol>.
Shorthand [^1] or [^1,3] becomes numbered citation links. Links between posts are written as
/posts/<any-date>-<slug>.html and resolved to each post's current URL.

Status: only "published" posts get a public page, a Writing entry, a feed entry and links.
Drafts are built too, for reading locally, and listed in .git/info/exclude so git ignores them.

    uv run --no-project python scripts/writing.py [build]          write every page
    uv run --no-project python scripts/writing.py list [--json]    status, date, size of each post
    uv run --no-project python scripts/writing.py publish SLUG [--date YYYY-MM-DD] [--undo]

Use --sources DIR (before the command) or WRITING_SOURCES to read sources from elsewhere.
One series is supported; standalone posts are unlimited.
"""
import html, json, os, re, sys
from pathlib import Path

SITE = Path(__file__).resolve().parents[1]


def _sources():
    if "--sources" in sys.argv:
        i = sys.argv.index("--sources")
        path = sys.argv[i + 1]
        del sys.argv[i:i + 2]
        return Path(path)
    return Path(os.environ.get("WRITING_SOURCES", SITE / "docs-dev" / "writing"))


SOURCES = _sources()
MANIFEST_FILE = SOURCES / "posts.json"
MANIFEST = json.loads(MANIFEST_FILE.read_text())
SERIES_META = MANIFEST["series"]
SERIES = SERIES_META["title"]
SUBTITLE = SERIES_META["subtitle"]
DRAFT_DATE = SERIES_META["draft_date"]
SERIES_DIR = SOURCES / "series" / SERIES_META["slug"]
POSTS = SERIES_META["parts"]

ICON_ARROW = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>'
NAV = [("/", "Home"), ("/professional.html", "Work"), ("/research.html", "Research"),
       ("/publications.html", "Publications"), ("/writing.html", "Writing"),
       ("/projects.html", "Projects"), ("/aboutme.html", "About")]


def head(title, description, body_class, extra_head=""):
    t = html.escape(title, quote=True); d = html.escape(description, quote=True)
    return f'''<!doctype html>
<html lang="en" id="top" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{t}</title>
  <meta name="description" content="{d}">
  <meta name="author" content="Yaqi Hou">
  <meta name="theme-color" content="#f8f7fb">
  <meta property="og:title" content="{t}">
  <meta property="og:description" content="{d}">
  <meta property="og:type" content="{'article' if 'post' in body_class else 'website'}">
  <link rel="icon" type="image/svg+xml" href="/assets/img/favicon.svg">
  <link rel="alternate" type="application/atom+xml" title="Yaqi Hou: Writing" href="/feed.xml">
  <script src="/assets/js/theme.js"></script>
  <link rel="preload" href="/assets/fonts/afacad-0.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/assets/css/style.css">
  <script src="/assets/js/navigation.js" defer></script>
{extra_head}
  <script data-goatcounter="https://yaqihou.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>
</head>
<body class="{body_class}">
<a class="skip-link" href="#main-content">Skip to content</a>
<header class="site-header">
  <div class="header-inner">
    <a class="wordmark" href="/" aria-label="Yaqi Hou, home">yh<span aria-hidden="true">.</span></a>
    <nav id="site-nav" class="site-nav" aria-label="Main navigation">{nav_links(body_class)}</nav>
    <div class="header-actions">
      <button class="theme-toggle" type="button" aria-label="Switch to dark mode" aria-pressed="false" hidden><span class="moon-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.1A8 8 0 0 1 9.9 4 8 8 0 1 0 20 14.1Z"/></svg></span><span class="sun-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/></svg></span><span class="theme-label">Dark</span></button>
      <button class="menu-toggle" type="button" aria-label="Open navigation" aria-expanded="false" aria-controls="site-nav" hidden><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h16M4 16h16"/></svg><span>Menu</span></button>
    </div>
  </div>
</header>
'''


def nav_links(body_class):
    current = "/projects.html" if "page-projects" in body_class else "/writing.html" if ("post" in body_class or "page-writing" in body_class) else None
    return "\n".join(f'<a href="{h}"{" aria-current=\"page\"" if h == current else ""}>{n}</a>' for h, n in NAV)


FOOT = f'''
<footer class="site-footer"><div class="footer-inner">
  <p>© 2026 Yaqi Hou.</p>
  <nav aria-label="Social links"><a href="https://github.com/yaqihou" target="_blank" rel="noopener">GitHub</a><a href="https://www.linkedin.com/in/yaqi-hou/" target="_blank" rel="noopener">LinkedIn</a><a href="https://orcid.org/0000-0002-4810-4613" target="_blank" rel="noopener">ORCID</a></nav>
  <a class="back-top" href="#top">Back to top {ICON_ARROW}</a>
</div></footer>

</body>
</html>
'''


def nice_date(iso):
    y, m, d = iso.split("-")
    months = "January February March April May June July August September October November December".split()
    return f"{int(d)} {months[int(m) - 1]} {y}"


ACTS = {int(k): v for k, v in SERIES_META["acts"].items()}
ROMAN = {1: "I", 2: "II", 3: "III", 4: "IV", 5: "V"}
HUB = f"/posts/{SERIES_META['slug']}.html"
ALL = f"/posts/{SERIES_META['slug']}-all.html"
PROJECT_IDS = MANIFEST.get("projects", {})

for _p in POSTS:
    _p["body"] = SERIES_DIR / f"{_p['slug']}.html"
    _p.setdefault("map_label", _p["title"])

# Posts outside any series.
STANDALONE = MANIFEST.get("standalone", [])
for _p in STANDALONE:
    _p["body"] = SOURCES / "standalone" / f"{_p['slug']}.html"

# Publishing state. "published" pages are public: they are written, linked and listed.
# Anything else is a draft: its page is still written for local reading, but no public page
# links to it, Writing and the feed leave it out, and git is told to ignore it (.git/info/exclude).
def is_pub(p):
    return p.get("status") == "published"


PUBLISHED = [p for p in POSTS if is_pub(p)]
ALL_PUBLISHED = len(PUBLISHED) == len(POSTS)
BY_SLUG = {p["slug"]: p for p in POSTS + STANDALONE}
POST_LINK = re.compile(r'<a href="/posts/\d{4}-\d\d-\d\d-([a-z0-9-]+)\.html">(.*?)</a>', re.S)


def url(p):
    return f"/posts/{p['date']}-{p['slug']}.html"


def links(fragment, public):
    """Point links between posts at each post's current URL. On a public page, a link to a
    draft becomes its plain text, so nothing public ever points at an unpublished page."""
    def rep(m):
        target = BY_SLUG.get(m.group(1))
        if target is None:
            sys.exit(f"link to an unknown post: {m.group(0)}")
        if public and not is_pub(target):
            return m.group(2)
        return f'<a href="{url(target)}">{m.group(2)}</a>'
    return POST_LINK.sub(rep, fragment)


def cites(body):
    def rep(m):
        nums = [n.strip() for n in m.group(1).split(",")]
        return '<sup class="cite">' + ",".join(f'<a href="#ref-{n}" aria-label="Reference {n}">{n}</a>' for n in nums) + "</sup>"
    return re.sub(r"\[\^([\d, ]+)\]", rep, body)


def text_words(fragment):
    fragment = re.sub(r'<section class="references".*', "", fragment, flags=re.S)
    fragment = re.sub(r"<svg.*?</svg>", " ", fragment, flags=re.S)
    fragment = re.sub(r"<figcaption.*?</figcaption>", " ", fragment, flags=re.S)
    fragment = re.sub(r"\[\^[\d, ]+\]", "", fragment)
    text = html.unescape(re.sub(r"<[^>]+>", " ", fragment))
    return len(re.findall(r"[A-Za-z0-9][\w'’.-]*", text))


def body_of(p):
    return p["body"].read_text()


def minutes(p):
    return max(1, round(text_words(body_of(p)) / 230))


def strip(current=None, public=True):
    """The series in one line: three acts, numbered stops, the current part marked.
    On a public page, parts not yet published are unlinked, outlined with a dashed rule."""
    out = '<ol class="series-strip">'
    for act, name in ACTS.items():
        out += f'<li class="strip-act"><span class="strip-act-name">{ROMAN[act]}. {name}</span><ol>'
        for i, p in enumerate(POSTS):
            if p["act"] != act:
                continue
            n = i + 1
            title = html.escape(p["title"], quote=True)
            if public and not is_pub(p) and current != n:
                out += f'<li><span class="is-coming" title="{title} (coming soon)"><span class="visually-hidden">Part {n}: {html.escape(p["title"])}, coming soon</span><span aria-hidden="true">{n}</span></span></li>'
                continue
            cur = ' aria-current="page"' if current == n else ""
            out += f'<li><a href="{url(p)}"{cur} title="{title}"><span class="visually-hidden">Part {n}: {html.escape(p["title"])}</span><span aria-hidden="true">{n}</span></a></li>'
        out += "</ol></li>"
    return out + "</ol>"


def orient(i, p, public=True):
    n = i + 1
    return f'''<div class="post-orient">
  <nav class="orient-map" aria-label="Where this part sits in the series"><p class="orient-where">Part {n} of {len(POSTS)} · Act {ROMAN[p["act"]]}, {ACTS[p["act"]]}</p>{strip(n, public)}</nav>
  <dl class="orient-lines"><div><dt>This part covers</dt><dd>{p["covers"]}</dd></div><div><dt>You'll come away with</dt><dd>{p["takeaway"]}</dd></div></dl>
</div>'''


def post_page(i, p):
    body = body_of(p)
    sections = re.findall(r'<section id="([^"]+)"[^>]*>\s*<h2>(.*?)</h2>', body, flags=re.S)
    toc = "".join(f'<li><a href="#{sid}">{re.sub("<[^>]+>", "", h)}</a></li>' for sid, h in sections)
    if 'class="references"' in body:
        toc += '<li><a href="#references">References</a></li>'
    words = text_words(body)
    n = i + 1
    public = is_pub(p)
    prev = POSTS[i - 1] if i else None
    nxt = POSTS[i + 1] if i + 1 < len(POSTS) else None
    pager = '<nav class="post-pager" aria-label="Series">'
    if prev and (is_pub(prev) or not public):
        pager += f'<a class="pager-prev" href="{url(prev)}"><span>Previous, part {n - 1}</span>{html.escape(prev["title"])}</a>'
    else:
        pager += f'<a class="pager-prev" href="{HUB}"><span>Before you start</span>About the series</a>'
    if nxt and (is_pub(nxt) or not public):
        pager += f'<a class="pager-next" href="{url(nxt)}"><span>Next, part {n + 1}</span>{html.escape(nxt["title"])}</a>'
    elif nxt:
        pager += f'<a class="pager-next" href="{HUB}"><span>Part {n + 1} is coming</span>Back to the series</a>'
    else:
        pager += f'<a class="pager-next" href="{HUB}"><span>The end</span>Back to the series</a>'
    pager += "</nav>"
    flag = "" if public else '<span class="draft-flag">Draft</span>'
    page = head(f"{p['title']} | Yaqi Hou", p["standfirst"], "post-page")
    page += f'''
<main id="main-content" class="detail-page">
  <header class="page-heading post-heading">
    <p class="post-kicker"><a href="{HUB}">{SERIES}</a>, part {n}</p>
    <h1 id="post-title">{html.escape(p["title"])}</h1>
    <p class="post-standfirst">{p["standfirst"]}</p>
    <p class="post-meta"><time datetime="{p['date']}">{nice_date(p['date'])}</time> · {max(1, round(words / 230))} min read{flag}</p>
  </header>
  <div class="reading-layout"><aside class="contents"><nav aria-label="On this page"><p>On this page</p><ul>{toc}</ul></nav><nav class="series-nav" aria-label="The series"><p>Part {n} of {len(POSTS)}</p><a href="{HUB}">{SERIES}</a><a href="/writing.html">All writing</a></nav></aside><article class="prose post-body">
{orient(i, p, public)}
{links(cites(body), public)}
{pager}
</article></div>
</main>
'''
    return page + FOOT, words


def series_map():
    """The hub's map: three acts side by side, each a column of numbered stops."""
    out = '<ol class="series-map">'
    for act, name in ACTS.items():
        out += f'<li class="map-act"><p class="map-act-name"><span>Act {ROMAN[act]}</span>{name}</p><ol class="map-stops">'
        for i, p in enumerate(POSTS):
            if p["act"] != act:
                continue
            inner = f'<span class="map-num" aria-hidden="true">{i + 1:02d}</span><span class="map-title"><span class="visually-hidden">Part {i + 1}: </span>{html.escape(p["title"])}</span><span class="map-note">{p["covers"][:1].upper() + p["covers"][1:]}</span>'
            if is_pub(p):
                out += f'<li><a href="{url(p)}">{inner}</a></li>'
            else:
                out += f'<li class="is-coming"><div class="map-stop">{inner}<span class="map-coming">Coming soon</span></div></li>'
        out += "</ol></li>"
    return out + "</ol>"


def part_list():
    out = '<ol class="post-list">'
    for i, p in enumerate(POSTS):
        title = f'<span class="visually-hidden">Part {i + 1}: </span>{html.escape(p["title"])}'
        if is_pub(p):
            out += f'<li><span class="post-number" aria-hidden="true">{i + 1:02d}</span><div><h3><a href="{url(p)}">{title}</a></h3><p>{p["standfirst"]}</p></div><span class="part-minutes">{minutes(p)} min</span></li>'
        else:
            out += f'<li class="is-coming"><span class="post-number" aria-hidden="true">{i + 1:02d}</span><div><h3>{title}</h3><p>{p["standfirst"]}</p></div><span class="part-minutes">Coming soon</span></li>'
    return out + "</ol>"


def series_label():
    """The series' status line on Writing and the hub."""
    if ALL_PUBLISHED:
        return f'{len(POSTS)} parts · about {sum(minutes(p) for p in POSTS)} minutes'
    return f'{len(POSTS)} parts · {len(PUBLISHED)} out so far'


def writing_page():
    entries = [(p["date"], i, p, f'<a href="{HUB}">{SERIES}</a>, part {i + 1}') for i, p in enumerate(POSTS) if is_pub(p)]
    entries += [(p["date"], 0, p, html.escape(p.get("topic", "Essay"))) for p in STANDALONE if is_pub(p)]
    items = "".join(
        f'<li><time datetime="{p["date"]}">{nice_date(p["date"])}</time><div><h3><a href="{url(p)}">{html.escape(p["title"])}</a></h3><p>{p["standfirst"]}</p><p class="post-label">{label}</p></div></li>'
        for _, _, p, label in sorted(entries, key=lambda t: (t[0], t[1]), reverse=True))
    newest = max((p["date"] for p in PUBLISHED), default=None)
    page = head("Writing | Yaqi Hou", f"Writing by Yaqi Hou: essays and field notes, including the series {SERIES}.", "page-writing")
    page += f'''
<main id="main-content" class="detail-page">
  <header class="page-heading"><h1 id="writing">Writing</h1></header>
  <div class="reading-layout"><aside class="contents"><nav aria-label="On this page"><p>On this page</p><ul><li><a href="#series">Series</a></li><li><a href="#all-posts">All posts</a></li></ul></nav><a class="contents-contact feed-link" href="/feed.xml">Follow by feed {ICON_ARROW}</a></aside><article class="prose">
<div class="article-introduction"><p class="writing-intro">{MANIFEST["writing"]["intro"]}</p></div>
<section class="reading-section" id="series" aria-labelledby="series-title"><h2 id="series-title">Series</h2>
<ul class="series-shelf"><li><h3><a href="{HUB}">{SERIES}</a></h3><p class="series-subtitle">{SUBTITLE}</p><p>{SERIES_META["blurb"]}</p><p class="post-label">{series_label()}{" · " + nice_date(newest) if newest else ""}</p></li></ul>
</section>
<section class="reading-section" id="all-posts" aria-labelledby="all-posts-title"><h2 id="all-posts-title">All posts</h2>
<p>Newest first. <a class="feed-link" href="/feed.xml">Follow by feed (Atom) {ICON_ARROW}</a></p>
<ol class="post-list post-list-all">{items}</ol>
</section>
</article></div>
</main>
'''
    return page + FOOT


def series_page():
    total = sum(minutes(p) for p in POSTS)
    intro = (SERIES_DIR / "intro.html").read_text()
    if not ALL_PUBLISHED:
        # While parts are still coming: no one-page edition, and no "start anywhere".
        intro = intro.replace("Read it in order, or start anywhere: each part", "The parts come out one at a time, in order. Each part")
        intro = re.sub(r'<p class="all-link">.*?</p>',
                       f'<p class="all-link">{len(PUBLISHED)} of {len(POSTS)} parts out so far. <a href="{{{{FIRST}}}}">Start with part 1</a>.</p>',
                       intro, count=1, flags=re.S)
    first = min((p["date"] for p in PUBLISHED), default=DRAFT_DATE)
    flag = "" if PUBLISHED else '<span class="draft-flag">Draft</span>'
    aside_link = f'<a class="contents-contact" href="{ALL}">Read it all on one page {ICON_ARROW}</a>' if ALL_PUBLISHED else ""
    page = head(f"{SERIES} | Yaqi Hou", f"{SERIES}: {SUBTITLE}. A series in {len(POSTS)} parts by Yaqi Hou.", "post-page page-series")
    page += f'''
<main id="main-content" class="detail-page">
  <header class="page-heading post-heading">
    <p class="post-kicker"><a href="/writing.html">Writing</a> · a series in {len(POSTS)} parts</p>
    <h1 id="series-title">{SERIES}</h1>
    <p class="post-standfirst">{SUBTITLE}.</p>
    <p class="post-meta"><time datetime="{first}">{nice_date(first)}</time> · {series_label().replace(" · ", ", ")}{flag}</p>
  </header>
  <div class="reading-layout"><aside class="contents"><nav aria-label="On this page"><p>On this page</p><ul><li><a href="#about">What this is</a></li><li><a href="#map">The map</a></li><li><a href="#parts">The parts</a></li><li><a href="#glossary">Code names</a></li><li><a href="#references">References</a></li></ul></nav>{aside_link}</aside><article class="prose post-body">
{links(cites(intro), True).replace("{{MAP}}", series_map()).replace("{{PARTS}}", part_list()).replace("{{ALL}}", ALL).replace("{{TOTAL}}", str(total)).replace("{{FIRST}}", url((PUBLISHED or POSTS)[0])).replace("{{PARTS_COUNT}}", str(len(POSTS)))}
</article></div>
</main>
'''
    return page + FOOT


def prefixed(fragment, prefix):
    """Give every id and in-page link in one part a prefix, so eleven parts can share a page."""
    fragment = re.sub(r'\bid="([^"]+)"', lambda m: f'id="{prefix}-{m.group(1)}"', fragment)
    fragment = re.sub(r'href="#([^"]+)"', lambda m: f'href="#{prefix}-{m.group(1)}"', fragment)
    fragment = re.sub(r'url\(#([^)]+)\)', lambda m: f'url(#{prefix}-{m.group(1)})', fragment)
    fragment = re.sub(r'(aria-labelledby|aria-describedby)="([^"]+)"',
                      lambda m: f'{m.group(1)}="' + " ".join(f"{prefix}-{x}" for x in m.group(2).split()) + '"', fragment)
    return fragment


def all_page():
    """Every part on one page. Linked from the hub only: not in Writing, not in the feed."""
    total = sum(minutes(p) for p in POSTS)
    toc = ""
    parts = ""
    for i, p in enumerate(POSTS):
        n = i + 1
        if i == 0 or POSTS[i - 1]["act"] != p["act"]:
            if i:
                toc += "</ol></li>"
            toc += f'<li><span class="toc-act">Act {ROMAN[p["act"]]}</span><ol>'
            parts += f'<p class="all-act" id="act-{p["act"]}">Act {ROMAN[p["act"]]} · {ACTS[p["act"]]}</p>'
        toc += f'<li><a href="#part-{n}">{n}. {html.escape(p["title"])}</a></li>'
        body = prefixed(links(cites(body_of(p)), ALL_PUBLISHED), f"p{n}").replace('<h2 id="p' + str(n) + '-references-title">References</h2>', f'<h2 id="p{n}-references-title">References for part {n}</h2>')
        parts += f'''<article class="all-part" id="part-{n}" aria-labelledby="part-{n}-title">
<header class="all-part-head"><p class="post-kicker">Part {n} of {len(POSTS)} · <a href="{url(p)}">Open as its own page</a></p><h2 id="part-{n}-title">{html.escape(p["title"])}</h2><p class="post-standfirst">{p["standfirst"]}</p>
<dl class="orient-lines"><div><dt>This part covers</dt><dd>{p["covers"]}</dd></div><div><dt>You'll come away with</dt><dd>{p["takeaway"]}</dd></div></dl></header>
{body}
</article>
'''
    toc += "</ol></li>"
    page = head(f"{SERIES}, all on one page | Yaqi Hou", f"All {len(POSTS)} parts of {SERIES} on one page.", "post-page page-series-all")
    page += f'''
<main id="main-content" class="detail-page">
  <header class="page-heading post-heading">
    <p class="post-kicker"><a href="{HUB}">{SERIES}</a> · all on one page</p>
    <h1 id="series-title">{SERIES}</h1>
    <p class="post-standfirst">{SUBTITLE}. All {len(POSTS)} parts in order, about {total} minutes.</p>
    <p class="post-meta"><time datetime="{DRAFT_DATE}">{nice_date(DRAFT_DATE)}</time><span class="draft-flag">Draft</span></p>
  </header>
  <div class="reading-layout"><aside class="contents"><nav aria-label="Parts"><p>Parts</p><ol class="all-toc">{toc}</ol></nav><a class="contents-contact" href="{HUB}">About the series {ICON_ARROW}</a></aside><article class="prose post-body all-parts">
{parts}
</article></div>
</main>
'''
    return page + FOOT


def redirect(target):
    return f'''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Redirecting…</title>
  <link rel="canonical" href="https://yaqihou.com{target}">
  <link rel="alternate" type="application/atom+xml" title="Yaqi Hou: Writing" href="/feed.xml">
  <script>location.replace('{target}' + location.search + location.hash);</script>
  <meta http-equiv="refresh" content="0;url={target}">
</head>
<body><p><a href="{target}">Continue to the page</a></p></body>
</html>
'''


def feed():
    """Published posts only, newest first. Each is stamped at noon UTC of its date; posts that
    share a date keep their order a minute apart."""
    items = [(p["date"], i + 1, p, f"{html.escape(re.sub('<[^>]+>', '', p['standfirst']))} (Part {i + 1} of {SERIES}.)", SERIES)
             for i, p in enumerate(POSTS) if is_pub(p)]
    items += [(p["date"], 0, p, html.escape(re.sub('<[^>]+>', '', p['standfirst'])), p.get("topic", "Essay"))
              for p in STANDALONE if is_pub(p)]
    items.sort(key=lambda t: (t[0], t[1]), reverse=True)
    entries = []
    for date, n, p, summary, category in items:
        stamp = f"{date}T12:{n:02d}:00Z"
        link = f"https://yaqihou.com{url(p)}"
        entries.append(f'''  <entry>
    <id>{link}</id>
    <title>{html.escape(p["title"])}</title>
    <link rel="alternate" type="text/html" href="{link}"/>
    <published>{stamp}</published>
    <updated>{stamp}</updated>
    <category term="{html.escape(category, quote=True)}"/>
    <summary>{summary}</summary>
  </entry>''')
    newest = f"{items[0][0]}T12:{items[0][1]:02d}:00Z" if items else "2026-12-08T12:00:00Z"
    return f'''<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>https://yaqihou.com/feed.xml</id>
  <title>Yaqi Hou: Writing</title>
  <subtitle>{MANIFEST["writing"]["feed_subtitle"]}</subtitle>
  <link rel="self" type="application/atom+xml" href="https://yaqihou.com/feed.xml"/>
  <link rel="alternate" type="text/html" href="https://yaqihou.com/writing.html"/>
  <author><name>Yaqi Hou</name><uri>https://yaqihou.com/</uri></author>
  <updated>{newest}</updated>
  <icon>https://yaqihou.com/assets/img/favicon.svg</icon>
{chr(10).join(entries)}
</feed>
'''


def patch_projects():
    """Point each project's "The story" list at the parts that tell it (projects.html is hand-edited)."""
    path = SITE / "projects.html"
    text = path.read_text()
    for name, pid in PROJECT_IDS.items():
        items = "".join(f'<li><a href="{url(p)}">Part {i + 1}: {html.escape(p["title"])}</a></li>' if is_pub(p)
                        else f'<li class="is-coming">Part {i + 1}: {html.escape(p["title"])} <span>(coming soon)</span></li>'
                        for i, p in enumerate(POSTS) if name in p.get("projects", []))
        text, count = re.subn(rf'(<article class="project-entry" id="{pid}".*?<ul class="project-posts">).*?(</ul>)',
                              lambda m: m.group(1) + items + m.group(2), text, count=1, flags=re.S)
        if not count:
            print("projects.html: no story list for", pid)
    text = re.sub(r'<a href="/posts/[^"]*">[^<]*</a>(\.</p></header>)', f'<a href="{HUB}">{SERIES}</a>\\1', text)
    path.write_text(text)


def standalone_page(p):
    """A post outside any series: kicker "Writing · topic", an All writing link, no pager."""
    body = body_of(p)
    public = is_pub(p)
    sections = re.findall(r'<section id="([^"]+)"[^>]*>\s*<h2>(.*?)</h2>', body, flags=re.S)
    toc = "".join(f'<li><a href="#{sid}">{re.sub("<[^>]+>", "", h)}</a></li>' for sid, h in sections)
    if 'class="references"' in body:
        toc += '<li><a href="#references">References</a></li>'
    words = text_words(body)
    flag = "" if public else '<span class="draft-flag">Draft</span>'
    page = head(f"{p['title']} | Yaqi Hou", re.sub("<[^>]+>", "", p["standfirst"]), "post-page")
    page += f'''
<main id="main-content" class="detail-page">
  <header class="page-heading post-heading">
    <p class="post-kicker"><a href="/writing.html">Writing</a> · {html.escape(p.get("topic", "Essay"))}</p>
    <h1 id="post-title">{html.escape(p["title"])}</h1>
    <p class="post-standfirst">{p["standfirst"]}</p>
    <p class="post-meta"><time datetime="{p['date']}">{nice_date(p['date'])}</time> · {max(1, round(words / 230))} min read{flag}</p>
  </header>
  <div class="reading-layout"><aside class="contents"><nav aria-label="On this page"><p>On this page</p><ul>{toc}</ul></nav><nav class="series-nav" aria-label="More writing"><a href="/writing.html">All writing</a></nav></aside><article class="prose post-body">
{links(cites(body), public)}
</article></div>
</main>
'''
    return page + FOOT, words


EXCLUDE_START = "# writing-drafts-start (managed by scripts/writing.py: draft pages stay local)"
EXCLUDE_END = "# writing-drafts-end"


def exclude_drafts(paths):
    """List the draft pages in .git/info/exclude, so git never offers them for a commit."""
    path = SITE / ".git" / "info" / "exclude"
    text = path.read_text() if path.is_file() else ""
    text = re.sub(rf"\n?# writing-drafts-start.*?{re.escape(EXCLUDE_END)}\n?", "\n", text, flags=re.S).rstrip("\n")
    block = "\n".join([EXCLUDE_START, *sorted(paths), EXCLUDE_END])
    path.write_text((text + "\n\n" if text else "") + block + "\n")


def rows():
    """One row per post, series parts first, for `list`."""
    out = []
    for i, p in enumerate(POSTS):
        out.append(dict(kind="series", part=i + 1, slug=p["slug"], status=p.get("status", "draft"), date=p["date"],
                        title=p["title"], words=text_words(body_of(p)), minutes=minutes(p), url=url(p),
                        refs=len(re.findall(r'<li id="ref-', body_of(p))), figures=body_of(p).count("<figure")))
    for p in STANDALONE:
        out.append(dict(kind="standalone", part=None, slug=p["slug"], status=p.get("status", "draft"), date=p["date"],
                        title=p["title"], words=text_words(body_of(p)), minutes=minutes(p), url=url(p),
                        refs=len(re.findall(r'<li id="ref-', body_of(p))), figures=body_of(p).count("<figure"),
                        topic=p.get("topic", "Essay")))
    return out


def build():
    posts_dir = SITE / "posts"
    posts_dir.mkdir(exist_ok=True)
    drafts = set()
    pages = [(url(p), *post_page(i, p), p) for i, p in enumerate(POSTS)]
    pages += [(url(p), *standalone_page(p), p) for p in STANDALONE]
    for path, page, _words, p in pages:
        (SITE / path.lstrip("/")).write_text(page)
        if not is_pub(p):
            drafts.add(path.lstrip("/"))
    if not ALL_PUBLISHED:
        drafts.add(ALL.lstrip("/"))
    # Post images used only by drafts stay local too.
    public_text = "".join(page for _path, page, _w, p in pages if is_pub(p))
    for _path, page, _w, p in pages:
        if not is_pub(p):
            for img in re.findall(r'src="/(assets/img/posts/[^"]+)"', page):
                if f'"/{img}"' not in public_text:
                    drafts.add(img)
    # Remove generated post pages that no longer belong anywhere (renamed or re-dated posts).
    keep = {path.split("/")[-1] for path, *_ in pages} | {"index.html", HUB.split("/")[-1], ALL.split("/")[-1]}
    for old in posts_dir.glob("*.html"):
        if old.name not in keep:
            old.unlink()
            print("removed", old.name)
    (SITE / "writing.html").write_text(writing_page())
    (SITE / HUB.lstrip("/")).write_text(series_page())
    (SITE / ALL.lstrip("/")).write_text(all_page())
    (posts_dir / "index.html").write_text(redirect("/writing.html"))
    (SITE / "writing").mkdir(exist_ok=True)
    (SITE / "writing" / "index.html").write_text(redirect("/writing.html"))
    (SITE / "projects").mkdir(exist_ok=True)
    (SITE / "projects" / "index.html").write_text(redirect("/projects.html"))
    patch_projects()
    (SITE / "feed.xml").write_text(feed())
    exclude_drafts(drafts)
    print(f"built {len(pages)} posts: {len(pages) - len(drafts & {p.lstrip('/') for p, *_ in pages})} published; drafts kept local: {len(drafts)} files")


def publish(slug, date, undo=False):
    """Mark a post published (dated `date`, default today) or, with undo, back to draft.
    Edits posts.json only; run `build` afterwards."""
    from datetime import date as _date
    data = json.loads(MANIFEST_FILE.read_text())
    for entry in data["series"]["parts"] + data.get("standalone", []):
        if entry["slug"] == slug:
            entry["status"] = "draft" if undo else "published"
            if not undo:
                entry["date"] = date or _date.today().isoformat()
            MANIFEST_FILE.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n")
            print(f"{slug}: {entry['status']}, {entry['date']}. Run `build` next.")
            return
    sys.exit(f"no post with slug {slug!r}")


def main():
    import argparse
    ap = argparse.ArgumentParser(description="Assemble the Writing pages: series parts, standalone posts, Writing, the hub, the feed.")
    sub = ap.add_subparsers(dest="cmd")
    sub.add_parser("build", help="write every page (the default)")
    ls = sub.add_parser("list", help="every post with its status, date, size and URL")
    ls.add_argument("--json", action="store_true", help="machine-readable output")
    pb = sub.add_parser("publish", help="mark a post published (or --undo: back to draft)")
    pb.add_argument("slug")
    pb.add_argument("--date", help="publication date, YYYY-MM-DD (default: today)")
    pb.add_argument("--undo", action="store_true")
    args = ap.parse_args()
    if args.cmd == "list":
        data = rows()
        if args.json:
            print(json.dumps(data, indent=1, ensure_ascii=False))
        else:
            for r in data:
                tag = f"part {r['part']:>2}" if r["part"] else r["topic"][:7].ljust(7)
                print(f"{r['status']:<9} {r['date']}  {tag}  {r['minutes']:>2} min  {r['refs']:>2} refs  {r['figures']} fig  {r['title']}")
            print(f"{sum(r['status'] == 'published' for r in data)} published, {sum(r['status'] != 'published' for r in data)} drafts")
    elif args.cmd == "publish":
        publish(args.slug, args.date, args.undo)
    else:
        build()


if __name__ == "__main__":
    main()

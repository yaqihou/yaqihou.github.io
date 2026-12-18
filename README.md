# Yaqi Hou — personal website

This website is plain HTML, CSS, and JavaScript. The checked-in pages are the
site itself: no build step, static site generator, templates, Ruby, Sass, or
package installation is required.

## Edit

- `index.html`: homepage.
- `aboutme.html`, `professional.html`, `research.html`, `publications.html`: detail pages.
- `writing.html`: the Writing tab: a shelf of series, then every post, newest first.
- `posts/YYYY-MM-DD-<slug>.html`: one page per post, the date prefix being the post's date.
  `posts/home-cooked-software.html` is the hub of the series *Home-Cooked Software* (map of
  the three acts, parts, code-name glossary, references). Parts not yet published are listed
  there by title and standfirst, unlinked, as "Coming soon". A one-page edition of the whole
  series (`posts/home-cooked-software-all.html`) is published only once every part is out.
- `projects.html`: the Projects tab, product-first: what each project does, three highlights,
  its status and links to its posts. Projects sit in groups (now one, "Home-cooked apps,
  2026"), so older or unrelated projects can get their own group.
  Screenshots are WebP files in `assets/img/projects/`; a project without a safe demo shows
  a "Screenshot coming" placeholder that says why.
- `feed.xml`: the Atom feed, one entry per published post. Every page head links to it.
- `assets/css/style.css`: light/dark tokens, typography, layouts, and responsive styles.
- `assets/js/navigation.js`: navigation, theme switching, and native disclosure helpers.
- `assets/js/field.js`: homepage-only thread animation and spring interaction.
- `assets/js/research.js`: research-only diagram motion during hover or keyboard focus.
- `assets/js/theme.js`: applies the saved theme before the first paint.
- `assets/fonts/`: self-hosted Afacad and Public Sans, with licenses under `licenses/`.
- `assets/img/`, `assets/images/`, and `CV/`: images and downloadable CVs.
- `404.html`: custom error page.

Each page contains its complete markup, including navigation and footer. Edit
those shared sections in each page when needed. Content and native disclosures remain usable without
JavaScript. Fonts are served locally. The existing MathJax CDN remains an external
resource on the research and publications pages.
The copyright year is now explicit HTML; update it when needed.

The directories `aboutme/`, `professional/`, `research/`, `publications/`,
`writing/` and `projects/` contain small redirects (`posts/index.html` redirects to
`/writing.html`) to their `.html` pages. They preserve extensionless URLs
on ordinary static hosts; JavaScript redirects also carry query strings and
fragments. With JavaScript disabled, the HTML refresh still opens the page.

## Preview and check

From this directory, with Python 3 available through `uv`:

```sh
uv run --no-project python scripts/preview.py
uv run --no-project python scripts/check_site.py
```

Open `http://127.0.0.1:8000/`. Use `--port 8080` to choose another port.
To try it on a phone on your tailnet, add `--host "$(tailscale ip -4)"` and open that
address on port 8000 from the phone. Don't bind to `0.0.0.0`.
The command stays in the foreground of the terminal where you run it; press
Ctrl-C to stop. A preview launched by a coding tool runs in that tool's process
session instead of opening a terminal window. `--port 0` selects an available
port and prints its URL. This local preview is separate from the public site.
The preview copies public files into a temporary directory and serves that copy;
it does not render or compile anything. Restart it after edits. Repository files,
local notes, and anything not on the allowlist are excluded. The temporary copy is
removed when the server stops. No Python packages are needed.

While editing, add `--live`: the working copy is served directly (still only the
allowlisted public files, with caching off) and open pages reload themselves within
a second of any public file being saved. One watcher thread checks the files twice a second
and pushes changes over a single Server-Sent Events stream (`/__live`), which all tabs share
through a SharedWorker; pages don't poll, and the stream isn't logged. The reload script is added to pages as they
are served; the files on disk are unchanged. New `posts/*.html` pages are served without a restart; a change to
`scripts/preview.py` itself (its allowlist) needs one. Use the default mode for a last check of
exactly what will be published.

### Posts

A post page is the detail-page layout with a post heading (kicker linking to the series,
title, one-sentence standfirst, date and reading time), a contents sidebar, the article
(a series part opens with a "where we are" strip: the act, a numbered mini map with the
current part filled, and "This part covers / You'll come away with" lines),
a closing "What I'd tell a friend" line, a numbered References list and a previous/next
pager. Citations are `<sup class="cite"><a href="#ref-N">N</a></sup>`. A post in a series
has "Part N of …" in its kicker, a row on the series index, and a pager. A standalone post has
the kicker "Writing · topic", an "All writing" link in the sidebar and no pager; its label in
the list is its topic, or "Essay". Every post, standalone ones included, closes with the
"What I'd tell a friend" line before its References.

The writing pages (posts, `writing.html`, the series hub, `feed.xml`, and the "The story"
links on `projects.html`) are generated by `scripts/writing.py` from private sources: one
metadata file and the post bodies, kept out of the repository (`docs-dev/writing/`). The
script writes plain HTML; there is still no build step for the site. Edit the sources and
rebuild; don't edit those pages by hand.

```sh
uv run --no-project python scripts/writing.py list            # every post: status, date, size
uv run --no-project python scripts/writing.py publish <slug>  # mark it published, dated today
uv run --no-project python scripts/writing.py                 # rebuild the pages (production)
```

**Review threads.** Drafts are discussed in threads anchored to a passage, following
"review-threads/1", the standard of the Redline browser extension. The source keeps only markers,
`<!--THREAD t3-->the passage<!--/THREAD t3-->`; the conversation (quote, status, messages from
the person or an agent) lives in `threads/<slug>.json` beside the private sources. In the dev view
each post links its thread endpoint (`<link rel="review-threads">`, served by `preview.py --live
--dev` at `/__dev/api/review-threads?doc=<slug>`); the passage sits between empty milestones,
highlighted, with a numbered badge that opens the thread. The site's own panel or Redline reads and
writes there. The production build drops the markers and keeps the text, and `check_site.py` fails
if any thread trace reaches a public page.
While a reply is being typed (in the site's panel or in Redline), `<html>` carries
`data-review-busy` and the live reload waits; it reloads once the text is sent or dropped.

```sh
uv run --no-project python scripts/writing.py review list [<slug>] [--all] [--waiting agent|human] [--json]
uv run --no-project python scripts/writing.py review add <slug> --quote "the passage" --text "PRIVATE? why"
uv run --no-project python scripts/writing.py review reply <slug> t3 --text "..." [--as NAME]
uv run --no-project python scripts/writing.py review resolve <slug> t3 [--text "closing note"]
uv run --no-project python scripts/writing.py review check     # markers and threads agree
```

`review migrate` converts the older inline notes (`<!--REVIEW: note-->text<!--/REVIEW-->`) and
thread files from before the standard.

Each post has a status. Only published posts get a public page, a place in Writing and the
feed, and links from other pages; a link to an unpublished post becomes plain text.

There are two views of the site:

- **Production** (the repository): what a push publishes. The normal build writes approved
  posts only; draft pages are never written into the repository, and their paths (plus images
  only drafts use) are listed in `.git/info/exclude` as a second guard.
- **Development** (`.dev-site/`, git-ignored): every post, as if all were published, with a
  Draft flag on drafts. `writing.py --dev` writes only the generated pages there; the preview
  serves them over the working copy.

```sh
uv run --no-project python scripts/preview.py --live --dev     # review everything, drafts included
uv run --no-project python scripts/preview.py --live           # what a push would publish
uv run --no-project python scripts/check_site.py --dev         # links and anchors, drafts included
uv run --no-project --with playwright python scripts/check_render.py --dev
```

`preview.py --dev` builds `.dev-site/` when it starts, and with `--live` rebuilds it (and
reloads open pages) whenever a post source, `posts.json`, `projects.html` or the generator is
saved. Without `--dev` the checks and the preview look at production only.

With `--live --dev` the preview is also the **writer dashboard**, at `/__dev/`: every post
with its stage (Draft, Approved: marked published but the production build hasn't run, Built:
not committed, Committed: not pushed, Live), a Publish button with a date, Back to draft, and
an editor for each post's metadata (date, title, standfirst, topic; for series parts also act,
"covers", "takeaway", map label and projects), plus each post's open review threads. Every page
in this view carries a small dev bar with the post's stage and a Publish button. On a post, the
bar also lists its threads: click a badge to read and reply, Resolve or Reopen, or select a passage
and click Comment to start a thread. Publishing a post with open threads prints a note. All of it
goes through the same commands as the CLI:

```sh
uv run --no-project python scripts/writing.py set <slug> date=2026-12-01 "title=New title"
```

Nothing reaches the public site until the release step: production build, checks, commit, push.
The dashboard's files are in `scripts/devtools/`; its write endpoints accept only same-origin
JSON requests, and exist only in `--live --dev`.

### Other checks

```sh
uv run --no-project python scripts/check_private.py        # zero hits before publishing
uv run --no-project --with playwright python scripts/check_render.py [--shots DIR]
```

`check_private.py` scans every public file (pages, posts, feed, images) and `scripts/`
(GitHub Pages serves every committed file, not only the pages) for private
terms listed in the git-ignored `docs-dev/private-terms.txt` (one per line; `re:` for a
regular expression, `writing:` to apply a term only to posts, the series and the gallery) and
for built-in patterns: addresses, tailnet names, home and synced-folder paths, email
addresses, and, in writing, currency amounts and port numbers. It also rejects image
metadata (EXIF, XMP, text chunks). Matches are reported by file and line without echoing
the term; `--json` gives a machine-readable report.

`check_render.py` copies the public files to a temporary folder, serves them on a loopback
port it chooses, renders Writing, the series index, two posts and the gallery in headless
Chrome at 390, 820 and 1280 px in both themes, and fails on horizontal overflow, broken
images, script errors or diagram text under 9 px. The server stops when it finishes.

`scripts/capture/` takes project screenshots: `redact.js` rewrites private-looking text in
the page, and `capture.py` redacts three times, rescans every visible string, refuses to
save on any match, and writes a metadata-free WebP. Run it only against demo or sample data.

## Publish

GitHub Pages publishes these files directly from the repository root. The live
repository settings were verified through the GitHub API on September 16, 2026:

- Source: **Deploy from a branch**, **main**, **/ (root)**.
- Custom domain: **yaqihou.com**.
- **Enforce HTTPS**: enabled.

The empty root `.nojekyll` disables Jekyll; `CNAME` retains `yaqihou.com`.
Keep both files at the publishing root alongside `index.html` and `404.html`.
No custom build workflow or Python runtime is needed on GitHub Pages. See
[GitHub's static-file publishing documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site).

To deploy, commit the pages, assets, redirect directories, `.nojekyll` and `CNAME`,
then push to `main`. Local untracked
files are not deployed until committed and pushed. Review the selected files:
the preview's public-file allowlist only controls the local preview, not GitHub
Pages. Any additional files committed to the publishing source may be public.
After the Pages deployment succeeds, check the live homepage, extensionless
links, CV downloads, and a missing URL for the custom 404.

For another static host, upload the public pages, redirect directories, `assets/`,
the published CVs, and `404.html`. Configure the host to use `404.html`
for missing paths. The site expects to be hosted at the domain root.

## History

The site began as a Jekyll site. Its pages were rendered once to plain HTML, then
redesigned; the Jekyll sources, theme images, the 2020 sample post and its feed were
removed in December 2026 and remain only in Git history. The Writing and Projects tabs,
the first series and a hand-written Atom `feed.xml` were added in December 2026.

## Design and behavior

Light is the default, even if the operating system prefers dark. The theme button
saves an explicit preference in local storage and reuses it on every page. When
storage is unavailable the switch still works for the current page. Supported
browsers cross-fade the page with a small vertical transition; other browsers
transition colors. Reduced-motion preferences remove both effects.

The homepage’s canvas is an abstract field study inspired by overlapping curves
and interference, not a physical simulation or a research result. The composition
moves gently on its own. A compact cursor contact pushes flexible thread segments; connected, damped
springs carry the bend and momentum along each strand before it settles. On wide screens
with a mouse the ring stays in the hero's right column while scrolling. As the name
scrolls up under the header, its other letters fold away and Y, H and the period glide
into the header's "yh." wordmark, shrinking and turning lowercase, and lift back out when
scrolling up; the wordmark is faint on the home page while the name shows. The dock runs at
every width, phones included, over at least 150–180px of scrolling
(`FEATURES.nameDock` in `assets/js/field.js`).
Every load or reload of the home page that starts at the top opens with the name lifting
out of the wordmark (0.68s); history moves and links to a fragment don't, and a scroll
position the browser restores shows its state at once. Following a link away while the
name shows, the page changes immediately and, where cross-document view transitions are
supported, the name flies into the next page's wordmark as part of the page transition.
A scroll-driven hero sequence also exists but is switched off (`FEATURES.scrollHero`):
scrolling through the hero drops the ring into a strip that opens into a full-width band,
while the intro and links dissolve into paired threads that cross to the right column
beside the name, all driven by one smoothed scroll progress.
Drawing continues when focus changes and stops while the artwork is offscreen.
Browsers may throttle hidden tabs; ambient motion follows elapsed time on return.
Reduced-motion visitors get a static composition and today's hero layout. At widths of
900px or less and on touch/coarse-pointer devices the same canvas becomes a short wide band
(110–150px) of threads bent slowly by
two-source interference; a finger or pressed mouse parts the threads it touches by about
one thread gap, the bend spreads to a few neighbours and settles, while a hovering mouse only
brushes them. Resizing across the 900px breakpoint carries the shape across the page as the
rings unfold into the band (or the band gathers back into rings) over about 1.4 seconds.
The artwork has no caption or pause label.

Same-origin page navigation uses a short native cross-fade in supporting browsers
(old and new pages fade on the same 220ms curve, so the shared header stays solid);
ordinary navigation remains the fallback. Reduced motion disables the page fade.
Links have small directional-arrow and underline feedback. Detail-page headings
have a short, inset rule accent. On desktop, heading scale and sidebar title
opacity, position, and size follow scroll progress continuously in both directions.
Mobile keeps the ordinary contents label; reduced motion keeps a static handoff.

Detail pages have a table of contents and native `details` elements. The research
and professional pages also have an expand/collapse-all control. The full original
work examples and technical skills are consolidated into the seven application
rows and remain in the HTML; no client-side fetching or
template rendering is used. The Work page opens with dated career milestones and
maps tools to applications without requiring expansion. Its optional disclosures
hold the longer examples. The Research page has centered conceptual diagrams linking into the article, with
looping hover and keyboard-focus motion;
all publication and presentation entries are maintained only in `publications.html`.
The old Research publication/presentation anchors retain links to that page.

Career dates and titles were checked against the LinkedIn profile on September 15,
2026. The user confirmed that the SAVP role ran January–September 2026. The current
role is Lead Quantitative Analytics Specialist, VP, from September 2026. Keep the
homepage, About page, and career timeline in sync when changing the current role.
Professional content was updated in September 2026 using
the May 2026 CV (now published as `CV/Yaqi-Hou-CV-Industry.pdf`) and the owner's
current role description.
The Work, Home, and About pages reflect the Model and AI Solutions (MAIS) team,
AI solutions and adoption, advanced analytics, and working-group leadership.
The owner's current description takes precedence over the older title and team
name in the May CV. Titles and dates live in the career timeline; the main
experience section is organized by functional role: Model and AI Solutions,
Market Risk Analytics, and Commodities Pricing. Each uses a role label, short
overview, and expandable contributions. The downloadable
PDFs are separate documents and were not revised or replaced in this update.

The Connect email is intentionally plain text, `yaqi.hou at yahoo.com`, with no
`mailto:` target. Do not reintroduce the literal address in hidden attributes.

`PRODUCT.md` records the brief. `DESIGN.md` records the implemented visual system.
Development review artifacts under `.impeccable/` are local working material and
are not part of the public preview.

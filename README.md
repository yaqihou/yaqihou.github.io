# Yaqi Hou — personal website

This website is plain HTML, CSS, and JavaScript. The checked-in pages are the
site itself: no build step, static site generator, templates, Ruby, Sass, or
package installation is required.

## Edit

- `index.html`: homepage.
- `aboutme.html`, `professional.html`, `research.html`, `publications.html`: detail pages.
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

The directories `aboutme/`, `professional/`, `research/`, and `publications/`
contain small redirects to their `.html` pages. They preserve extensionless URLs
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
a second of any public file being saved. The reload script is added to pages as they
are served; the files on disk are unchanged. Use the default mode for a last check of
exactly what will be published.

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
removed in December 2026 and remain only in Git history. There is no feed until the
first post: a hand-written Atom `feed.xml` will return with it.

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

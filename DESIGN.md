---
name: Yaqi Hou
description: A personal field study in complex systems, with clear introductions and generous reading space.
colors:
  bg: "#f8f7fb"
  surface: "#eee9f5"
  ink: "#2e2639"
  muted: "#665b73"
  accent: "#654583"
  line: "#d7cedf"
  highlight: "#d9eca6"
  highlight-ink: "#304215"
  footer-bg: "#30263d"
  footer-ink: "#f5f0fc"
  field-line: "#725090"
  field-accent: "#a19b3f"
  dark-bg: "#211b28"
  dark-surface: "#2c2435"
  dark-ink: "#f2eaf9"
  dark-muted: "#bfb0cd"
  dark-accent: "#cab0e6"
  dark-line: "#51425f"
  dark-footer-bg: "#17131d"
  dark-field-line: "#b395d0"
  dark-field-accent: "#c3d59a"
typography:
  display:
    fontFamily: "Afacad, 'Trebuchet MS', sans-serif"
    fontSize: "clamp(3rem, 6.8vw, 6rem)"
    fontWeight: 500
    lineHeight: 1.08
    letterSpacing: "-.025em"
  headline:
    fontFamily: "Afacad, 'Trebuchet MS', sans-serif"
    fontSize: "clamp(2.2rem, 4vw, 3.5rem)"
    fontWeight: 500
    lineHeight: 1.08
    letterSpacing: "-.025em"
  title:
    fontFamily: "Afacad, 'Trebuchet MS', sans-serif"
    fontSize: "2rem"
    fontWeight: 500
    lineHeight: 1.08
    letterSpacing: "-.025em"
  body:
    fontFamily: "'Public Sans', system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.75
  navigation:
    fontFamily: "'Public Sans', system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.75
  label:
    fontFamily: "'Public Sans', system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.75
  disclosure-title:
    fontFamily: "Afacad, 'Trebuchet MS', sans-serif"
    fontSize: "24px"
    fontWeight: 500
    lineHeight: 1.3
rounded:
  control: "5px"
  action: "6px"
  pill: "24px"
spacing:
  compact: "8px"
  small: "12px"
  text-gap: "20px"
  mobile-gutter: "24px"
  section-gap: "40px"
  tablet-gutter: "48px"
  wide-column-gap: "80px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.bg}"
    rounded: "{rounded.action}"
    padding: "13px 21px"
  button-primary-hover:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.bg}"
  text-link:
    textColor: "{colors.ink}"
    padding: "10px 0"
  theme-control:
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "8px 14px"
  disclosure-control:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "10px 14px"
    typography: "{typography.label}"
  navigation:
    textColor: "{colors.ink}"
    typography: "{typography.navigation}"
  disclosure:
    textColor: "{colors.ink}"
    padding: "23px 4px"
---

# Design System: Yaqi Hou

## Overview

**Creative North Star: "A personal field study"**

The site pairs a cursor-reactive field drawing with the directness of a personal introduction. Pale lilac grounds, plum lettering, open sections, and humanist display type give technical work a thoughtful, approachable setting. Reading pages carry the same materials into long-form content.

The presentation is spacious at the page level and compact within lists. Headings establish hierarchy; thin rules separate related entries; native disclosures let readers choose their depth. This records the finished plain HTML, CSS, and JavaScript implementation, with no approved visual comp. The source of truth is `assets/css/style.css`, with interaction behavior in `assets/js/theme.js`, `assets/js/navigation.js`, and the homepage-only `assets/js/field.js`.

**Key Characteristics:**

- Plum and pale lilac, with chartreuse reserved for selection and optical accents.
- Afacad display lettering paired with Public Sans reading text.
- Continuous sections, open rows, and fine dividing lines.
- A gently evolving field drawing with local spring-based thread interaction.
- Light by default, with a persistent dark option and native disclosures.

## Colors

The palette combines a cool, near-white ground with warm plum text and quiet lilac surfaces.

### Primary

- **Plum accent** (`accent`): emphasized role text, inline article links, interactive hover states, active navigation, and focus outlines.
- **Light plum accent** (`dark-accent`): the equivalent emphasis in dark mode.

### Secondary

- **Chartreuse highlight** (`highlight`, `highlight-ink`): text selection and hover emphasis inside the dark connection section.
- **Optical plum and olive** (`field-line`, `field-accent`): the canvas line families. Their dark variants keep the artwork distinct against the dark surface; they are drawing colors, not reading-text colors.

### Neutral

- **Chalk ground** (`bg`) and **pale lilac surface** (`surface`): the page and continuous supporting bands, code blocks, and disclosure controls.
- **Plum ink** (`ink`), **muted plum** (`muted`), and **lilac rule** (`line`): primary text, supporting text, and separators.
- **Deep plum ground** (`footer-bg`) and **pale footer ink** (`footer-ink`): the connection section's reverse-color treatment.
- **Dark counterparts** (`dark-bg`, `dark-surface`, `dark-ink`, `dark-muted`, `dark-line`, `dark-footer-bg`): replacements applied through the same CSS variables when `data-theme="dark"`. Highlight colors and footer ink remain shared.

The frontmatter preserves the source hex values. Dark-prefixed entries document overrides rather than additional accents. The declared but unused `surface-deep` variable is intentionally excluded from the normative palette.

**The Paired Theme Rule.** Apply colors through semantic CSS variables so text, boundaries, surfaces, and the drawing change together when the visitor switches themes.

## Typography

**Display Font:** Afacad, with Trebuchet MS and sans-serif fallbacks.

**Body Font:** Public Sans, with system-ui and sans-serif fallbacks.

Both families are self-hosted WOFF2 files under `assets/fonts/`, with normal weights (400–700) and swap loading. Afacad supplies open, rounded character; Public Sans keeps dense professional and academic text legible. The hierarchy uses fluid headings and contextual sizes, not a strict modular ratio.

### Hierarchy

- **Display:** the frontmatter display role is the global heading base. The home name becomes `clamp(4rem, 17vw, 5.5rem)` on small screens. Detail-page titles use `clamp(3rem, 5.2vw, 4.6rem)`, then (48px) on mobile.
- **Headline:** the global section-heading role is fluid. Article section headings use (2.5rem), then (34px) on mobile.
- **Title:** global tertiary headings use the title role. Article subheadings use (1.9rem), then (28px) on mobile. Disclosure titles use their distinct frontmatter role, reducing to (23px) on mobile.
- **Body:** the main reading role reduces to (16px) on mobile, and article prose does so at the intermediate breakpoint. Introductory article paragraphs use (19px / 1.8), reducing to (18px). Reading text is limited to (72ch).
- **Navigation and label:** Public Sans supports navigation, captions, dates, and controls. Supporting labels stay in normal sentence or title case; compact skill metadata sometimes uses (11px).
- **Wordmark:** the `yh.` identity uses Afacad (600, 42px / 1, −.04em), reducing to (38px) on mobile.

**The Two Voices Rule.** Use Afacad for identity and reading hierarchy, and Public Sans for body text, navigation, and supporting information.

## Layout

The main container caps at (1200px). Below (1320px), it uses side margins of (48px); at (720px) and below, margins become (24px). Shared breakpoint adjustments also occur at (900px). The fixed values in the spacing frontmatter are recurring measurements, not a claim that every gap belongs to a uniform scale.

Wide home sections use paired columns with varied proportions. The home introduction pairs a narrow heading with wider prose; work sections use equal columns. The work section uses a large section title above two smaller editorial titles. At the mobile breakpoint, paired columns become single-column flows. The redundant homepage exploration list has been removed. Section spacing typically ranges from (60px) to (100px) on large screens and becomes more compact on mobile.

Detail pages pair a sticky contents column (230px) with a flexible article and a (72px) gap. The intermediate layouts reduce the contents width to (200px), then (170px), with gaps of (48px), then (35px). On mobile the contents block moves above the article and becomes static. The article retains its readable line length.

The sticky header has an (88px) minimum inner height, becoming (76px) on mobile. Anchor scroll clearance is (112px), then (100px) on mobile. Print removes navigation and artwork, opens the reading layout, and exposes disclosure content.

## Elevation & Depth

The site uses no box shadows. Depth comes from pale tonal bands, fine borders, and the dark connection section. The header is opaque and sticky, separated by a single rule. The interference drawing gains depth through overlapping translucent lines, not through floating card surfaces.

**The Open Surface Rule.** Separate reading groups with spacing, tonal bands, or fine rules; preserve the flat surfaces used by the finished site.

## Shapes

Primary actions and code blocks have small corners; disclosure controls use a slightly smaller radius. Theme and menu controls use pill silhouettes. Content rows remain square and open. Borders are generally a single pixel; keyboard focus is a separate accent outline (3px) offset by (5px).

The artwork floats directly on the page background, without a frame or colored backdrop. On wide screens with a mouse it stays a ring in the hero's right column while scrolling. At 900px and below, and on touch or coarse-pointer devices, it becomes a full-bleed band under the hero text whose edges fade out. Directional icons are inline stroked SVG; disclosure chevrons are drawn with CSS borders.

## Components

### Primary actions and text links

Primary links use ink fill and ground-colored text, compact rounded corners, and a minimum height of (48px). Hover changes the fill to accent. The home action uses the surrounding (14px) type, with tighter mobile padding and (13px) type. Text links pair a label with an inline arrow, acquire an underline on hover, and share the global focus outline. These are real links with native destinations.

### Theme and menu controls

Outlined pills are transparent at rest, with a minimum height of (44px). Hover adds the pale surface and strengthens the border. On mobile the theme label hides while the SVG icon and accessible action label remain. Dark mode is explicitly chosen; light remains the default. The preference persists across pages and synchronizes across tabs.

Theme changes use a view-transition fade when available: old content exits over (420ms), new content enters over (520ms) with a small vertical movement. The fallback transitions background, text, borders, and fill over (380ms). Reduced motion suppresses these transitions. The theme control is disabled while a view transition finishes.

### Navigation

Desktop navigation is an open horizontal row with an accent underline for the current page. On mobile, JavaScript exposes a Menu control and an expandable vertical list with fine row dividers; the current page uses accent text and stronger weight. Escape closes the menu and restores focus to its control. Outside clicks and selecting a link also close it. Without JavaScript, links remain visible.

### Reading disclosures

Native `details` and `summary` retain their browser interaction model. A fine top border separates each item; the final item also has a bottom border. The summary has generous vertical padding, an Afacad title where appropriate, and a CSS chevron that turns over (220ms) when open. Hover changes summary text to accent; keyboard focus uses the global outline. Narrow summaries wrap metadata below titles.

The pale, compact expansion control toggles all article disclosures. Following a fragment opens ancestor disclosures before scrolling. Printing temporarily opens all details and restores the previous state afterward. No additional hover or active treatment is currently defined for the bulk expansion control.

### Interference field

The home artwork contains 46 closed paths in plum and olive. Cached harmonics
keep the threads moving gently on their own, with a slow phase drift. Each strand
has 210 spring-connected points: restoring stiffness 55/s², neighboring tension
450/s², and damping 10/s. Integration uses substeps no longer than 1/120 second. Settled spring offsets
sleep below 0.001px displacement and 0.01px/s velocity while ambient drift
continues. Cursor contact rejects distant points before calculating distances.
The cursor contacts a compact region (6.5% of the shorter canvas dimension),
pushing across each strand's tangent and transferring some stroke momentum.
Swept contact catches fast strokes; tension propagates each bend, and damping
settles the release. This is a stylized spring model, not a scientific simulation.
There is no caption or pause label.
Focus loss releases cursor contact without stopping ambient motion. Browsers can
throttle hidden tabs; elapsed time preserves the ambient phase on return. Drawing
stops offscreen. Reduced motion keeps the drawing static. Widths of 900px and
below, touch devices, and coarse pointers get the band below instead.

On those screens the field becomes a wide band (110–150px tall, 30% of the viewport width, edge to edge with
12% faded margins) of 9–17 horizontal threads, the lowest three in olive. Two
coherent point sources sit just below the band; the threads rise and fall with the
sum of their circular waves, so the hyperbolic fringes of two-source interference
appear as rows that swell and flatten. The motion is unhurried: the wave turns at
0.45 rad/s with a wavelength of 13% of the band's width (at most 560px), and the
sources' spacing and centre breathe over minutes, so the fringes drift. Each thread
is a string of the rings' damped springs (55/s², 450/s², 10/s), pinned at its ends.
A finger or a pressed mouse parts the threads around the contact (a radius of 22%
of the band height, 30–52px) with a smooth, soft-centred push: a tap lifts the nearest
threads by about one thread gap (around 15px) and carries into two or three neighbours
on each side, a drag leaves a wake of the same size, and the band settles below half a
pixel within about 0.7 seconds of release. A hovering mouse only brushes them, at 30%
strength (about 5px). Distant threads and points are rejected
before any distance is computed, and settled threads sleep. Vertical swipes still
scroll the page. The band redraws at 30 frames a second, at full rate only while
touched, settling or transforming, and caps pixel density at 1.5. Like the rings, it
is a picture of interference, not a solver; it stops offscreen and is static under
reduced motion.

Crossing the breakpoint transforms one shape into the other over 1.4 seconds, and the
shape travels continuously from where it was on the page to where it lands. Every
shape is written as 46 closed loops: a ring strand cut open at its leftmost and
rightmost points, or a band thread traced out and back. The canvas both moves (beside
the text, then below it) and resizes, so the transformation is drawn in page
coordinates on a temporary fixed overlay (no pointer events, hidden from assistive
technology, under the sticky header) while the real canvas stays blank. Each loop eases
(cubic in-out, 0.95s) from its old place and form into its new one, staggered over 0.45s
from the inner strand outward. Narrowing the window stretches the rings open into
threads; widening gathers the threads back into rings. The 46 strands share the band's
threads; one per thread stays and the rest fade onto it. The band's faded margins are
reproduced along each loop's ends in proportion to how band-like it is, which also keeps
the cut ends hidden while threads gather into rings; a loop's return arc fades as it
flattens onto its outward arc. The overlay follows scrolling and hands off to the real
canvas at the end. Crossing back mid-way starts again from the shape on screen. There is
no transition on first load, under reduced motion, or when neither the old nor the new
position is in view.

**Scroll-driven hero sequence: built, switched off.** The sequence below is in `field.js`
but off (`FEATURES.scrollHero = false` at the top of the file): with it off nothing adds
the `field-scroll` class, the reserve row or its listeners, and the desktop hero is the
two-column hero with the ring in the right column, which stays a ring while scrolling.
Setting the flag to `true` restores the behaviour described here.

On the home page, on wide screens with a mouse and with motion allowed, scrolling
re-lays out the hero. Raw progress runs linearly from 0 at the top of the page to 1 after
scrolling 105% of the hero's height (at least 600px; about 720px at 1280–1440px wide). A
critically damped spring (rate 14/s, within 2% in about 0.4 seconds, stepped exactly from
the single frame loop and asleep once settled) carries the shown progress toward it, so a
fling plays every stage in order and a reversal retraces the same path. Both movements
read this one value, in a fixed order, so the ring and the text never meet:

- **Shape, 0–0.38.** Each strand falls (sine easing, staggered by 12% from the inner
  strand outward) and flattens into a short strip under the right column, clearing the
  column before the text arrives.
- **Shape, 0.3–1.** The strip opens rightwards (0.3–0.9, staggered by 15%), then leftwards
  under the text's old place (0.74–1, staggered by 6%, joined over a 160px seam), into a
  band (8% of the viewport width, 100–130px tall) spanning the page edge to edge,
  its ends faded over 12% as on phones.
- **Text, 0.4–0.8.** The intro, links and resources move into the right column (below).

At the end the name, the moved text and the band form one group: the band sits 48px
below the taller of the name and the moved text, and the group is centred in the hero's
height, the name moving down to its top (about 35px at 1440px). The hero keeps its height
(689px at 1440px, as without the effect); a reserve row is added only if the group is
taller than the hero. The shape keeps its drift, waves and spring contact throughout; at
the end the band takes pointer input like the phone band. One canvas (at most 1.5× device
pixels), behind the text and transparent to pointer events, covers the ring's square and
the band's box; contact is read from the whole hero. Both layouts are measured once (on
load, resize and font load), so nothing reflows while scrolling.

The text turns into threads as a function of progress, so scrolling back plays it
backwards. Each line of the intro and each link fades out over a thread drawn along its
baseline (in olive for the button); the thread curls into a wobbling loop (16–24px) and
travels with a partner (pieces pair in reading order; pairs staggered by 4%): the two
circle each other once around their shared centre, drawn in to 22px mid-flight, so their
paths cross. Each pair's centre runs level out of the old place, under the name, through a
gate between the name's text and the right column (midway between the name's final bottom
and the strip; alternate pairs pass 8px higher or lower, so pairs cross too), and level
into the new place, on two Hermite arcs at even speed; a soft floor keeps every loop 10px
clear of the strip. The thread opens along its new baseline as the text fades in. Fades
take 15% of the text's progress at each end, so the text is unreadable (opacity below
one half) for about 34% of the range, about 245px of scrolling. The elements only receive
a transform and an opacity, so links stay real links in their DOM and focus order. While
keyboard focus is in a moved block, progress heads for the nearer end of the text's
movement (0.4 or 0.8) instead of the scroll position, without scrolling the page. On load,
and on coming back into view, progress takes the scroll position at once. In development,
a sweep over progress (both directions, steps of 0.005) checks that no ring or band ink
falls inside the visible text's boxes or the loops' boxes, and that no loop crosses the
name. Reduced motion keeps today's two-column hero with a static ring.

**Name dock: on** (`FEATURES.nameDock`). On the home page, at every width (the ring hero
and the phone band alike) and with motion allowed, the name docks into the header
wordmark as it scrolls up under the sticky header. It is independent of the scroll-driven
sequence: it measures the name and the wordmark itself, follows its own progress, and
shares the field's single frame loop, which it keeps awake until it settles even when the
artwork is out of view. Dock progress runs from 0 at the top of the page to 1 as the
name's bottom edge passes under the header, but over at least 25% of the viewport height
clamped to 150–180px of scrolling (about 211px at 1280–1440px, 180px at 960px and on
phones, where the name would otherwise reach the header within 50–100px), through the same
spring as the scroll progress (rate 14/s). The copies may lead the real heading: their
starting points never rise above the header's bottom edge, so on small screens the letters
wait just below the header while the heading scrolls under it, then glide up into the
wordmark. The letters other than Y, H and the period fade and shrink onto the kept letter
before them (dock progress 0–0.35), closing the gaps (and joining the first line if the
name wraps); Y, H and the period then glide (0.2–1, staggered by 8%, Y first) on a gentle
arc bowing 10% of the distance, shrinking geometrically from the heading's size to the
wordmark's (96px to 42px at 1440px; 66px to 38px at 390px) and cross-fading from the
heading's capitals (Afacad 500) to the wordmark's lowercase glyphs (Afacad 600, -.04em).
The plum period travels and becomes the wordmark's. They land on the wordmark's own glyph
boxes (to within 0.02px at 360–1440px), and the wordmark takes over at full opacity. While
the name shows, the wordmark is faint (25% opacity) and fades to nothing as the letters
arrive, so the two never show at once. The moving letters are fixed-position copies above
the header (aria-hidden, transparent to the pointer, so the wordmark and the Menu button
stay tappable); the heading itself only turns transparent and stays in the document, and
the wordmark is at full opacity while it has keyboard focus. Glyph boxes are measured with
the layout; a new layout (resize, crossing the 900px breakpoint, font load) re-measures
and continues from the current dock progress. Frames only write transforms and opacities,
and nothing runs once settled. Other pages and reduced motion keep the wordmark as it is.

Every load or reload of the home page that starts at the top plays the dock backwards once
as an entrance; history moves (back/forward, including back/forward-cache restores),
links to a fragment and reduced motion have none. It runs on a clock rather than the
scroll: the name starts docked, as the wordmark, and lifts out of it over 0.68 seconds with
sine easing, unfolding into "Yaqi Hou." while the wordmark settles to its faint 25%. On
arrival by a link from another page of the site (`navigation.js` marks the click in
session storage; `theme.js` reads it once and adds `dock-site`), it starts 260ms after
navigation began, after the page's 220ms cross-fade; on direct visits and reloads, which
have no cross-fade, 120ms after `field.js` starts. If the visitor scrolls meanwhile, the
scroll spring takes over at the current position and speed.

Restored scroll positions snap. `theme.js` decides the first state before the first paint
and cannot know where the browser will restore a reload to, so every load and reload
starts as `dock-arrive` (heading hidden, wordmark at full opacity: the docked state, right
for most of the page) and history moves start as `dock-faint` (faint wordmark). `field.js`
then takes over from those classes: if the page is already scrolled when it starts, it
shows that position's state at once; and for 1.5 seconds after it starts, until the
visitor's first wheel, touch, key or pointer input, a scroll is taken for the browser's
restoration (Chrome restores a reload's position shortly after load; Firefox and Safari
at or before load) and snaps the dock to it, cancelling an entrance in progress. A
back/forward-cache restore snaps too. The navigation type comes from navigation timing,
with the legacy `performance.navigation` for older Safari and a plain load assumed
without either.

The hand-off is guarded: `field.js` removes the classes whatever happens during set-up,
and a failure in building the dock leaves the name in place and the artwork drawing. If
`field.js` is late (a slow or stalled request), `theme.js` removes the classes 700ms after
the first contentful paint (and on `load` at the latest) and the late `field.js` skips the
entrance; CSS returns both to normal after 3 seconds as a last fallback.

Leaving the home page by a link while the name shows (dock below one half), the page
changes at once; in browsers with cross-document view transitions, the old page's
`pageswap` hands the transition's `site-wordmark` name from the wordmark to the heading
(sized to its glyphs), so the browser carries the name into the next page's wordmark as
that page fades in: 400ms on a soft ease-out, scaled by height, the name fading out over
25–60% and "yh." in over 35–70%. `theme.js` on the next page sets `name-docking` from a
session-storage mark for that one transition. Elsewhere the page simply changes. A
back/forward-cache return undoes the hand-off and snaps to the scroll position. Between
other pages the wordmark has its own view-transition name, so it cross-fades on its own
(220ms) rather than inside the page's fade, and the header has its own too, so it holds
still. Reduced motion has none of this.

What home-page visitors see now: on wide screens with a mouse, the two-column hero with
the ring in the right column (it keeps drifting and answers the pointer, and stays a ring
while scrolling) and the name docking into the wordmark on scroll; across the 900px
breakpoint, the ring and the band carried across the page into each other; at 900px and
below or on touch devices, the 110–150px band that a finger parts, and the same name dock;
under reduced motion, a static ring and the wordmark as on other pages.

The concept is abstract, inspired by overlapping curves and interference. It is not
a physical simulation or data plot. The canvas is decorative and hidden from the
accessibility tree; no factual information or action depends on it.

### Fine details

The current Work timeline dot emits one thin plum ring every 5.5 seconds, with
most of each cycle spent at rest. The dot stays solid and the ring uses only
transform and opacity. An intersection observer pauses it offscreen; hidden tabs
pause it too. Reduced motion and print remove the ring, preserving the dot and
Current role text. No other timeline milestone pulses.

Theme icons turn 12 degrees on pointer hover or keyboard focus (240ms), and the
Back to top arrow moves upward by 3px (200ms). Touch devices do not inherit sticky
hover effects. Reduced motion preserves colors and focus outlines without these
spatial movements. Timeline milestone headings and nodes also take the accent color on hover or
focus within their existing links; the current-role ripple remains the sole loop.

### Navigation and small motion

Supporting browsers use native same-origin document transitions: a 220ms cross-fade
whose exit and entry share length and curve, so what both pages share (the header, the
menu, the footer) stays solid instead of dipping midway; the header and the wordmark have
their own view-transition names. Theme changes retain their separate 420/520ms fade and
slight vertical movement. Reduced motion disables navigation transitions.

Navigation underlines extend over 180ms; link arrows move 3px toward their destination
on hover or keyboard focus. Buttons transition their existing colors over 160ms.
Detail-page headings retain normal heading semantics and gain a short plum rule
accent (40px wide, inset 16px from the heading bottom), with a 420ms entrance and a
small extension on hover. The accent is separated from the Research panel by
28px of open space. The former full-width heading border is removed.

Above 720px, the main heading gently scales down and fades as it passes under
the sticky navigation. The sidebar title's opacity, 24px translation, and scale
(1.18 to 1) follow the final 180px of the contents column's approach to its sticky
position. This is continuous scroll progress, not a timed transition triggered
at a threshold; stopping or reversing scroll stops or reverses the presentation.
The compact title links to the original heading. A reserved grid cell prevents
layout jumps. A passive scroll listener coalesces updates into one animation
frame, reads layout before writes, and schedules no idle loop. Resize, font load,
and disclosure changes refresh the positions. On mobile, the ordinary On this
page label remains. Reduced motion changes the sidebar label without movement
and leaves the main heading untransformed. Article content always remains visible.

### Career timeline and explanatory diagrams

The Work page starts with five career milestones in a semantic ordered list. A fine
plum rule connects hollow nodes; the current role uses a filled node and a small
chartreuse label. Dates and full role names remain readable text. Milestones are
ordered by start date and evenly spaced, rather than plotted on a duration axis.
At 720px and below, the rule becomes vertical and entries stack in reading order.

The technology map uses six open, border-separated lanes. A small stroked icon,
purpose, and visible tool names connect to a business application. The former
Technology Stack and Technical Skills Deep Dive sections are consolidated into
Tools, skills & applications. Each lane preserves its example disclosure and
adds its matching full-width skill disclosure. Expanded skill groups align a
subcategory label with rows of names, proficiency levels, and application context;
at 900px and below, groups and descriptions stack. All original skill entries,
proficiency labels, counts, and contexts remain, as does the old deep-dive anchor. Desktop lanes read left to right;
mobile lanes place the application below the tools with a thin connecting rule.
Work contribution disclosures similarly keep a one-line summary visible.

The Research page's pale-lilac methods diagram connects few-body physics, automated
algebra, and many-body matter. Its SVGs illustrate particles, algebra, and waves;
they carry no numerical data. The figure caption, diagrams, and ordinary HTML labels
are center-aligned. Each diagram is an anchor to a related reading section and keeps
its native keyboard focus. Hover or keyboard focus keeps the diagrams moving: particles wander independently
between bounded random waypoints (1.2–2.6 seconds each) while their bonds follow;
algebra dashes flow continuously in 900ms cycles; three sine-wave paths travel
with 1.1-radian phase offsets. Particle and wave motion eases back to rest on exit.
Offscreen diagrams and hidden tabs stop their loops. The research-only script
handles the two geometry animations; algebra uses CSS.
Reduced motion retains color, underline, and focus feedback with static diagrams.
On mobile, the entries stack vertically. Directional arrows have been removed.

### Writing, posts and the project gallery

Writing and the series index use the reading layout: a sticky contents sidebar and a prose
column. The Writing page is a general index: a Series shelf (each series a row with a fine
accent rule on its left, its title, accent subtitle, one-line blurb and "N parts · date"), then
All posts, newest first, with the date in a left column and a small muted label under each
standfirst naming its series and part, or its topic. Nothing on the page is specific to one
series. Post lists are open rows separated by fine rules: a small number, the title with its
standfirst, and the date; at 720px and below the date drops under the title.

A series part opens with a "where we are" strip between fine rules: a muted line naming the
part and act, then the acts as small groups of numbered squares (fine-ruled outlines, the current
part filled with the accent), and two columns, "This part covers" and "You'll come away with",
under small accent labels (one column on mobile). The series hub shows the same structure as a
map: three act columns under an accent rule, each a fine vertical line with accent dots for its
parts (number, Afacad title, muted note); the columns stack on mobile. The read-all page prints
every part in order with an act label, a part heading and the same two lines, its sidebar
listing the parts by act.

A post heading stacks a small accent kicker ("Part N of …", linked to the series), the
Afacad title, a muted Afacad standfirst, and a meta line with date, reading time and a
chartreuse Draft flag while a post is unpublished. Citations are small raised accent numbers
linking to a numbered References list set in a smaller size under a fine rule. Body text
carries a light touch of emphasis: three to five key terms or phrases per post in Public Sans
600 (`<strong>`), at most one per paragraph, never in headings, links or the friend line.
In paragraphs it also carries a chartreuse highlighter stroke across the lower half of the
text (`--highlight`; mixed down to 34% in dark mode), so it reads apart from body weight;
bold labels at the head of list items stay plain 600.
There is no italic face, so `<em>` is reserved for titles and rare stress. The closing
"What I'd tell a friend" line sits between fine rules under a small accent label. Every post
ends with one, series part or standalone: one or two plain sentences of advice, no emphasis. The pager
shows previous and next as two columns of muted labels and titles, stacked on mobile. A code-
name glossary is a two-column definition list with fine rules, one column on mobile.

A post can open with a short aside (a pointer such as "Get Redline"): muted 15px body text
between fine rules under a small accent label, the friend line's quieter cousin.

A screenshot in a post sits in the same figure as a diagram: full column width, a fine
`--line` border on the surface colour, and a muted caption saying what is shown.

Diagrams are inline SVG drawn with the palette variables: outlined boxes, accent-outlined
boxes for the main actors, dashed zones for machines, solid wires for calls and dashed
wires for watching. Each diagram has a wide and a tall drawing; the tall one replaces the
wide one at 900px and below so text never drops under about 14px. Diagrams carry a title,
a description and a caption, and never show hosts, ports or addresses. Simple charts use
the same classes: accent bars, muted (`--line`) bars for the rest, a chartreuse bar for the one
value to notice, fine rules for axes, and direct labels instead of legends.
A dot chart uses an accent dot for the point to notice and muted dots for the rest, with
halo-backed direct labels. A rank grid fills a cell with the accent for a hit (number in
`--bg`), outlines it in the accent for a near miss, leaves it as a plain box with a muted dash
for a miss, and marks the cells to notice in chartreuse (number in `--highlight-ink`, which
holds its contrast in both themes). Number cells in post tables align right with tabular
figures; a table wider than the phone column sits in `.table-wrap` and scrolls sideways.

The Projects gallery leads with the product, not the code. Projects sit in groups, each with an
Afacad heading and a muted intro line. Each entry is a screenshot (fine border, caption saying
what is shown and what was blurred) beside the name, an accent one-line pitch, what it does
in two or three sentences, three highlights marked with short accent dashes, a muted status
line, and "The story" links to its posts. There is no stack list. A project without a safe
screenshot shows a dashed "Screenshot coming" placeholder of the same proportions with the
reason in muted text. At 900px and below the screenshot stacks above the text.

These additions reuse the existing palette, fonts, native disclosures, and focus
styles. The homepage retains the interference artwork as its main visual moment.

## Do's and Don'ts

### Do:

- **Do** use semantic palette variables and verify both themes when adding a surface.
- **Do** use the self-hosted Afacad and Public Sans roles for a consistent hierarchy.
- **Do** preserve open reading rows, readable line lengths, and the mobile single-column flow.
- **Do** retain native links, disclosures, visible focus, and reduced-motion alternatives.

### Don't:

- **Don't** turn the personal homepage into metric tiles or a dashboard.
- **Don't** make decorative artwork carry factual claims or reading instructions.
- **Don't** replace working disclosure and navigation semantics with decorative interactions.
- **Don't** force motion or a dark default over the visitor's accessible reading experience.

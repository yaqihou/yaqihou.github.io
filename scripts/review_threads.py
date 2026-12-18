"""Review threads on a post, following Redline's standard "review-threads/1"
(review-in-browser/docs/review-threads.md): comments anchored to a passage, answered in a thread.

A writer (an agent revising a post, through `writing.py review`) or Vimacs (in the dev view,
through the endpoint in preview.py, by the site's own panel or by Redline) opens a thread on a
passage; replies go in the thread, not into the post. Two places hold a thread:

    the post source    <!--THREAD t3-->the passage<!--/THREAD t3-->   (the anchor only)
    threads/<slug>.json beside the writing sources                    (quote, status, messages)

The dev build turns the markers into empty milestones (data-review-thread-start / -end) plus a
numbered badge marked data-review-ui; the production build drops the markers and keeps the text,
so nothing reaches a public page. Resolving removes the markers and keeps the conversation;
reopening finds the quote again.

The older inline notes, <!--REVIEW: note-->text<!--/REVIEW-->, and thread files written before
the standard are converted by `writing.py review migrate`.
"""
import fcntl, html, json, re
from contextlib import contextmanager
from datetime import datetime

FORMAT = "review-threads/1"
OWNER = "Vimacs"                 # the person: messages written through the endpoint are theirs
OPEN_MARK = re.compile(r"<!--THREAD (t\d+)-->")
CLOSE_MARK = re.compile(r"<!--/THREAD (t\d+)-->")
ANY_MARK = re.compile(r"<!--(/?)THREAD (t\d+)-->")
LEGACY = re.compile(r"<!--\s*REVIEW:\s*(.*?)-->(.*?)<!--\s*/REVIEW\s*-->", re.S)
# Pieces of HTML source that are not reading text: comments, whole SVG/script/style blocks, tags.
NOT_TEXT = re.compile(r"<!--.*?-->|<(svg|script|style)\b.*?</\1>|<[^>]+>", re.S)
ENTITY = re.compile(r"&(#\d+|#x[0-9a-fA-F]+|\w+);")
CONTEXT = 32                     # characters of prefix / suffix kept with a quote


def now():
    return datetime.now().astimezone().isoformat(timespec="seconds")


class ThreadError(Exception):
    """A refused operation. `status` is the HTTP code the endpoint answers with."""

    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


# --- Rendering ------------------------------------------------------------------------------

# The badge's speech-bubble icon (styled in devtools/threads.js); the state (waiting on whom,
# open) is set there from the thread data.
BADGE_ICON = ('<svg class="thread-badge-icon" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"'
              ' focusable="false"><path d="M3 3.5h10a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H7l-3 2.5v-2.5H3a1 1 0 0 1-1-1v-6'
              'a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>')


def render(body, dev):
    """Dev: markers become empty milestones and a numbered badge after the end (the badge is the
    site's own UI, so it carries data-review-ui). Production, or a page showing several posts:
    markers vanish, the text stays. Old inline REVIEW notes render as before in dev."""
    if not dev:
        body = ANY_MARK.sub("", body)
        return LEGACY.sub(lambda m: m.group(2), body)
    body = OPEN_MARK.sub(lambda m: f'<span data-review-thread-start="{m.group(1)}"></span>', body)
    body = CLOSE_MARK.sub(lambda m: f'<span data-review-thread-end="{m.group(1)}"></span>'
                                    f'<button type="button" class="thread-badge" data-review-ui data-thread="{m.group(1)}"'
                                    f' aria-label="Review thread {m.group(1)[1:]}">{BADGE_ICON}'
                                    f'<span class="thread-badge-n">{m.group(1)[1:]}</span></button>', body)
    style = "background:var(--highlight);color:var(--highlight-ink)"
    return LEGACY.sub(lambda m: f'<mark class="review-mark" style="{style}">{m.group(2)}</mark>'
                      f'<span class="review-note" style="{style};font-size:12px;margin-left:4px">'
                      f'[{html.escape(m.group(1).strip())}]</span>', body)


def strip_for_count(fragment):
    """Badge numbers are not reading text."""
    return re.sub(r'<button type="button" class="thread-badge".*?</button>', " ", fragment, flags=re.S)


# --- Finding a passage in the source --------------------------------------------------------

def _plain(source):
    """The reading text of an HTML source, with each character's span in the source.
    Whitespace runs collapse to one space, so a quote copied from the page matches."""
    chars = []                                   # (char, start, end)
    pos = 0
    for m in list(NOT_TEXT.finditer(source)) + [None]:
        stop = m.start() if m else len(source)
        i = pos
        while i < stop:
            e = ENTITY.match(source, i, stop)
            if e:
                for ch in html.unescape(e.group(0)):
                    chars.append((ch, i, e.end()))
                i = e.end()
            else:
                chars.append((source[i], i, i + 1))
                i += 1
        if m:
            pos = m.end()
    out = []
    for ch, s, e in chars:
        ch = " " if ch.isspace() or ch == "\u00a0" else ch
        if ch == " " and out and out[-1][0] == " ":
            out[-1] = (" ", out[-1][1], e)
            continue
        out.append((ch, s, e))
    return out


def norm(text):
    return re.sub(r"\s+", " ", (text or "").replace("\u00a0", " ")).strip()


def _common_suffix(a, b):
    n = 0
    while n < min(len(a), len(b)) and a[-1 - n] == b[-1 - n]:
        n += 1
    return n


def _common_prefix(a, b):
    n = 0
    while n < min(len(a), len(b)) and a[n] == b[n]:
        n += 1
    return n


def find(source, quote, prefix=None, suffix=None):
    """Where `quote` (reading text, as shown on the page) sits in the source: (start, end,
    prefix, suffix), the last two being the reading text around it. Several hits: the one whose
    surroundings best match prefix / suffix; a tie is refused."""
    want = norm(quote)
    if len(want) < 3:
        raise ThreadError("select at least a few words")
    plain = _plain(source)
    text = "".join(ch for ch, _start, _end in plain)
    hits = [m.start() for m in re.finditer(re.escape(want), text)]
    if not hits:
        raise ThreadError("can't find that passage in the source: select within one paragraph, "
                          "avoiding citation numbers and badges", 422)
    if len(hits) > 1:
        pre, suf = norm(prefix), norm(suffix)
        score = {h: (_common_suffix(text[:h].rstrip(), pre) if pre else 0)
                 + (_common_prefix(text[h + len(want):].lstrip(), suf) if suf else 0) for h in hits}
        best = max(score.values())
        hits = [h for h in hits if score[h] == best]
        if len(hits) > 1:
            raise ThreadError(f"that passage occurs {len(hits)} times: select a longer passage", 422)
    h = hits[0]
    start, end = plain[h][1], plain[h + len(want) - 1][2]
    return start, end, text[max(0, h - CONTEXT):h].lstrip(), text[h + len(want):h + len(want) + CONTEXT].rstrip()


# --- Data -----------------------------------------------------------------------------------

def upgrade(data, slug):
    """A thread file written before the standard: add format, doc, message kinds, structured
    resolved, and turn the "(reopened)" note into an action. Returns True if anything changed."""
    changed = data.get("format") != FORMAT or data.get("doc") != slug
    data["format"], data["doc"] = FORMAT, slug
    for t in data.get("threads", []):
        for m in t["messages"]:
            if "kind" not in m:
                m["kind"] = "human" if m["author"] == OWNER else "agent"
                changed = True
            if m.get("text") == "(reopened)" and "action" not in m:
                m["text"], m["action"] = "", "reopen"
                changed = True
        if isinstance(t.get("resolved"), str):
            who, _, at = t["resolved"].partition(", ")
            t["resolved"] = dict(author=who, kind="human" if who == OWNER else "agent", at=at)
            if not any(m.get("action") == "resolve" for m in t["messages"]):
                t["messages"].append(dict(author=who, kind=t["resolved"]["kind"], at=at, text="", action="resolve"))
            changed = True
    return changed


def waiting(t):
    """Whose turn it is on an open thread: the agent after a human's message, else the human."""
    return "agent" if t["messages"][-1]["kind"] == "human" else "human"


class Store:
    def __init__(self, sources, slug, files):
        """files: the post's source files that carry markers (the authoring body first)."""
        self.slug, self.files = slug, [f for f in files if f.is_file()]
        self.path = sources / "threads" / f"{slug}.json"
        self.data = json.loads(self.path.read_text()) if self.path.is_file() else {"threads": []}
        self.stale = upgrade(self.data, slug)
        self.data = {"format": FORMAT, "doc": slug, **{k: v for k, v in self.data.items() if k not in ("format", "doc")}}

    @staticmethod
    @contextmanager
    def lock(sources):
        """One writer at a time, across the CLI and the endpoint (which runs the CLI)."""
        folder = sources / "threads"
        folder.mkdir(exist_ok=True)
        with open(folder / ".lock", "w") as handle:
            fcntl.flock(handle, fcntl.LOCK_EX)
            yield

    def save(self):
        self.path.parent.mkdir(exist_ok=True)
        self.path.write_text(json.dumps(self.data, indent=1, ensure_ascii=False) + "\n")

    def get(self, tid):
        for t in self.data["threads"]:
            if t["id"] == tid:
                return t
        raise ThreadError(f"no thread {tid} on {self.slug}", 404)

    def sources(self):
        return {f: f.read_text() for f in self.files}

    def anchored(self):
        found = set()
        for text in self.sources().values():
            found |= set(OPEN_MARK.findall(text))
        return found

    def view(self, t, anchored=None):
        """A thread as the endpoint and `--json` show it: plus anchored and, if open, waiting."""
        out = dict(t, anchored=t["id"] in (self.anchored() if anchored is None else anchored))
        if t["status"] == "open":
            out["waiting"] = waiting(t)
        return out

    def views(self):
        anchored = self.anchored()
        return [self.view(t, anchored) for t in self.data["threads"]]

    def summary(self):
        """For the post list: open threads, and how many wait on the person."""
        open_ = [t for t in self.data["threads"] if t["status"] == "open"]
        return dict(open=len(open_), waiting_human=sum(waiting(t) == "human" for t in open_))

    def next_id(self):
        used = [int(t["id"][1:]) for t in self.data["threads"]]
        for text in self.sources().values():
            used += [int(n) for n in re.findall(r"<!--/?THREAD t(\d+)-->", text)]
        return f"t{max(used, default=0) + 1}"

    def anchor(self, tid, quote, prefix=None, suffix=None):
        """Wrap the quote in every source file of the post; all or nothing. Returns the
        reading-text prefix and suffix found around it (in the first file)."""
        if not self.files:
            raise ThreadError(f"{self.slug}: no source file", 404)
        new, around = {}, None
        for f, source in self.sources().items():
            start, end, pre, suf = find(source, quote, prefix, suffix)
            if "<!--" in source[start:end] or _inside_pair(source, start):
                raise ThreadError("that passage overlaps another thread: select around it", 422)
            around = around or (pre, suf)
            new[f] = source[:start] + f"<!--THREAD {tid}-->" + source[start:end] + f"<!--/THREAD {tid}-->" + source[end:]
        for f, text in new.items():
            f.write_text(text)
        return around

    def unanchor(self, tid):
        for f, source in self.sources().items():
            text = re.sub(rf"<!--/?THREAD {tid}-->", "", source)
            if text != source:
                f.write_text(text)

    def message(self, author, kind, text, action=None):
        m = dict(author=author, kind=kind, at=now(), text=(text or "").strip())
        if action:
            m["action"] = action
        return m

    # Operations: each returns the thread after the change.
    def add(self, quote, text, author, kind, prefix=None, suffix=None, tags=None):
        if not norm(text):
            raise ThreadError("write a message first")
        tid = self.next_id()
        pre, suf = self.anchor(tid, quote, prefix, suffix)
        t = dict(id=tid, quote=norm(quote), prefix=norm(prefix) or pre, suffix=norm(suffix) or suf,
                 status="open", created=now(), messages=[self.message(author, kind, text)])
        if tags:
            t["tags"] = tags
        self.data["threads"].append(t)
        self.save()
        return t

    def reply(self, tid, text, author, kind):
        t = self.get(tid)
        if t["status"] != "open":
            raise ThreadError(f"{tid} is resolved: reopen it to reply", 409)
        if not norm(text):
            raise ThreadError("write a reply first")
        t["messages"].append(self.message(author, kind, text))
        self.save()
        return t

    def resolve(self, tid, author, kind, text=None):
        t = self.get(tid)
        if t["status"] != "open":
            raise ThreadError(f"{tid} is already resolved", 409)
        m = self.message(author, kind, text, "resolve")
        t["messages"].append(m)
        t["status"], t["resolved"] = "resolved", dict(author=author, kind=kind, at=m["at"])
        self.unanchor(tid)
        self.save()
        return t

    def reopen(self, tid, author, kind, text=None):
        """Re-anchor by the stored quote; if it is gone, the thread reopens orphaned."""
        t = self.get(tid)
        if t["status"] == "open":
            raise ThreadError(f"{tid} is already open", 409)
        if t.get("quote") and tid not in self.anchored():
            try:
                self.anchor(tid, t["quote"], t.get("prefix"), t.get("suffix"))
            except ThreadError:
                pass
        t["status"] = "open"
        t.pop("resolved", None)
        t["messages"].append(self.message(author, kind, text, "reopen"))
        self.save()
        return t

    def migrate(self, author="writer"):
        """Inline REVIEW notes become threads; an old-format file is rewritten. Returns new ids."""
        made, texts = [], self.sources()
        notes = LEGACY.findall(texts[self.files[0]]) if self.files else []
        base = int(self.next_id()[1:])
        for k, (note, passage) in enumerate(notes):
            tid = f"t{base + k}"
            self.data["threads"].append(dict(id=tid, quote=norm(re.sub(r"<[^>]+>", "", html.unescape(passage))),
                                             status="open", created=now(),
                                             messages=[self.message(author, "agent", note)]))
            made.append(tid)
        for f, text in texts.items():
            order = iter(range(base, base + len(notes)))

            def wrap(m):
                tid = f"t{next(order)}"
                return f"<!--THREAD {tid}-->{m.group(2)}<!--/THREAD {tid}-->"
            if notes:
                f.write_text(LEGACY.sub(wrap, text))
        # Threads from before the standard have no prefix / suffix: take them from the source.
        texts = self.sources()
        for t in self.data["threads"]:
            if t.get("quote") and "prefix" not in t and self.files:
                try:
                    _s, _e, t["prefix"], t["suffix"] = find(texts[self.files[0]], t["quote"])
                    self.stale = True
                except ThreadError:
                    pass
        if made or (self.stale and self.path.is_file()):
            self.save()
        return made

    def check(self):
        """Problems between markers and data (the standard's `check`)."""
        problems, known = [], {}
        for t in self.data["threads"]:
            if t["id"] in known:
                problems.append(f"thread id {t['id']} used twice")
            known[t["id"]] = t
        anchored = set()
        for f, text in self.sources().items():
            stack, seen = [], set()
            for m in ANY_MARK.finditer(text):
                closing, tid = m.group(1) == "/", m.group(2)
                if not closing:
                    if stack:
                        problems.append(f"{f.name}: {tid} starts inside {stack[-1]} (overlap)")
                    if tid in seen:
                        problems.append(f"{f.name}: {tid} anchored twice")
                    seen.add(tid)
                    stack.append(tid)
                elif not stack or stack[-1] != tid:
                    problems.append(f"{f.name}: end of {tid} without its start, or crossing another thread")
                else:
                    stack.pop()
            problems += [f"{f.name}: {tid} is never closed" for tid in stack]
            anchored |= seen
        problems += [f"marker {tid} has no thread" for tid in sorted(anchored - set(known))]
        for tid, t in known.items():
            if t["status"] == "open" and tid not in anchored:
                problems.append(f"open thread {tid} is orphaned (its passage was edited away?)")
            if t["status"] == "resolved" and tid in anchored:
                problems.append(f"resolved thread {tid} still has markers")
        return problems


def _inside_pair(source, pos):
    """Whether `pos` falls between an open marker and its close (a new thread would nest)."""
    depth = 0
    for m in ANY_MARK.finditer(source, 0, pos):
        depth += -1 if m.group(1) else 1
    return depth > 0

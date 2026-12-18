"""Review threads on a post: comments anchored to a passage, answered in a thread.

A writer (an agent revising a post) or Vimacs (from the dev view) opens a thread on a
passage; replies go in the thread, not into the post. Two places hold a thread:

    the post source    <!--THREAD t3-->the passage<!--/THREAD t3-->   (the anchor only)
    threads/<slug>.json under the writing sources                     (quote, status, messages)

The dev build highlights an anchored passage and adds a numbered badge that opens the
thread; the production build drops the anchors and keeps the text, so nothing reaches a
public page. Resolving a thread removes its anchor and keeps the conversation in the JSON.

The older inline notes, <!--REVIEW: note-->text<!--/REVIEW-->, can be turned into threads
with `writing.py review migrate`.
"""
import html, json, re
from datetime import datetime

ANCHOR = re.compile(r"<!--THREAD (t\d+)-->(.*?)<!--/THREAD \1-->", re.S)
OPEN_MARK = re.compile(r"<!--THREAD (t\d+)-->")
CLOSE_MARK = re.compile(r"<!--/THREAD (t\d+)-->")
LEGACY = re.compile(r"<!--\s*REVIEW:\s*(.*?)-->(.*?)<!--\s*/REVIEW\s*-->", re.S)
# Pieces of HTML source that are not reading text: comments, whole SVG/script/style blocks, tags.
NOT_TEXT = re.compile(r"<!--.*?-->|<(svg|script|style)\b.*?</\1>|<[^>]+>", re.S)
ENTITY = re.compile(r"&(#\d+|#x[0-9a-fA-F]+|\w+);")


def now():
    return datetime.now().isoformat(timespec="minutes")


class ThreadError(Exception):
    pass


# --- Rendering ------------------------------------------------------------------------------

def render(body, dev):
    """Dev: anchors become an invisible start mark and a numbered badge at the end (the dev
    bar highlights the range between them). Production: anchors vanish, the text stays.
    Old inline REVIEW notes render as before in dev and vanish in production."""
    if not dev:
        body = OPEN_MARK.sub("", CLOSE_MARK.sub("", body))
        return LEGACY.sub(lambda m: m.group(2), body)
    body = OPEN_MARK.sub(lambda m: f'<span class="thread-start" data-thread="{m.group(1)}"></span>', body)
    body = CLOSE_MARK.sub(lambda m: f'<button type="button" class="thread-badge" data-thread="{m.group(1)}"'
                                    f' aria-label="Review thread {m.group(1)[1:]}">{m.group(1)[1:]}</button>', body)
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


def _norm(text):
    return re.sub(r"\s+", " ", text.replace("\u00a0", " ")).strip()


def find(source, quote):
    """The source span of `quote` (reading text as shown on the page). Must occur once."""
    want = _norm(quote)
    if len(want) < 3:
        raise ThreadError("select at least a few words")
    plain = _plain(source)
    text = "".join(ch for ch, _s, _e in plain)
    hits = [m.start() for m in re.finditer(re.escape(want), text)]
    if not hits:
        raise ThreadError("can't find that passage in the source; select within one paragraph, "
                          "avoiding citation numbers and badges")
    if len(hits) > 1:
        raise ThreadError(f"that passage occurs {len(hits)} times; select a longer stretch")
    start, end = plain[hits[0]][1], plain[hits[0] + len(want) - 1][2]
    return start, end


# --- Store ----------------------------------------------------------------------------------

class Store:
    def __init__(self, sources, slug, files):
        """files: the post's source files that carry anchors (the authoring body first)."""
        self.slug, self.files = slug, [f for f in files if f.is_file()]
        self.path = sources / "threads" / f"{slug}.json"
        self.data = json.loads(self.path.read_text()) if self.path.is_file() else {"threads": []}

    def save(self):
        self.path.parent.mkdir(exist_ok=True)
        self.path.write_text(json.dumps(self.data, indent=1, ensure_ascii=False) + "\n")

    def get(self, tid):
        for t in self.data["threads"]:
            if t["id"] == tid:
                return t
        raise ThreadError(f"{self.slug} has no thread {tid}")

    def next_id(self):
        used = [int(t["id"][1:]) for t in self.data["threads"]]
        for f in self.files:
            used += [int(n[1:]) for n in OPEN_MARK.findall(f.read_text())]
        return f"t{max(used, default=0) + 1}"

    def anchor(self, tid, quote):
        """Wrap the quote in every source file of the post; all or nothing."""
        if not self.files:
            raise ThreadError(f"{self.slug}: no source file")
        new = {}
        for f in self.files:
            source = f.read_text()
            start, end = find(source, quote)
            if "<!--" in source[start:end]:
                raise ThreadError("that passage overlaps another thread; select around it")
            new[f] = source[:start] + f"<!--THREAD {tid}-->" + source[start:end] + f"<!--/THREAD {tid}-->" + source[end:]
        for f, text in new.items():
            f.write_text(text)

    def unanchor(self, tid):
        for f in self.files:
            source = f.read_text()
            text = re.sub(rf"<!--/?THREAD {tid}-->", "", source)
            if text != source:
                f.write_text(text)

    def anchored(self):
        found = set()
        for f in self.files:
            found |= set(OPEN_MARK.findall(f.read_text()))
        return found

    # Commands
    def add(self, quote, text, author):
        tid = self.next_id()
        self.anchor(tid, quote)
        self.data["threads"].append(dict(id=tid, quote=_norm(quote), status="open", created=now(),
                                         messages=[dict(author=author, at=now(), text=text.strip())]))
        self.save()
        return tid

    def reply(self, tid, text, author):
        t = self.get(tid)
        t["messages"].append(dict(author=author, at=now(), text=text.strip()))
        self.save()

    def resolve(self, tid, author, text=None):
        t = self.get(tid)
        if text:
            t["messages"].append(dict(author=author, at=now(), text=text.strip()))
        t["status"], t["resolved"] = "resolved", f"{author}, {now()}"
        self.unanchor(tid)
        self.save()

    def reopen(self, tid, author):
        t = self.get(tid)
        if tid not in self.anchored():
            self.anchor(tid, t["quote"])
        t["status"] = "open"
        t.pop("resolved", None)
        t["messages"].append(dict(author=author, at=now(), text="(reopened)"))
        self.save()

    def migrate(self, author="writer"):
        """Turn inline REVIEW notes into threads. Returns the new thread ids."""
        made, texts = [], {f: f.read_text() for f in self.files}
        # One note per passage, in the authoring file's order; the same note in a generated
        # copy gets the same id.
        first = self.files[0] if self.files else None
        if first is None:
            return made
        notes = LEGACY.findall(texts[first])
        base = int(self.next_id()[1:])
        for k, (note, passage) in enumerate(notes):
            tid = f"t{base + k}"
            self.data["threads"].append(dict(id=tid, quote=_norm(re.sub(r"<[^>]+>", "", html.unescape(passage))),
                                             status="open", created=now(),
                                             messages=[dict(author=author, at=now(), text=note.strip())]))
            made.append(tid)
        for f, text in texts.items():
            order = iter(range(base, base + len(notes)))

            def anchor(m):
                tid = f"t{next(order)}"
                return f"<!--THREAD {tid}-->{m.group(2)}<!--/THREAD {tid}-->"
            f.write_text(LEGACY.sub(anchor, text))
        if made:
            self.save()
        return made

    def summary(self):
        """For the post list: open threads, and how many wait for Vimacs (last word not theirs)."""
        open_ = [t for t in self.data["threads"] if t["status"] == "open"]
        return dict(open=len(open_), for_vimacs=sum(t["messages"][-1]["author"] != "Vimacs" for t in open_))

    def check(self):
        """Problems: anchors without a thread, open threads without an anchor."""
        anchored, known = self.anchored(), {t["id"]: t for t in self.data["threads"]}
        problems = [f"anchor {tid} has no thread" for tid in sorted(anchored - set(known))]
        problems += [f"open thread {tid} lost its anchor (the passage was edited away?)"
                     for tid, t in known.items() if t["status"] == "open" and tid not in anchored]
        return problems

// In-page redaction for public screenshots.
//
// Called by capture.py as `page.evaluate(source, rules)`, where `rules` is a list of
// {pattern, fake, name} built from the private term list (read at runtime, never stored
// here) followed by the built-in patterns below. Every text node (shadow roots and
// same-origin iframes included), the attributes title/alt/value/placeholder/aria-label,
// input values and document.title are rewritten. Returns [{pattern, count}] for the
// rules that replaced something. This file must never hold a private term itself.
(rules) => {
  const BUILT_IN = [
    { name: "IPv4 address", pattern: String.raw`(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\d.])`, fake: "demo-host" },
    { name: "IPv6 address", pattern: String.raw`(?<![\w:])(?:[0-9a-f]{1,4}:){4,7}[0-9a-f]{1,4}(?![\w:])`, fake: "demo-host" },
    { name: "tailnet name", pattern: String.raw`[\w-]+\.ts\.net\b`, fake: "demo-host" },
    { name: "loopback with port", pattern: String.raw`\b(?:localhost|127\.0\.0\.1):\d+`, fake: "demo-host" },
    { name: "home path", pattern: String.raw`/home/[\w.-]+`, fake: "/srv/demo" },
    { name: "mac home path", pattern: String.raw`/Users/[\w.-]+`, fake: "/srv/demo" },
    { name: "email address", pattern: String.raw`\b[\w.+-]+@[\w-]+\.[\w.-]+\b`, fake: "demo@example" },
    { name: "synced-folder path", pattern: String.raw`~/Dropbo[x]/[^\s"']*`, fake: "~/projects/demo" },
    { name: "synced-folder name", pattern: String.raw`Dropbox/\d\d-[^\s"']*`, fake: "projects/demo" },
    { name: "currency amount", pattern: String.raw`[$€£¥]\s?-?[\d][\d,.]*[kKmMbB]?`, fake: "—" },
    { name: "currency code amount", pattern: String.raw`\b(?:USD|EUR|GBP|CNY|RMB)\s?-?\d[\d,.]*|\b\d[\d,.]*\s?(?:USD|EUR|GBP|CNY|RMB|dollars?)\b`, fake: "—" },
  ];
  const all = (rules || []).concat(BUILT_IN).map((rule) => ({
    name: rule.name || rule.pattern,
    regex: new RegExp(rule.pattern, "gi"),
    fake: rule.fake == null ? "redacted" : rule.fake,
    count: 0,
  }));

  // Keep the replacement close to the original length so layouts do not jump.
  const fit = (fake, original) => {
    if (fake.length > original.length + 4 && original.length >= 3) return fake.slice(0, Math.max(original.length, 3));
    return fake;
  };
  const clean = (text) => {
    if (!text) return text;
    let out = text;
    for (const rule of all) {
      rule.regex.lastIndex = 0;
      out = out.replace(rule.regex, (match) => {
        rule.count += 1;
        return fit(rule.fake, match);
      });
    }
    return out;
  };

  const ATTRS = ["title", "alt", "value", "placeholder", "aria-label"];
  const visit = (root) => {
    const doc = root.ownerDocument || root;
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const next = clean(node.nodeValue);
      if (next !== node.nodeValue) node.nodeValue = next;
    }
    const elements = root.querySelectorAll ? root.querySelectorAll("*") : [];
    for (const el of elements) {
      for (const attr of ATTRS) {
        const value = el.getAttribute(attr);
        if (value) {
          const next = clean(value);
          if (next !== value) el.setAttribute(attr, next);
        }
      }
      if ("value" in el && typeof el.value === "string" && el.value && el.tagName !== "OPTION") {
        const next = clean(el.value);
        if (next !== el.value) el.value = next;
      }
      if (el.shadowRoot) visit(el.shadowRoot);
      if (el.tagName === "IFRAME") {
        try {
          const inner = el.contentDocument;
          if (inner && inner.documentElement) {
            inner.title = clean(inner.title);
            visit(inner.documentElement);
          }
        } catch (error) {
          // cross-origin frame: left alone; the final scan in capture.py still runs
        }
      }
    }
  };

  document.title = clean(document.title);
  visit(document.documentElement);
  return all.filter((rule) => rule.count).map((rule) => ({ pattern: rule.name, count: rule.count }));
}

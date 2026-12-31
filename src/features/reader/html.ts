/**
 * Builds the document that shows one HTML message. The message is hostile input:
 * it travels as escaped data and only reaches the page after DOMPurify.
 * Pure, so it can be tested without a phone.
 */
export type ReaderMode = "light" | "dark";

type Options = {
  html: string;
  mode: ReaderMode;
  /** Fresh for every document; the only scripts the policy lets run carry it. */
  nonce: string;
  /** Source of DOMPurify (see purify.generated.ts). */
  purify: string;
};

/** JSON that is safe to place inside a script element or injected code. */
export function escapeForScript(value: unknown): string {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
}

export const contentPolicy = (nonce: string) =>
  `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'`;

const TAGS = (
  "html head body style a abbr acronym address article aside b bdi bdo big blockquote br caption center cite code col " +
  "colgroup dd del dfn dir div dl dt em figcaption figure font footer h1 h2 h3 h4 h5 h6 header hr i img ins kbd li main " +
  "mark nav ol p pre q s samp section small span strike strong sub summary details sup table tbody td tfoot th thead tr " +
  "tt u ul var wbr"
).split(" ");

const ATTRIBUTES = (
  "href src alt title width height align valign bgcolor color face size style class border cellpadding cellspacing " +
  "colspan rowspan dir lang nowrap type start span"
).split(" ");

// Same colours as src/theme, which cannot be imported from a pure file.
const INK = {
  light: { text: "#0D0D0D", link: "#0D0D0D", line: "#E5E3DC" },
  dark: { text: "#F3F2ED", link: "#FED403", line: "#282C34" },
};

function styles(mode: ReaderMode) {
  const ink = INK[mode];
  return `html,body{margin:0!important;padding:0!important;height:auto!important;min-height:0!important;overflow:hidden!important;background:transparent}
body{font-family:-apple-system,system-ui,Roboto,sans-serif;font-size:16px;line-height:1.5;color:${ink.text};word-wrap:break-word;-webkit-text-size-adjust:100%}
#mp-fit{position:relative;width:100%;overflow:hidden}
#mp-m{position:relative;box-sizing:border-box;width:100%;display:flow-root;overflow:hidden;transform:translateZ(0);transform-origin:0 0}
a{color:${ink.link};-webkit-touch-callout:none}
img{max-width:100%;height:auto}
img:not([src]):not([alt]),img:not([src])[alt=""]{display:none}
pre{white-space:pre-wrap}
blockquote{margin:8px 0;padding-left:12px;border-left:3px solid ${ink.line}}
html.paper #mp-fit{background:#fff;border-radius:14px}
html.paper body{color:#0D0D0D}
html.paper a{color:#0B57D0}
html.paper #mp-m{padding:14px}`;
}

// Runs inside the page. Keep it free of anything the policy would refuse.
const PAGE = String.raw`(function () {
  "use strict";
  var native = window.ReactNativeWebView;
  function post(message) {
    var text = JSON.stringify(message);
    if (native) native.postMessage(text);
    else if (window.parent !== window) window.parent.postMessage(text, "*");
  }
  var IMAGE = /^data:image\/(png|gif|jpeg|webp|avif);base64,[a-z0-9+\/=\s]*$/i;
  var LINK = /^(https?:\/\/|mailto:|tel:)/i;
  var REMOTE_CSS = /url\s*\(\s*['"]?\s*(https?:)?\/\/|@import/i;
  var VIEWPORT_UNITS = /-?\d*\.?\d+(?:d|s|l)?v(?:h|min|max)\b/gi;
  var fit = document.getElementById("mp-fit");
  var box = document.getElementById("mp-m");
  var blocked = [];
  var cids = [];
  var styled = false;
  function block(node) { if (blocked.indexOf(node) < 0) blocked.push(node); }

  try {
    var purify = window.DOMPurify;
    if (!purify || purify.isSupported !== true) throw new Error("unsupported");
    purify.addHook("uponSanitizeAttribute", function (node, data) {
      if ((data.attrName === "background" || data.attrName === "srcset") && data.attrValue.indexOf("//") >= 0) block(node);
    });
    var root = purify.sanitize(MAIL, {
      ALLOWED_TAGS: TAGS,
      ALLOWED_ATTR: ATTRIBUTES,
      ALLOW_DATA_ATTR: false,
      WHOLE_DOCUMENT: true,
      RETURN_DOM: true
    });
    var body = root.querySelector("body");
    if (!body) throw new Error("empty");

    var all = root.querySelectorAll("*");
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      var tag = el.localName;
      var href = el.getAttribute("href");
      if (href !== null) {
        if (tag === "a" && LINK.test(href.trim())) el.setAttribute("href", href.trim());
        else el.removeAttribute("href");
      }
      var src = el.getAttribute("src");
      if (src !== null) {
        src = src.trim();
        if (tag !== "img") el.removeAttribute("src");
        else if (!IMAGE.test(src)) {
          el.removeAttribute("src");
          if (/^cid:/i.test(src)) {
            var id = src.slice(4);
            try { id = decodeURIComponent(id); } catch (_) {}
            el.setAttribute("data-cid", id);
            if (cids.indexOf(id) < 0 && cids.length < 100) cids.push(id);
          } else if (src) block(el);
        }
      }
      var css = el.getAttribute("style");
      if (css !== null) {
        if (REMOTE_CSS.test(css)) block(el);
        if (/color|background/i.test(css)) styled = true;
        el.setAttribute("style", css.replace(VIEWPORT_UNITS, "auto"));
      }
      if (tag === "style") {
        if (REMOTE_CSS.test(el.textContent || "")) block(el);
        el.textContent = (el.textContent || "").replace(VIEWPORT_UNITS, "auto");
      }
    }
    if (root.querySelector("style,table,img,[bgcolor],[color]") || body.getAttribute("bgcolor")) styled = true;
    if (styled) document.documentElement.className = "paper";

    var headStyles = root.querySelectorAll("head style");
    for (var s = 0; s < headStyles.length; s++) box.appendChild(headStyles[s]);
    var wrap = document.createElement("div");
    wrap.className = body.getAttribute("class") || "";
    if (body.getAttribute("style")) wrap.setAttribute("style", body.getAttribute("style"));
    if (body.getAttribute("bgcolor")) wrap.style.backgroundColor = body.getAttribute("bgcolor");
    if (body.getAttribute("dir")) wrap.setAttribute("dir", body.getAttribute("dir"));
    while (body.firstChild) wrap.appendChild(body.firstChild);
    box.appendChild(wrap);
  } catch (_) {
    box.textContent = "";
    post({ failed: true });
    return;
  }

  document.addEventListener("click", function (event) {
    var link = event.target && event.target.closest ? event.target.closest("a") : null;
    if (!link) return;
    event.preventDefault();
    var to = link.getAttribute("href");
    if (!to) return;
    var image = link.querySelector("img");
    var label = (link.textContent || "").trim() || (image && image.getAttribute("alt")) || "";
    post({ link: to.slice(0, 8192), text: label.slice(0, 300) });
  }, true);
  ["auxclick", "submit", "dragstart"].forEach(function (name) {
    document.addEventListener(name, function (event) { event.preventDefault(); }, true);
  });

  var last = -1;
  var queued = false;
  function measure() {
    queued = false;
    box.style.width = "";
    box.style.transform = "";
    var room = fit.clientWidth;
    if (!room) return;
    var wide = box.scrollWidth;
    var scale = 1;
    if (wide > room + 1) {
      scale = room / wide;
      box.style.width = wide + "px";
      box.style.transform = "scale(" + scale + ")";
    }
    var height = Math.min(100000, Math.ceil(box.offsetHeight * scale));
    fit.style.height = height + "px";
    if (height !== last) {
      last = height;
      post({ height: height });
    }
  }
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(measure);
  }

  window.mpImages = function (images) {
    if (!images || typeof images !== "object") return;
    var waiting = box.querySelectorAll("img[data-cid]");
    for (var i = 0; i < waiting.length; i++) {
      var id = waiting[i].getAttribute("data-cid");
      if (!Object.prototype.hasOwnProperty.call(images, id)) continue;
      var uri = images[id];
      if (typeof uri === "string" && IMAGE.test(uri)) waiting[i].setAttribute("src", uri);
    }
  };
  window.addEventListener("message", function (event) {
    if (native || event.source !== window.parent) return;
    try { window.mpImages(JSON.parse(event.data).images); } catch (_) {}
  });

  box.addEventListener("load", schedule, true);
  window.addEventListener("resize", schedule);
  if (window.ResizeObserver) new ResizeObserver(schedule).observe(box);
  post({ blocked: blocked.length, styled: styled });
  if (cids.length) post({ cids: cids });
  measure();
})();`;

export function readerDocument({ html, mode, nonce, purify }: Options): string {
  if (!/^[A-Za-z0-9+/_-]{8,}={0,2}$/.test(nonce)) throw new Error("Invalid nonce.");
  // Concatenated, never String.replace, so "$" sequences stay as they are.
  return (
    '<!doctype html><html><head><meta charset="utf-8">' +
    `<meta http-equiv="Content-Security-Policy" content="${contentPolicy(nonce)}">` +
    '<meta name="referrer" content="no-referrer">' +
    '<meta http-equiv="x-dns-prefetch-control" content="off">' +
    '<meta name="format-detection" content="telephone=no,email=no,address=no">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=4">' +
    `<style>${styles(mode)}</style></head><body><div id="mp-fit"><div id="mp-m"></div></div>` +
    `<script nonce="${nonce}">` +
    purify.replace(/<\/script/gi, "<\\/script") +
    `</script><script nonce="${nonce}">` +
    `var MAIL=${escapeForScript(String(html))},TAGS=${escapeForScript(TAGS)},ATTRIBUTES=${escapeForScript(ATTRIBUTES)};\n` +
    PAGE +
    "</script></body></html>"
  );
}

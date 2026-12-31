import assert from "node:assert/strict";
import { test } from "node:test";
import { contentPolicy, escapeForScript, readerDocument } from "../src/features/reader/html.ts";
import { checkLink, claimedDomain, textDomains, type LinkTarget } from "../src/features/reader/links.ts";
import { inlineImages, isInline, parsePageMessage } from "../src/features/reader/messages.ts";
import { PURIFY } from "../src/features/reader/purify.generated.ts";

const nonce = "n0nceAbCdEf123456";
const doc = (html: string, purify = "/* purify */") => readerDocument({ html, mode: "light", nonce, purify });
const count = (text: string, part: string) => text.split(part).length - 1;

const ATTACK = `</script><script>alert(1)</script><!--<img src=x onerror=alert(2)>\u2028\u2029&$&$'`;

test("the message cannot break out of its script", () => {
  const out = doc(ATTACK);
  assert.equal(count(out, "</script>"), 2);
  assert.equal(count(out, "<script"), 2);
  assert.ok(!out.includes("alert(1)</"));
  assert.ok(!out.includes("<img src=x"));
  assert.ok(!out.includes("\u2028") && !out.includes("\u2029"));
  assert.ok(out.includes("\\u003c/script\\u003e"));
});
test("the message is present only as escaped data that reads back exactly", () => {
  const html = `<p class="secret-marker">${ATTACK}</p>`;
  const out = doc(html);
  assert.ok(!out.includes("<p class="));
  assert.equal(count(out, "secret-marker"), 1);
  const literal = /var MAIL=("(?:[^"\\]|\\.)*"),TAGS=/.exec(out)![1]!;
  assert.equal(JSON.parse(literal), html);
  assert.equal(escapeForScript(html), literal);
});
test("the policy comes before any content", () => {
  const out = doc("<p>hi</p>");
  const meta = `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${contentPolicy(nonce)}">`;
  assert.ok(out.startsWith(`<!doctype html><html><head>${meta}`));
  assert.match(contentPolicy(nonce), /^default-src 'none'; /);
  assert.match(contentPolicy(nonce), /img-src data:;/);
  assert.ok(!contentPolicy(nonce).includes("http"));
});
test("the nonce is only in the policy and on our two scripts", () => {
  const out = doc("<p>hi</p>");
  assert.equal(count(out, nonce), 3);
  assert.equal(count(out, `<script nonce="${nonce}">`), 2);
  for (const bad of ["", "short", `a"b<c>defgh`, "abc def ghij"])
    assert.throws(() => readerDocument({ html: "", mode: "dark", nonce: bad, purify: "" }), bad);
});
test("the bundled sanitiser is complete, licensed and both scripts parse", () => {
  assert.match(PURIFY, /^\/\*! @license DOMPurify/);
  const out = doc("<p>hi</p>", PURIFY);
  const scripts = [...out.matchAll(/<script nonce="[^"]+">([\s\S]*?)<\/script>/g)].map((m) => m[1]!);
  assert.equal(scripts.length, 2);
  for (const source of scripts) assert.doesNotThrow(() => new Function(source));
});

const web = (href: string) => checkLink(href) as Extract<LinkTarget, { kind: "web" }>;

test("only web, mail and phone links are opened", () => {
  assert.equal(web("HtTpS://Example.COM/a b").host, "example.com");
  assert.equal(web("  http://example.com:8080/x  ").host, "example.com:8080");
  for (const bad of [
    "javascript:alert(1)", "JaVaScRiPt:alert(1)", "java\tscript:alert(1)", "data:text/html,x", "file:///etc/passwd",
    "intent://x", "//example.com", "/relative", "#top", "https:example.com", "http://", "https://a\nb.example", "about:blank", "",
  ])
    assert.equal(checkLink(bad), null, bad);
});
test("the real host is shown when a name hides it", () => {
  const trick = web("https://paypal.com:secret@evil.example/login");
  assert.equal(trick.host, "evil.example");
  assert.equal(trick.userinfo, true);
  assert.equal(trick.url, "https://evil.example/login");
  assert.equal(web("https://evil.example\\@paypal.com").host, "evil.example");
  assert.equal(web("https://pаypal.com").foreign, true);
  assert.equal(web("https://xn--pypal-4ve.com").foreign, true);
  assert.equal(web("https://paypal.com").foreign, false);
});
test("mail links keep the address only", () => {
  assert.deepEqual(checkLink("MAILTO:Ann@x.example?subject=hi&bcc=bad@y.example"), { kind: "mail", address: "Ann@x.example" });
  assert.deepEqual(checkLink("mailto:a%40x.example,b@y.example"), { kind: "mail", address: "a@x.example" });
  assert.equal(checkLink("mailto:?to=a@x.example"), null);
  assert.deepEqual(checkLink("tel:+1%20555-0100"), { kind: "tel", number: "+1 555-0100" });
  assert.equal(checkLink("tel:*123#"), null);
});
test("link text that names another site is caught", () => {
  const claim = (text: string, href: string) => claimedDomain(text, checkLink(href)!);
  assert.equal(claim("paypal.com", "https://paypal.com.evil.example"), "paypal.com");
  assert.equal(claim("Visit https://www.Bank.example/login now", "https://evil.example"), "bank.example");
  assert.equal(claim("https://bank.example@evil.example", "https://other.example"), "evil.example");
  assert.equal(claim("support@bank.example", "mailto:x@evil.example"), "bank.example");
  assert.equal(claim("shop.example.com", "https://example.com"), "shop.example.com");
  assert.equal(claim("example.com", "https://www.example.com/path"), null);
  assert.equal(claim("example.com", "https://mail.example.com"), null);
  assert.equal(claim("Track parcel", "https://example.com/track"), null);
  assert.equal(claim("Invoice.pdf", "https://files.example/1"), null);
  assert.deepEqual(textDomains("Version 1.2, e.g. today."), []);
});

test("messages from the page are checked before use", () => {
  assert.deepEqual(parsePageMessage('{"height":120.4}'), { kind: "height", height: 121 });
  assert.deepEqual(parsePageMessage('{"blocked":2,"styled":true}'), { kind: "content", blocked: 2, styled: true });
  assert.deepEqual(parsePageMessage('{"failed":true}'), { kind: "failed" });
  assert.deepEqual(parsePageMessage('{"cids":["a",5,""]}'), { kind: "cids", cids: ["a"] });
  assert.deepEqual(parsePageMessage('{"link":"https://a.example","text":"a"}'), { kind: "link", href: "https://a.example", text: "a" });
  for (const bad of [null, 5, "", "nope", "[1]", "null", '{"height":-1}', '{"height":1e9}', '{"height":"9"}', '{"blocked":1}', '{"link":4,"text":""}'])
    assert.equal(parsePageMessage(bad), null, String(bad));
});
test("inline pictures are matched by content id within limits", () => {
  const a = { blobId: "1", cid: "<logo@x>", size: 100, type: "image/png" };
  const big = { blobId: "2", cid: "big", size: 6 * 1024 * 1024 };
  assert.deepEqual(inlineImages(["logo@x", "logo@x", "big", "none"], [a, big]), [{ cid: "logo@x", attachment: a }]);
  assert.equal(isInline(a, '<img src="cid:logo@x">'), true);
  assert.equal(isInline(a, "<p>hi</p>"), false);
});

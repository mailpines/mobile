import assert from "node:assert/strict";
import { test } from "node:test";
import { applyChange, flatten, type Pages } from "../src/core/cache.ts";
import { draftFrom, draftProblem, parseRecipients } from "../src/core/compose.ts";
import { demo, DEMO_MAILBOX } from "../src/core/demo.ts";
import { deviceLabel, initials, section, shortDate } from "../src/core/format.ts";
import { parseOrigin } from "../src/core/origin.ts";
import { backoff, sseParser } from "../src/core/sse.ts";
import type { Message } from "../src/core/types.ts";

const msg = (id: string, extra: Partial<Message> = {}): Message => ({
  id, subject: "Hi", preview: "", receivedAt: "2026-01-02T10:00:00Z",
  from: [{ email: "ann@x.example" }], to: [{ email: "me@y.example" }], keywords: {}, mailboxIds: { i: true }, ...extra,
});
const folders = [
  { id: "i", name: "Inbox", role: "inbox", totalEmails: 2, unreadEmails: 2 },
  { id: "a", name: "Archive", role: "archive", totalEmails: 0, unreadEmails: 0 },
];
const pages = (...messages: Message[]): Pages => ({ pages: [{ folders, messages, total: messages.length }], pageParams: [0] });
const unread = (p: Pages, role: string) => p.pages[0]!.folders.find((f) => f.role === role)!.unreadEmails;

test("archiving an unread message removes the row and moves the unread count", () => {
  const m = msg("1");
  const next = applyChange(pages(m, msg("2")), "inbox", { kind: "move", message: m, to: "archive" });
  assert.deepEqual(flatten(next).map((x) => x.id), ["2"]);
  assert.equal(next.pages[0]!.total, 1);
  assert.equal(unread(next, "inbox"), 1);
  assert.equal(unread(next, "archive"), 1);
});
test("moving a message out of another list leaves that list's total alone", () => {
  const next = applyChange(pages(msg("2")), "archive", { kind: "move", message: msg("1"), to: "inbox" });
  assert.equal(next.pages[0]!.total, 1);
});
test("marking read twice only counts once", () => {
  const m = msg("1");
  const once = applyChange(pages(m), "inbox", { kind: "seen", message: m, value: true });
  const twice = applyChange(once, "inbox", { kind: "seen", message: m, value: true });
  assert.equal(unread(once, "inbox"), 1);
  assert.equal(unread(twice, "inbox"), 1);
});
test("search results keep a moved message and its real folder count", () => {
  const m = msg("1");
  const next = applyChange(pages(m), "all", { kind: "move", message: m, to: "archive" });
  assert.deepEqual(flatten(next)[0]!.mailboxIds, { a: true });
  assert.equal(unread(next, "inbox"), 1);
});
test("unstarring removes the row only from Starred", () => {
  const m = msg("1", { keywords: { $flagged: true } });
  assert.equal(flatten(applyChange(pages(m), "starred", { kind: "star", message: m, value: false })).length, 0);
  assert.equal(flatten(applyChange(pages(m), "inbox", { kind: "star", message: m, value: false })).length, 1);
});
test("rows repeated by offset paging are shown once", () => {
  const p = pages(msg("1"), msg("2"));
  p.pages.push({ folders, messages: [msg("2"), msg("3")], total: 3 });
  assert.deepEqual(flatten(p).map((m) => m.id), ["1", "2", "3"]);
});

test("recipients accept names, separators and duplicates", () => {
  assert.deepEqual(parseRecipients("Ann <Ann@x.example>; b@y.example, ann@x.example\n"), ["ann@x.example", "b@y.example"]);
});
test("a draft explains what is wrong", () => {
  const d = { from: "me@y.example", to: "", subject: "", body: "" };
  assert.match(draftProblem(d)!, /recipient/);
  assert.match(draftProblem({ ...d, to: "nope" })!, /nope/);
  assert.match(draftProblem({ ...d, to: Array.from({ length: 21 }, (_, i) => `a${i}@x.example`).join() })!, /20/);
  assert.equal(draftProblem({ ...d, to: "a@x.example" }), null);
  assert.match(draftProblem({ ...d, to: "a@x.example", file: { name: "a", size: 6e6, base64: "" } })!, /5 MB/);
});
test("replies use Reply-To, the receiving identity and a clean subject", () => {
  const d = draftFrom("reply", msg("1", { subject: "Re: RE: Hi", replyTo: [{ email: "desk@x.example" }], to: [{ email: "alias@y.example" }] }), ["me@y.example", "alias@y.example"]);
  assert.deepEqual([d.to, d.from, d.subject, d.reply], ["desk@x.example", "alias@y.example", "Re: Hi", "1"]);
});
test("reply all leaves out my own addresses", () => {
  const d = draftFrom("replyAll", msg("1", { to: [{ email: "me@y.example" }, { email: "bo@x.example" }] }), ["me@y.example"]);
  assert.equal(d.to, "ann@x.example, bo@x.example");
});
test("replying to my own sent mail continues to the recipient", () => {
  const d = draftFrom("reply", msg("1", { from: [{ email: "me@y.example" }], to: [{ email: "bo@x.example" }] }), ["me@y.example"]);
  assert.deepEqual([d.to, d.from], ["bo@x.example", "me@y.example"]);
});

test("server events survive arbitrary chunk boundaries", () => {
  const got: string[] = [];
  const feed = sseParser((e, d) => got.push(`${e}:${d}`));
  for (const c of ": connected\n\nevent: ping\ndata: {}\r\n\r\nevent: state\ndata: a\ndata: b\n\n") feed(c);
  assert.deepEqual(got, ["ping:{}", "state:a\nb"]);
});
test("reconnects back off and stay bounded", () => {
  assert.equal(backoff(0, 0.5), 1000);
  assert.ok(backoff(50, 1) <= 37500);
});
test("only https or this device can receive credentials", () => {
  assert.equal(parseOrigin(undefined, "https://a.example"), "https://a.example");
  assert.equal(parseOrigin("http://127.0.0.1:8787/", ""), "http://127.0.0.1:8787");
  for (const bad of ["http://mail.example.com", "https://a.example/path", "https://u:p@a.example", "ftp://a.example", "http://127.0.0.1.evil.example"])
    assert.throws(() => parseOrigin(bad, ""), bad);
});
test("dates, initials and device names read naturally", () => {
  const now = new Date(2026, 5, 10, 12);
  assert.equal(section(new Date(2026, 5, 9, 23).toISOString(), now), "Yesterday");
  assert.equal(shortDate(new Date(2026, 5, 9, 23).toISOString(), now), "Yesterday");
  assert.equal(section(new Date(2026, 5, 6).toISOString(), now), "This week");
  assert.equal(initials("Lena Fischer"), "LF");
  assert.equal(initials("👩‍🎨 x"), "👩X");
  assert.equal(deviceLabel("MailPines Desktop (MailPines Mobile/0.1.0 (iOS))"), "MailPines on iPhone");
});

test("the demo inbox sends, files and pages like the server", async () => {
  await demo.signIn("", "");
  const c = { token: "demo", mailbox: DEMO_MAILBOX, password: "demo" };
  const first = await demo.list(c, { folder: "inbox", search: "", offset: 0 });
  const second = await demo.list(c, { folder: "inbox", search: "", offset: 30 });
  assert.equal(first.messages.length, 30);
  assert.equal(first.messages.length + second.messages.length, first.total);
  assert.equal(first.messages[0]!.text, undefined);
  await demo.move(c, first.messages[0]!.id, "archive");
  assert.equal((await demo.list(c, { folder: "inbox", search: "", offset: 0 })).total, first.total - 1);
  await demo.saveDraft(c, { from: c.mailbox, to: "a@x.example", subject: "S", body: "B" });
  assert.equal((await demo.list(c, { folder: "drafts", search: "", offset: 0 })).messages[0]!.subject, "S");
});

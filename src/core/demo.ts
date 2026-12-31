import { ApiError, type Backend } from "./backend.ts";
import { parseRecipients } from "./compose.ts";
import { PAGE_SIZE } from "./config.ts";
import { DEMO_IMAGE, DEMO_IMAGE_BYTES } from "./demo-image.ts";
import type { Attachment, DeviceSession, Folder, Message, Workspace } from "./types.ts";

/** A complete offline inbox with invented people. Nothing leaves the phone. */
export const DEMO_MAILBOX = "hello@pinestudio.example";
const SECOND = "maya@pinestudio.example";
const ROLES = ["inbox", "sent", "drafts", "archive", "junk", "trash"] as const;
const NAMES = ["Inbox", "Sent", "Drafts", "Archive", "Spam", "Trash"];

type Row = Message & { folder: string };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const RECEIPT = `<html><body style="margin:0;background:#f4f1ea;font-family:Georgia,serif"><table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px"><table width="480" style="background:#fff;border-radius:12px"><tr><td style="padding:28px"><h1 style="margin:0 0 8px;font-size:26px;color:#1d3b2f">Your order is on its way</h1><p style="color:#555;line-height:1.6">Two boxes of recycled mailers left our workshop this morning. They should reach the studio on Thursday.</p><table width="100%" style="border-top:1px solid #eee;margin-top:12px"><tr><td style="padding:12px 0">Recycled mailers, A4 × 200</td><td align="right">€64.00</td></tr><tr><td style="padding:12px 0"><b>Total</b></td><td align="right"><b>€64.00</b></td></tr></table><p><a href="https://example.com/track" style="background:#1d3b2f;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">Track parcel</a></p><img src="https://example.com/pixel.gif" width="1" height="1" alt=""></td></tr></table></td></tr></table></body></html>`;

function seed(): Row[] {
  const hour = 3600000;
  const now = Date.now();
  let n = 0;
  const row = (folder: string, ago: number, who: [string, string], subject: string, text: string, extra: Partial<Row> = {}): Row => {
    const mine = folder === "sent" || folder === "drafts";
    const me = { name: "Pine Studio", email: DEMO_MAILBOX };
    const them = { name: who[0], email: who[1] };
    return {
      id: `demo-${++n}`,
      folder,
      subject,
      text,
      preview: text.replace(/\s+/g, " ").slice(0, 140),
      receivedAt: new Date(now - ago * hour).toISOString(),
      from: [mine ? me : them],
      to: [mine ? them : me],
      keywords: mine ? { $seen: true } : {},
      attachments: [],
      ...extra,
    };
  };
  const read = { $seen: true };
  const mockup: Attachment = { blobId: "demo-image", name: "shopfront.png", type: "image/png", size: DEMO_IMAGE_BYTES };
  const pdf: Attachment = { blobId: "demo-pdf", name: "Agreement-final.pdf", type: "application/pdf", size: 248211 };
  const later: [string, string, string, string][] = [
    ["Tomas Lindqvist", "tomas@fjord.example", "Notes from Tuesday", "Thanks for walking us through the prototype. The team liked the second direction most."],
    ["Ines Duarte", "ines@casaduarte.example", "Photos for the lookbook", "I picked twelve favourites. The morning light ones are my first choice."],
    ["Harbor Print", "orders@harborprint.example", "Proof ready for approval", "Your business card proof is ready. Reply with a yes and we will start printing."],
    ["Kenji Mori", "kenji@mori.example", "Lunch on Friday?", "I will be near the studio around noon. The noodle place again?"],
    ["Studio Calendar", "calendar@pinestudio.example", "Reminder: quarterly planning", "Quarterly planning starts Monday at 10:00 in the small room."],
    ["Amara Obi", "amara@northstar.example", "Re: Brand workshop", "Two days works for us. Could we start a little later on the second morning?"],
  ];
  return [
    row("inbox", 0.2, ["Lena Fischer", "lena@fischer-ceramics.example"], "The new shopfront", "Hi there,\n\nThe sign went up this morning and people are already stopping to look. I attached a photo.\n\nCould we use the same lettering on the delivery van? No rush, next month is fine.\n\nLena", { hasAttachment: true, attachments: [mockup] }),
    row("inbox", 1.6, ["Omar Haddad", "omar@haddadlegal.example"], "Agreement, final version", "Hello,\n\nAttached is the final agreement with both changes from our call. If everything looks right, please sign page four and send it back.\n\nBest,\nOmar", { hasAttachment: true, attachments: [pdf], keywords: { $flagged: true } }),
    row("inbox", 4, ["Paper & Post", "orders@paperpost.example"], "Your order is on its way", "Your order is on its way\n\nTwo boxes of recycled mailers left our workshop this morning.\n\nTotal €64.00\nTrack parcel <https://example.com/track>", { html: RECEIPT, keywords: read }),
    row("inbox", 7, ["Priya Nair", "priya@nair.example"], "Quick question about Thursday", "Are we still on for 15:00? I can also do 16:30 if that is easier for you.", {}),
    row("inbox", 26, ["Marco Bellini", "marco@bellini.example"], "Invoice 1043 paid", "Paid this morning. It was a pleasure working with you, let's do it again.", { keywords: read }),
    ...Array.from({ length: 38 }, (_, i) => {
      const [name, email, subject, text] = later[i % later.length]!;
      return row("inbox", 32 + i * 19, [name, email], i < 6 ? subject : `${subject} (${Math.floor(i / 6) + 1})`, text, {
        keywords: i % 9 === 4 ? { $seen: true, $flagged: true } : read,
      });
    }),
    row("sent", 3, ["Lena Fischer", "lena@fischer-ceramics.example"], "Re: Lettering samples", "Here are the three samples. My favourite is the second one."),
    row("sent", 50, ["Omar Haddad", "omar@haddadlegal.example"], "Re: Agreement", "Two small changes from our side, see below."),
    row("drafts", 9, ["Amara Obi", "amara@northstar.example"], "Workshop outline", "Day one: listen.\nDay two: make.", { keywords: { $seen: true, $draft: true } }),
    row("archive", 300, ["Kenji Mori", "kenji@mori.example"], "Thank you", "The book arrived. Thank you!", { keywords: read }),
    row("junk", 12, ["Prize Center", "win@prizes.example"], "You are our lucky visitor", "Claim your reward today."),
    row("trash", 90, ["Daily Deals", "news@deals.example"], "Last chance", "Everything must go.", { keywords: read }),
  ];
}

let boxes: Record<string, Row[]> = {};
let sessions: DeviceSession[] = [];
let names: Record<string, string> = {};
let sent = 0;
let count = 0;
const listeners = new Map<string, Set<() => void>>();
const changed = (box: string) => listeners.get(box)?.forEach((fn) => fn());

function reset() {
  boxes = { [DEMO_MAILBOX]: seed(), [SECOND]: seed().filter((_, i) => i % 5 === 3) };
  names = { [DEMO_MAILBOX]: "Pine Studio", [SECOND]: "Maya" };
  sent = 3;
  const at = (days: number) => new Date(Date.now() + days * 86400000).toISOString();
  sessions = [
    { id: "s1", created: at(0), expires: at(30), userAgent: "MailPines Mobile/0.1.0 (iOS)", current: true },
    { id: "s2", created: at(-4), expires: at(26), userAgent: "MailPines Desktop (Windows 11)", current: false },
    { id: "s3", created: at(-1), expires: at(0.5), userAgent: "Mozilla/5.0 (Macintosh) Safari/605", current: false },
  ];
}

const rows = (box: string) => boxes[box] ?? [];
function find(box: string, id: string): Row {
  const hit = rows(box).find((m) => m.id === id);
  if (!hit) throw new ApiError(404, "Message no longer available.");
  return hit;
}
const update = (box: string, id: string, fn: (m: Row) => Row) => {
  find(box, id);
  boxes[box] = rows(box).map((m) => (m.id === id ? fn(m) : m));
};
const folders = (box: string): Folder[] =>
  ROLES.map((role, i) => {
    const all = rows(box).filter((m) => m.folder === role);
    return { id: role, name: NAMES[i]!, role, totalEmails: all.length, unreadEmails: all.filter((m) => !m.keywords.$seen).length };
  });
const listed = ({ folder, text: _t, html: _h, attachments: _a, ...m }: Row): Message => ({ ...m, mailboxIds: { [folder]: true } });

function store(box: string, folder: string, d: { from: string; to: string; subject: string; body: string }, draft: boolean) {
  const row: Row = {
    id: `demo-new-${++count}`,
    folder,
    subject: d.subject,
    text: d.body,
    preview: d.body.replace(/\s+/g, " ").slice(0, 140),
    receivedAt: new Date().toISOString(),
    from: [{ email: d.from, name: names[d.from] }],
    to: parseRecipients(d.to).map((email) => ({ email })),
    keywords: { $seen: true, ...(draft ? { $draft: true } : {}) },
    attachments: [],
  };
  boxes[box] = [row, ...rows(box)];
}

export const demo: Backend = {
  async signIn() {
    reset();
    return "demo";
  },
  async signOut() {
    reset();
  },
  async workspace(): Promise<Workspace> {
    const day = (n: number) => new Date(Date.now() - n * 86400000).toISOString();
    return {
      user: { name: "Maya Pine", email: "maya@pinestudio.example", totpEnabled: true },
      online: true,
      publicMail: true,
      addresses: [
        { address: DEMO_MAILBOX, mb: 5000, used: 1310000000, displayName: names[DEMO_MAILBOX], ready: true },
        { address: SECOND, mb: 2000, used: 212000000, displayName: names[SECOND], ready: true },
        { address: "orders@pinestudio.example", target: DEMO_MAILBOX, mb: 0, displayName: "", ready: true },
      ],
      domains: [
        { name: "pinestudio.example", active: true, checked: day(1) },
        { name: "pineprints.example", active: false, checked: null },
      ],
      events: [
        { action: "Mailbox created", subject: SECOND, created: day(2) },
        { action: "Alias connected", subject: "orders@pinestudio.example", created: day(5) },
        { action: "Domain verified", subject: "pinestudio.example", created: day(9) },
      ],
      plan: {
        id: "pro",
        name: "Pro",
        status: "active",
        renewsAt: day(-19),
        limits: { maxDomains: 5, maxMailboxes: 10, maxAliases: 30, maxStorageMb: 20480, dailySends: 1000, monthlySends: 15000 },
        usage: { sentToday: sent, sentMonth: 412 + sent },
      },
    };
  },
  async setDisplayName(_t, address, name) {
    await wait(300);
    names[address] = name;
    return name;
  },
  async sessions() {
    await wait(300);
    return sessions;
  },
  async revokeSession(_t, id) {
    await wait(300);
    sessions = sessions.filter((s) => s.current || (id !== "others" && s.id !== id));
  },
  async list(c, { folder, search, offset }) {
    await wait(offset ? 350 : 220);
    const q = search.toLowerCase();
    const hits = rows(c.mailbox)
      .filter((m) => (folder === "all" ? true : folder === "starred" ? m.keywords.$flagged : m.folder === folder))
      .filter((m) => !q || `${m.subject} ${m.text} ${m.from[0]?.name} ${m.from[0]?.email}`.toLowerCase().includes(q))
      .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
    return { folders: folders(c.mailbox), total: hits.length, messages: hits.slice(offset, offset + PAGE_SIZE).map(listed) };
  },
  async read(c, id, markSeen) {
    await wait(260);
    if (markSeen) update(c.mailbox, id, (m) => ({ ...m, keywords: { ...m.keywords, $seen: true } }));
    const { folder, ...m } = find(c.mailbox, id);
    return { ...m, mailboxIds: { [folder]: true } };
  },
  async star(c, id, value) {
    update(c.mailbox, id, (m) => ({ ...m, keywords: { ...m.keywords, $flagged: value } }));
  },
  async seen(c, id, value) {
    update(c.mailbox, id, (m) => ({ ...m, keywords: { ...m.keywords, $seen: value } }));
  },
  async move(c, id, folder) {
    update(c.mailbox, id, (m) => ({ ...m, folder }));
  },
  async send(c, d) {
    await wait(900);
    sent++;
    store(c.mailbox, "sent", d, false);
    changed(c.mailbox);
    const to = parseRecipients(d.to)[0]!;
    // Someone answers shortly after, to show live delivery.
    setTimeout(() => {
      if (!boxes[c.mailbox]) return;
      const text = "Got it, thank you! I will get back to you this afternoon.";
      boxes[c.mailbox] = [
        {
          id: `demo-new-${++count}`,
          folder: "inbox",
          subject: `Re: ${d.subject.replace(/^re:\s*/i, "")}`,
          text,
          preview: text,
          receivedAt: new Date().toISOString(),
          from: [{ email: to, name: rows(c.mailbox).flatMap((m) => m.from).find((f) => f.email === to)?.name }],
          to: [{ email: d.from }],
          keywords: {},
          attachments: [],
        },
        ...rows(c.mailbox),
      ];
      changed(c.mailbox);
    }, 6000);
  },
  async saveDraft(c, d) {
    await wait(300);
    store(c.mailbox, "drafts", d, true);
    changed(c.mailbox);
  },
  async download() {
    await wait(500);
    return Uint8Array.from(atob(DEMO_IMAGE), (ch) => ch.charCodeAt(0));
  },
  listen(c, onChange, onStatus) {
    const set = listeners.get(c.mailbox) ?? new Set();
    listeners.set(c.mailbox, set.add(onChange));
    const t = setTimeout(() => onStatus("live"), 400);
    return () => {
      clearTimeout(t);
      set.delete(onChange);
    };
  },
};

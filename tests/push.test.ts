import assert from "node:assert/strict";
import { test } from "node:test";
import { ApiError } from "../src/core/backend.ts";
import { pushMailboxId, syncPush } from "../src/core/push-sync.ts";

/** A small stand-in for the server's rules: one token per phone, IDs per mailbox. */
function server(start: string[] = [], options: { available?: boolean; fail?: Record<string, number[]> } = {}) {
  const followed = new Map(start.map((m) => [m, `id-${m}`]));
  const log: string[] = [];
  let busy = false;
  let moved = false;
  return {
    followed, log, moved: () => moved,
    list: async () => ({ available: options.available ?? true, mailboxes: [...followed].map(([mailbox, id]) => ({ id, mailbox })) }),
    register: async (mailbox: string) => {
      assert.ok(!busy, "registrations must not overlap");
      busy = true;
      await new Promise((r) => setTimeout(r, 1));
      busy = false;
      log.push(`+${mailbox}`);
      const status = options.fail?.[mailbox]?.shift();
      if (status !== undefined) throw new ApiError(status, "no");
      followed.set(mailbox, followed.get(mailbox) ?? `id-${mailbox}`);
      moved = true;
      return { id: followed.get(mailbox)! };
    },
    remove: async (mailbox?: string) => {
      log.push(`-${mailbox ?? "*"}`);
      if (mailbox) followed.delete(mailbox);
      else followed.clear();
    },
  };
}

test("registers what is missing and removes what is no longer unlocked", async () => {
  const s = server(["a", "old"]);
  const r = await syncPush(s, ["a", "b"], false);
  assert.deepEqual(s.log, ["-old", "+b"]);
  assert.deepEqual(r, { available: true, ids: { "id-a": "a", "id-b": "b" }, rejected: [], retry: false });
});
test("does nothing when everything already matches", async () => {
  const s = server(["a", "b"]);
  await syncPush(s, ["a", "b"], false);
  assert.deepEqual(s.log, []);
});
test("a new push token needs only one registration", async () => {
  const s = server(["a", "b", "c"]);
  await syncPush(s, ["a", "b", "c"], true);
  assert.deepEqual(s.log, ["+a"]);
});
test("a new push token still arrives when the first mailbox is refused", async () => {
  const s = server(["a", "b", "c"], { fail: { a: [401] } });
  const r = await syncPush(s, ["a", "b", "c"], true);
  assert.deepEqual(s.log, ["+a", "+b"]);
  assert.ok(s.moved());
  assert.deepEqual(r.rejected, ["a"]);
  assert.equal(r.retry, false);
});
test("a password change during the call is tried once more", async () => {
  const s = server([], { fail: { a: [409], b: [409, 409] } });
  const r = await syncPush(s, ["a", "b"], false);
  assert.deepEqual(s.log, ["+a", "+a", "+b", "+b"]);
  assert.deepEqual([r.ids, r.retry], [{ "id-a": "a" }, true]);
});
test("limits and outages stop the pass and ask for a retry", async () => {
  for (const status of [429, 502, 0]) {
    const s = server([], { fail: { b: [status] } });
    const r = await syncPush(s, ["a", "b", "c"], false);
    assert.deepEqual(s.log, ["+a", "+b"]);
    assert.deepEqual([r.ids, r.retry], [{ "id-a": "a" }, true], String(status));
  }
});
test("a mailbox that left the workspace doesn't hold up the others", async () => {
  const s = server([], { fail: { a: [403] } });
  const r = await syncPush(s, ["a", "b"], false);
  assert.deepEqual([r.ids, r.rejected, r.retry], [{ "id-b": "b" }, [], false]);
});
test("locking the last inbox, or a server without alerts, clears this phone", async () => {
  const locked = server(["a"]);
  assert.deepEqual((await syncPush(locked, [], false)).ids, {});
  assert.deepEqual(locked.log, ["-*"]);
  const off = server([], { available: false });
  assert.equal((await syncPush(off, ["a"], true)).available, false);
  assert.deepEqual(off.log, []);
});
test("only a well-formed ID is read from a notification", () => {
  assert.equal(pushMailboxId({ mailbox: "5b0c1a2e-0000-4000-8000-000000000000" }), "5b0c1a2e-0000-4000-8000-000000000000");
  for (const data of [null, undefined, "x", {}, { mailbox: 5 }, { mailbox: "" }, { mailbox: "../../settings" }, { mailbox: "a".repeat(65) }])
    assert.equal(pushMailboxId(data), null);
});

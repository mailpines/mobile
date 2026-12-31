import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { redirectSystemPath } from "../src/app/+native-intent.ts";
import { base64url, GOOGLE_RETURN, googleStartUrl, readGoogleReturn } from "../src/core/google-link.ts";

const state = "0123456789abcdef0123456789abcdef";
const code = "c".repeat(64);
const failed = { error: "failed" };

test("the start link carries the challenge, never the secret", () => {
  const verifier = "f".repeat(64);
  const challenge = base64url(createHash("sha256").update(verifier).digest("base64"));
  assert.equal(challenge, createHash("sha256").update(verifier).digest("base64url"));
  const url = new URL(googleStartUrl("https://mail.example.com", state, challenge));
  assert.equal(url.origin + url.pathname, "https://mail.example.com/auth/google/native");
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    redirect_uri: GOOGLE_RETURN, code_challenge: challenge, code_challenge_method: "S256", state,
  });
  assert.ok(!url.href.includes(verifier));
});
test("a matching return gives the code", () => {
  assert.deepEqual(readGoogleReturn(`${GOOGLE_RETURN}?code=${code}&state=${state}`, state), { code });
});
test("returns from another attempt, address or shape are refused", () => {
  for (const link of [
    `${GOOGLE_RETURN}?code=${code}&state=other`,
    `${GOOGLE_RETURN}?code=${code}`,
    `${GOOGLE_RETURN}?state=${state}`,
    `${GOOGLE_RETURN}?code=short&state=${state}`,
    `${GOOGLE_RETURN}?code=${code}&code=${code}&state=${state}`,
    `${GOOGLE_RETURN}?code=%E0%A4%A&state=${state}`,
    `${GOOGLE_RETURN}.evil?code=${code}&state=${state}`,
    `https://evil.example/?code=${code}&state=${state}`,
    GOOGLE_RETURN,
    "",
  ]) assert.deepEqual(readGoogleReturn(link, state), failed, link);
  assert.deepEqual(readGoogleReturn(`${GOOGLE_RETURN}?code=${code}&state=`, ""), failed);
});
test("known errors are kept, unknown ones become failed, and an error beats a code", () => {
  const back = (error: string) => readGoogleReturn(`${GOOGLE_RETURN}?error=${error}&code=${code}&state=${state}`, state);
  assert.deepEqual(back("cancelled"), { error: "cancelled" });
  assert.deepEqual(back("account_exists"), { error: "account_exists" });
  assert.deepEqual(back("something"), failed);
  assert.deepEqual(readGoogleReturn(`${GOOGLE_RETURN}?error=cancelled&state=other`, state), failed);
});
test("the router ignores the sign-in link and nothing else", () => {
  const link = `${GOOGLE_RETURN}?code=${code}&state=${state}`;
  assert.equal(redirectSystemPath({ path: link, initial: false }), null);
  assert.equal(redirectSystemPath({ path: `/auth/google?code=${code}`, initial: false }), null);
  assert.equal(redirectSystemPath({ path: link, initial: true }), "/");
  for (const path of ["/", "/message/1", "/auth/googlex", "mailpines://compose?to=a@b.example"])
    assert.equal(redirectSystemPath({ path, initial: false }), path);
});

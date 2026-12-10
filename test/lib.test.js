import test from "node:test";
import assert from "node:assert/strict";
import { resolveCommand, verifySignature, sign } from "../src/lib.js";

test("backup-create preset", () => {
  assert.deepEqual(resolveCommand("backup-create", { serverId: "srv1", name: "nightly" }), {
    method: "POST", path: "/servers/srv1/backups", body: { name: "nightly" },
  });
});

test("members-pull preset needs target guild", () => {
  assert.throws(() => resolveCommand("members-pull", { serverId: "s" }), /target-guild-id/);
  assert.deepEqual(resolveCommand("members-pull", { serverId: "s", targetGuildId: "123456789012345678", limit: "50" }).body,
    { targetGuildId: "123456789012345678", limit: 50 });
});

test("widget-dry-run preset adds dryRun=1", () => {
  const r = resolveCommand("widget-dry-run", { serverId: "s", widgetConfig: '{"isEnabled":true}' });
  assert.equal(r.method, "PUT");
  assert.equal(r.path, "/servers/s/widget?dryRun=1");
});

test("unknown preset", () => assert.throws(() => resolveCommand("nope", {}), /unknown command/));

test("signature verify: valid, tampered, stale, malformed", () => {
  const body = '{"id":"evt_1","type":"member.verified"}';
  const now = 1_800_000_000;
  const h = sign("whsec", body, now);
  assert.equal(verifySignature("whsec", body, h, 300, now), true);
  assert.equal(verifySignature("whsec", body + " ", h, 300, now), false);
  assert.equal(verifySignature("other", body, h, 300, now), false);
  assert.equal(verifySignature("whsec", body, h, 300, now + 301), false);
  assert.equal(verifySignature("whsec", body, "garbage", 300, now), false);
  assert.equal(verifySignature("whsec", body, "", 300, now), false);
});

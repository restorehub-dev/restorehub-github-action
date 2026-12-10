// Runs the bundled action (dist/index.js) the way the runner does: INPUT_* env vars + GITHUB_OUTPUT file.
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMock } from "./mock-server.js";
import { sign } from "../src/lib.js";

const dist = new URL("../dist/index.js", import.meta.url).pathname;

function runAction(inputs) {
  const dir = mkdtempSync(join(tmpdir(), "rh-action-"));
  const out = join(dir, "out");
  writeFileSync(out, "");
  const env = { PATH: process.env.PATH, GITHUB_OUTPUT: out };
  for (const [k, v] of Object.entries(inputs)) env[`INPUT_${k.toUpperCase()}`] = v;
  // async spawn: spawnSync would block this process, and with it the in-process mock server
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [dist], { env });
    let stdout = "";
    p.stdout.on("data", (c) => (stdout += c));
    p.on("close", (code) => resolve(collect(code, stdout, out)));
  });
}

function collect(code, stdout, out) {
  const outputs = {};
  // GITHUB_OUTPUT uses name<<DELIM\nvalue\nDELIM blocks
  for (const m of readFileSync(out, "utf8").matchAll(/^(\S+)<<(\S+)\n([\s\S]*?)\n\2$/gm)) outputs[m[1]] = m[3];
  return { code, stdout, outputs };
}

test("raw request and presets against the mock", async (t) => {
  const server = await startMock();
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;

  const r1 = await runAction({ "api-key": "rh_test", "base-url": base, path: "/servers" });
  assert.equal(r1.code, 0, r1.stdout);
  assert.equal(r1.outputs.status, "200");
  assert.equal(JSON.parse(r1.outputs.json).url, "/api/v1/servers");
  assert.match(r1.stdout, /::add-mask::rh_test/); // runner masks it in all later logs

  const r2 = await runAction({ "api-key": "rh_test", "base-url": base, command: "backup-create", "server-id": "srv1" });
  assert.equal(r2.outputs.status, "201");
  assert.equal(JSON.parse(r2.outputs.json).url, "/api/v1/servers/srv1/backups");

  const r3 = await runAction({ "api-key": "rh_test", "base-url": base, command: "widget-dry-run", "server-id": "srv1",
    "widget-config": '{"isEnabled":true,"allowedOrigins":[],"buttonText":"Verify","buttonColor":"#5865F2","buttonTextColor":"#FFFFFF"}' });
  assert.equal(JSON.parse(r3.outputs.json).url, "/api/v1/servers/srv1/widget?dryRun=1");

  const r4 = await runAction({ "api-key": "rh_test", "base-url": base, command: "members-pull", "server-id": "s", "target-guild-id": "123456789012345678" });
  assert.equal(r4.code, 1);
  assert.equal(r4.outputs.status, "429");
  assert.match(r4.stdout, /Retry-After: 30s/);

  const r5 = await runAction({ "api-key": "bad", "base-url": base, path: "/servers", "fail-on-error": "false" });
  assert.equal(r5.code, 0);
  assert.equal(r5.outputs.status, "401");

  const r6 = await runAction({ "api-key": "rh_test", "base-url": base, command: "backup-create", "server-id": "s", "dry-run": "true" });
  assert.equal(r6.outputs.status, "0");
  assert.match(r6.stdout, /dry-run: would POST/);
});

test("webhook-verify mode", async () => {
  const body = '{"id":"evt_1","type":"member.verified","data":{}}';
  const ok = await runAction({ mode: "webhook-verify", "webhook-secret": "whsec", "webhook-payload": body, "webhook-signature": sign("whsec", body) });
  assert.equal(ok.code, 0);
  assert.equal(ok.outputs.valid, "true");
  const bad = await runAction({ mode: "webhook-verify", "webhook-secret": "whsec", "webhook-payload": body, "webhook-signature": sign("nope", body) });
  assert.equal(bad.code, 1);
  assert.equal(bad.outputs.valid, "false");
});

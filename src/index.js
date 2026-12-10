import * as core from "@actions/core";
import { readFileSync } from "node:fs";
import { DEFAULT_BASE_URL, callApi, resolveCommand, verifySignature } from "./lib.js";

const input = (n) => core.getInput(n).trim();

export async function run() {
  try {
    if (input("mode") === "webhook-verify") {
      const file = input("webhook-payload-file");
      const raw = file ? readFileSync(file, "utf8") : input("webhook-payload");
      const secret = input("webhook-secret");
      core.setSecret(secret);
      const valid = verifySignature(secret, raw, input("webhook-signature"), Number(input("tolerance") || 300));
      core.setOutput("valid", String(valid));
      if (valid) core.setOutput("json", raw);
      else core.setFailed("Restore Hub webhook signature is invalid or too old");
      return;
    }

    const apiKey = input("api-key");
    core.setSecret(apiKey);
    const command = input("command");
    const req = command
      ? resolveCommand(command, {
          serverId: input("server-id"),
          targetGuildId: input("target-guild-id"),
          limit: input("limit"),
          name: input("name"),
          widgetConfig: input("widget-config") || input("body"),
        })
      : { method: (input("method") || "GET").toUpperCase(), path: input("path"), body: input("body") || undefined };

    if (req.method !== "GET" && command !== "widget-dry-run" && input("dry-run") === "true") {
      core.info(`dry-run: would ${req.method} ${req.path} ${req.body ? JSON.stringify(req.body) : ""}`);
      core.setOutput("status", "0");
      return;
    }

    const res = await callApi({ baseUrl: input("base-url") || DEFAULT_BASE_URL, apiKey, ...req });
    core.info(`${req.method} ${req.path} -> ${res.status}`);
    core.setOutput("status", String(res.status));
    core.setOutput("json", res.text);
    if (!res.ok && input("fail-on-error") !== "false") {
      const hint = res.retryAfter ? ` (Retry-After: ${res.retryAfter}s)` : "";
      core.setFailed(`Restore Hub API returned ${res.status}${hint}: ${res.text.slice(0, 500)}`);
    }
  } catch (err) {
    core.setFailed(err.message);
  }
}

run();

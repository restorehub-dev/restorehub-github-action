import crypto from "node:crypto";

export const DEFAULT_BASE_URL = "https://api.restorehub.net/api/v1";

const need = (v, name, cmd) => {
  if (!v) throw new Error(`command "${cmd}" needs the "${name}" input`);
  return v;
};

// Turns a preset command into { method, path, body }.
export function resolveCommand(cmd, { serverId, targetGuildId, limit, name, widgetConfig }) {
  switch (cmd) {
    case "backup-create":
      return {
        method: "POST",
        path: `/servers/${encodeURIComponent(need(serverId, "server-id", cmd))}/backups`,
        body: name ? { name } : {},
      };
    case "members-pull": {
      const body = { targetGuildId: need(targetGuildId, "target-guild-id", cmd) };
      if (limit) body.limit = Number(limit);
      return { method: "POST", path: `/servers/${encodeURIComponent(need(serverId, "server-id", cmd))}/pull`, body };
    }
    case "widget-dry-run":
      return {
        method: "PUT",
        path: `/servers/${encodeURIComponent(need(serverId, "server-id", cmd))}/widget?dryRun=1`,
        body: JSON.parse(need(widgetConfig, "widget-config", cmd)),
      };
    default:
      throw new Error(`unknown command "${cmd}" (use backup-create, members-pull or widget-dry-run)`);
  }
}

export async function callApi({ baseUrl = DEFAULT_BASE_URL, apiKey, method = "GET", path, body }) {
  if (!apiKey) throw new Error('the "api-key" input is required');
  if (!path?.startsWith("/")) throw new Error('"path" must start with "/", e.g. /servers');
  const hasBody = body !== undefined && body !== null && method !== "GET";
  const res = await fetch(baseUrl.replace(/\/$/, "") + path, {
    method,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
      "User-Agent": "restorehub-github-action/1",
      ...(hasBody ? { "Content-Type": "application/json" } : {}),
    },
    body: hasBody ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined,
  });
  const text = await res.text();
  return { status: res.status, ok: res.ok, text, retryAfter: res.headers.get("retry-after") };
}

// X-RestoreHub-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of `${t}.${rawBody}`>
export function verifySignature(secret, rawBody, header, toleranceSec = 300, nowSec = Date.now() / 1000) {
  if (!secret || !header) return false;
  const parts = Object.fromEntries(
    header.split(",").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
    }),
  );
  const { t, v1 } = parts;
  if (!t || !v1 || !/^\d+$/.test(t) || Math.abs(nowSec - Number(t)) > toleranceSec) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  return v1.length === expected.length && crypto.timingSafeEqual(Buffer.from(v1), Buffer.from(expected));
}

export function sign(secret, rawBody, t = Math.floor(Date.now() / 1000)) {
  return `t=${t},v1=${crypto.createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex")}`;
}

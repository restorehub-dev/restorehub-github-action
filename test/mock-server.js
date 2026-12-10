// Tiny Restore Hub API mock used by the tests and by CI. Echoes requests; 401 without a Bearer rh_ key.
import http from "node:http";

export function startMock(port = 0) {
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      res.setHeader("content-type", "application/json");
      if (!/^Bearer rh_/.test(req.headers.authorization ?? "")) {
        res.statusCode = 401;
        return res.end(JSON.stringify({ error: "Missing or invalid API key" }));
      }
      if (req.url.endsWith("/pull")) {
        res.statusCode = 429;
        res.setHeader("retry-after", "30");
        return res.end(JSON.stringify({ error: "Pull cooldown", code: "PULL_COOLDOWN_ACTIVE", cooldownRemainingMs: 30000 }));
      }
      res.statusCode = req.method === "POST" ? 201 : 200;
      res.end(JSON.stringify({ method: req.method, url: req.url, body: body ? JSON.parse(body) : null }));
    });
  });
  return new Promise((r) => server.listen(port, "127.0.0.1", () => r(server)));
}

if (process.argv[1]?.endsWith("mock-server.js")) {
  const s = await startMock(Number(process.env.PORT || 4010));
  console.log(`mock listening on ${s.address().port}`);
}

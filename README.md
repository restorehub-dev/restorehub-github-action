# Restore Hub GitHub Action

[![ci](https://github.com/{{GH_ORG}}/restorehub-github-action/actions/workflows/ci.yml/badge.svg)](https://github.com/{{GH_ORG}}/restorehub-github-action/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Call the [Restore Hub](https://restorehub.net) API from a workflow: take backups, start member pulls,
preview widget config, or verify a signed Restore Hub webhook. No dependencies at run time
(`dist/` is an ncc bundle, `node20`).

```yaml
- uses: {{GH_ORG}}/restorehub-github-action@v1
  with:
    api-key: ${{ secrets.RESTOREHUB_API_KEY }}
    command: backup-create
    server-id: ${{ vars.RESTOREHUB_SERVER_ID }}
```

## Modes

### Raw request

```yaml
with:
  api-key: ${{ secrets.RESTOREHUB_API_KEY }}
  method: GET            # GET, POST, PUT, PATCH, DELETE
  path: /servers         # under https://api.restorehub.net/api/v1
  body: '{"name":"x"}'   # optional JSON
```

### Presets (`command`)

| command | request | needs | key scope |
|---|---|---|---|
| `backup-create` | `POST /servers/{server-id}/backups` `{ name? }` | `server-id`, optional `name` | `backups:read` (as the spec says today) |
| `members-pull` | `POST /servers/{server-id}/pull` `{ targetGuildId, limit? }` | `server-id`, `target-guild-id`, optional `limit` | `members:pull` (destructive) |
| `widget-dry-run` | `PUT /servers/{server-id}/widget?dryRun=1` | `server-id`, `widget-config` (JSON) | `widget:write` |

`members-pull` moves real Discord users. Run it only from a protected environment with required reviewers.
`dry-run: "true"` logs what a write would send and skips it.

### Webhook verify (`mode: webhook-verify`)

Checks `X-RestoreHub-Signature: t=<unix>,v1=<hex>` where `v1 = HMAC-SHA256(secret, "<t>.<rawBody>")`,
with a 300 s tolerance (`tolerance` input). Pass the **raw** body (`webhook-payload` or
`webhook-payload-file`). Fails the step when the signature is invalid; `valid` is `true`/`false`.

## Inputs and outputs

See [action.yml](action.yml). Outputs: `status` (HTTP code), `json` (response body or verified
payload), `valid` (webhook mode).

A non-2xx response fails the step (set `fail-on-error: "false"` to continue). On `429` the message
includes `Retry-After`. Errors use `{ error, details }`; plan gates add `code` and `upgradeUrl`.

## Examples

- [examples/nightly-backup.yml](examples/nightly-backup.yml)
- [examples/widget-config-pr-check.yml](examples/widget-config-pr-check.yml)
- [examples/verify-webhook.yml](examples/verify-webhook.yml)

## Develop

```bash
npm ci
npm test          # unit tests + runs dist/index.js against a local mock API
npm run build     # rebuild dist/ (commit it)
```

Use a key with only the scopes the job needs. Never print `outputs.json` from endpoints that return secrets.

MIT License.

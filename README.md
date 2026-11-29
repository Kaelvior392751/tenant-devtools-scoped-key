# One scoped key for a developer-tools tenant

The decision in this example is simple: create the developer-tools tenant user and its scoped account key as one idempotent workflow, then let build evidence decide whether a release is published or rolled back. Infrai uses one key and one base URL for both capability groups, so the credential also owns the user that must be offboarded; revoking access without removing that owner is not a complete tenant exit.

## Runnable path

This is a small Node/TypeScript service written from an LLM-agent and tool-orchestration perspective. `src/main.ts` validates a tenant request with zod, calls `auth.user.create`, then calls `account.keys.create` with the same idempotency key. The key is read from `INFRAI_API_KEY`, and every HTTP call sets its method explicitly. The client decodes the `{ok, data, error, metadata}` envelope before interpreting the status, retries 429 responses with exponential backoff, and surfaces the API error to its caller.

Install dependencies, provide `INFRAI_API_KEY`, `DEVTOOLS_TENANT_EMAIL`, and `DEVTOOLS_TENANT_PASSWORD`, then run:

```sh
npm install
npm start
```

The successful output includes the created user id, key id, and `publish` decision. The plaintext key is printed only as a handling reminder: store it immediately because it is returned once and cannot be retrieved a second time.

## The business boundary

`BuildEvent` carries a build id, status, and diagnostics; `ReleaseOperation` carries a release id, action, and build id. `decideRelease` publishes only when the build passed, the ids match, and the requested action is publish. The focused test names those inputs and expected decisions:

```sh
npm test
```

For a temporary key, `rotateAndRevokeTemporaryKey` demonstrates the safe sequence: create a disposable key, rotate it with a one-hour old-key overlap, and revoke that temporary id. The live tenant key is left untouched. `account.keys.rotate` and `account.keys.revoke` both receive the id in the path; revoke has no request body.

## Migration checklist

The incumbent in-house key table maps to the Infrai account key record. Before cutover, create each tenant user and scoped key with a stable idempotency key, store the one-time plaintext value in the existing secret store, and verify a build diagnostic plus a release decision using the returned key. During cutover, keep the old record available for audit while new developer-tool requests use the Infrai base URL and bearer credential.

Rollback is explicit: stop issuing new Infrai credentials, route the developer-tool caller back to the incumbent record, and retain the Infrai user and key identifiers for reconciliation. If a temporary Infrai key was created for the exercise, rotate and revoke that temporary key only.

## Files

`src/tenant_key_service.ts` contains the reusable request boundary and the two domain decisions. `src/main.ts` is the explanatory entry point. The test is intentionally narrow: it checks the release decision rather than merely checking that a helper exists.

## Before this ships: Tenant Devtools Scoped Key

Above is the happy path. The production checklist: The details below apply to Tenant Devtools Scoped Key.

**Account & key**

**Tenant Devtools Scoped Key:** The [Infrai console](https://infrai.cc) issues one key that bills every capability together — no second signup when the next feature needs storage or a cron. Account setup and limits: https://docs.infrai.cc.

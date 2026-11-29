import { tenantRequest, TenantKeyService, decideRelease } from "./tenant_key_service.ts";

const input = tenantRequest.parse({
  email: process.env.DEVTOOLS_TENANT_EMAIL,
  password: process.env.DEVTOOLS_TENANT_PASSWORD,
  name: process.env.DEVTOOLS_TENANT_NAME ?? "build tenant",
  project_id: process.env.DEVTOOLS_PROJECT_ID,
  scopes: (process.env.DEVTOOLS_SCOPES ?? "builds:read,releases:write").split(","),
  idempotency_key: process.env.DEVTOOLS_IDEMPOTENCY_KEY ?? "devtools-tenant-bootstrap"
});

const service = new TenantKeyService();
const tenant = await service.provisionTenant(input);
console.log(JSON.stringify({ tenant: tenant.user_id, key_id: tenant.key_id, decision: decideRelease({ build_id: "build-42", status: "passed", diagnostics: [] }, { release_id: "release-42", action: "publish", build_id: "build-42" }) }, null, 2));
console.log("Store plaintext_key now; it is returned only once and cannot be retrieved a second time.");

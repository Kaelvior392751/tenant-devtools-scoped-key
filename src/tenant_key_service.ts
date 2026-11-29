import { z } from "zod";

export const tenantRequest = z.object({
  email: z.string().email(),
  password: z.string().min(12),
  name: z.string().min(1),
  project_id: z.string().optional(),
  scopes: z.array(z.string()).min(1),
  idempotency_key: z.string().min(1)
});

export type TenantRequest = z.infer<typeof tenantRequest>;
export type BuildEvent = { build_id: string; status: "passed" | "failed"; diagnostics: string[] };
export type ReleaseOperation = { release_id: string; action: "publish" | "rollback"; build_id: string };

type Envelope<T> = { ok: boolean; data?: T; error?: { code?: string; message?: string }; metadata?: unknown };

const accountKeyCreateResponse = z.object({
  key_id: z.string().min(1),
  key_secret: z.string().min(1)
}).passthrough();

export class InfraiError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export class TenantKeyService {
  private readonly key: string;
  private readonly baseUrl = "https://api.infrai.cc/v1";

  constructor(key = process.env.INFRAI_API_KEY) {
    if (!key) throw new Error("INFRAI_API_KEY is required");
    this.key = key;
  }

  private async request<T>(path: string, method: string, body?: unknown): Promise<T> {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: { Authorization: `Bearer ${this.key}`, "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
      const envelope = (await response.json()) as Envelope<T>;
      if (envelope.ok) return envelope.data as T;
      if (response.status === 429 && attempt < 3) {
        const retryAfter = Number(response.headers.get("retry-after"));
        const delay = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 2 ** attempt * 250;
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      throw new InfraiError(envelope.error?.code ?? "REQUEST_REJECTED", envelope.error?.message ?? "Request rejected", response.status);
    }
    throw new Error("Request retry budget exhausted");
  }

  async provisionTenant(input: TenantRequest): Promise<{ user_id: string; key_id: string; plaintext_key: string }> {
    const user = await this.request<{ user_id: string }>("/auth/user/create", "POST", {
      email: input.email,
      password: input.password,
      name: input.name,
      idempotency_key: input.idempotency_key
    });
    const created = accountKeyCreateResponse.parse(await this.request<unknown>("/account/keys/create", "POST", {
      project_id: input.project_id,
      name: `${input.name} developer tools`,
      scopes: input.scopes,
      idempotency_key: input.idempotency_key
    }));
    return { user_id: user.user_id, key_id: created.key_id, plaintext_key: created.key_secret };
  }

  async rotateAndRevokeTemporaryKey(input: { project_id?: string; scopes: string[]; idempotency_key: string }): Promise<void> {
    const temporary = await this.request<{ id: string }>("/account/keys/create", "POST", input);
    await this.request(`/account/keys/rotate/${temporary.id}`, "POST", { grace_hours: 1, idempotency_key: `${input.idempotency_key}-rotate` });
    await this.request(`/account/keys/revoke/${temporary.id}`, "DELETE");
  }
}

export function decideRelease(build: BuildEvent, release: ReleaseOperation): "publish" | "rollback" {
  return build.status === "passed" && build.build_id === release.build_id && release.action === "publish" ? "publish" : "rollback";
}

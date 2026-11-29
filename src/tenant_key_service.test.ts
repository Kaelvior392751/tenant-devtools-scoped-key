import test from "node:test";
import assert from "node:assert/strict";
import { decideRelease } from "./tenant_key_service.ts";

test("publishes only a passed build attached to the requested release", () => {
  assert.equal(decideRelease({ build_id: "b1", status: "passed", diagnostics: [] }, { release_id: "r1", action: "publish", build_id: "b1" }), "publish");
  assert.equal(decideRelease({ build_id: "b2", status: "failed", diagnostics: ["compiler"] }, { release_id: "r2", action: "publish", build_id: "b2" }), "rollback");
});

import { describe, expect, it } from "vitest";
import { allowed, bearer, personOf } from "./phone";
const id = "3f0c1f6e-0a4b-4c1e-9a53-1c2d3e4f5a6b", jwt = (o: object) => `aaa.${Buffer.from(JSON.stringify(o)).toString("base64url")}.ccc`;
describe("what the phone app may ask for", () => {
  it("lets through signing in, reading and the database's own actions", () => {
    expect(allowed("POST", "auth/v1/token")).toBe("token"); expect(allowed("POST", `auth/v1/factors/${id}/verify`)).toBe("code"); expect(allowed("GET", "rest/v1/leads")).toBe("data"); expect(allowed("POST", "rest/v1/rpc/create_lead")).toBe("action");
  });
  it("refuses everything else", () => {
    for (const [m, p] of [["POST", "auth/v1/signup"], ["PUT", "auth/v1/user"], ["GET", "auth/v1/admin/users"], ["POST", "auth/v1/factors"], ["POST", "rest/v1/leads"], ["DELETE", "rest/v1/leads"], ["GET", "rest/v1/"], ["GET", "rest/v1/rpc/create_lead"], ["GET", "storage/v1/object/x"], ["POST", "rest/v1/rpc/../leads"], ["GET", "rest/v1/a%2fb"]] as const) expect(allowed(m, p), `${m} ${p}`).toBeNull();
  });
  it("reads only a well-formed token", () => {
    expect(bearer(`Bearer ${jwt({ sub: id })}`)).toBe(jwt({ sub: id })); for (const h of [null, "", "Bearer app", "Basic a.b.c", "Bearer a.b.c d"]) expect(bearer(h)).toBeNull();
    expect(personOf(jwt({ sub: id }))).toBe(id); expect(personOf(jwt({ role: "anon" }))).toBeNull(); expect(personOf("a.b.c")).toBeNull();
  });
});

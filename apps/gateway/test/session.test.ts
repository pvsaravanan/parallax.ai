import { beforeAll, describe, expect, it } from "vitest";
import { bearerToken, hashPassword, signSession, verifyPassword, verifySession } from "@parallax/shared/server";

beforeAll(() => {
  process.env.JWT_SECRET = "test-secret-test-secret-test-secret";
});

const claims = { sub: "usr_1", email: "a@b.co", name: "A", guest: false, tier: "free" as const };

describe("session tokens", () => {
  it("round-trips claims", () => {
    expect(verifySession(signSession(claims))).toMatchObject(claims);
  });

  it("rejects a tampered payload", () => {
    const [h, , s] = signSession(claims).split(".");
    const forged = Buffer.from(JSON.stringify({ ...claims, tier: "enterprise", exp: 9e9 })).toString("base64url");
    expect(verifySession(`${h}.${forged}.${s}`)).toBeNull();
  });

  it("rejects expired tokens", () => {
    expect(verifySession(signSession(claims, -1))).toBeNull();
  });

  it("rejects tokens signed with another secret", () => {
    const token = signSession(claims);
    process.env.JWT_SECRET = "another-secret-another-secret-xx";
    expect(verifySession(token)).toBeNull();
    process.env.JWT_SECRET = "test-secret-test-secret-test-secret";
  });

  it("parses bearer headers", () => {
    expect(bearerToken("Bearer abc")).toBe("abc");
    expect(bearerToken("bearer  prlx_x ")).toBe("prlx_x");
    expect(bearerToken("Basic abc")).toBeNull();
    expect(bearerToken(undefined)).toBeNull();
  });
});

describe("passwords", () => {
  it("verifies the right password only", async () => {
    const stored = await hashPassword("correct horse");
    expect(await verifyPassword("correct horse", stored)).toBe(true);
    expect(await verifyPassword("wrong", stored)).toBe(false);
    expect(await verifyPassword("x", "garbage")).toBe(false);
  });
});

import { describe, expect, it, vi } from "vitest";
import { extractBearerToken, isEventOwnedBy, verifyHostToken } from "./authorization.js";

describe("host authorization", () => {
  it("accepts only a well-formed bearer token", () => {
    expect(extractBearerToken("Bearer signed-token")).toBe("signed-token");
    expect(extractBearerToken("bearer signed-token")).toBeNull();
    expect(extractBearerToken("Bearer token extra")).toBeNull();
    expect(extractBearerToken(undefined)).toBeNull();
  });

  it("verifies the token before returning a host identity", async () => {
    const verify = vi.fn(async (token: string) => ({ uid: token === "valid" ? "host-1" : "" }));

    await expect(verifyHostToken("Bearer valid", verify)).resolves.toBe("host-1");
    await expect(verifyHostToken(undefined, verify)).rejects.toMatchObject({ status: 401 });
    await expect(verifyHostToken("Bearer invalid", verify)).rejects.toMatchObject({ status: 401 });
    expect(verify).toHaveBeenCalledTimes(2);
  });

  it("isolates event management to its owner", () => {
    expect(isEventOwnedBy("host-1", "host-1")).toBe(true);
    expect(isEventOwnedBy("host-1", "host-2")).toBe(false);
  });
});

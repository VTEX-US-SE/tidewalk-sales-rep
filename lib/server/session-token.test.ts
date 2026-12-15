import { describe, expect, it } from "vitest";
import { decodeSession, encodeSession } from "./session-token";

const data = { userId: "u-1", login: "rep", teamUnitId: "t-1", actingContractId: "c-1", exp: 2_000_000_000 };

describe("session token", () => {
  it("round-trips with the same secret", () => {
    expect(decodeSession(encodeSession(data, "s3cret"), "s3cret", 1_000)).toEqual(data);
  });
  it("rejects a tampered payload or another secret", () => {
    const token = encodeSession(data, "s3cret");
    const forged = Buffer.from(JSON.stringify({ ...data, actingContractId: "c-9" })).toString("base64url") + "." + token.split(".")[1];
    expect(decodeSession(forged, "s3cret", 1_000)).toBeNull();
    expect(decodeSession(token, "other", 1_000)).toBeNull();
  });
  it("rejects an expired session", () => {
    expect(decodeSession(encodeSession({ ...data, exp: 10 }, "s3cret"), "s3cret", 11)).toBeNull();
  });
});

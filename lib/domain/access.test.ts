import { describe, expect, it } from "vitest";
import { demoConfig, isDemoLogin, isManagerLogin, parseLoginList, safeEqual } from "./access";

describe("manager logins", () => {
  it("parses a comma list, trimmed and case-insensitive", () => {
    const list = parseLoginList(" Rep.One , rep.two,,rep.one ");
    expect(list).toEqual(["rep.one", "rep.two"]);
    expect(isManagerLogin("REP.TWO", list)).toBe(true);
    expect(isManagerLogin("rep.three", list)).toBe(false);
  });
  it("is off when unset", () => {
    expect(parseLoginList(undefined)).toEqual([]);
    expect(isManagerLogin("rep.one", parseLoginList(""))).toBe(false);
  });
});

describe("demo sign-in", () => {
  it("is off unless both env vars are set", () => {
    expect(demoConfig({})).toBeNull();
    expect(demoConfig({ DEMO_REP_LOGIN: "demo.rep" })).toBeNull();
    expect(demoConfig({ DEMO_PASSCODE: "x" })).toBeNull();
    expect(demoConfig({ DEMO_REP_LOGIN: " ", DEMO_PASSCODE: "x" })).toBeNull();
    expect(isDemoLogin(null, "demo.rep", "x")).toBe(false);
  });
  it("accepts only the exact passcode for the demo login", () => {
    const cfg = demoConfig({ DEMO_REP_LOGIN: "demo.rep", DEMO_PASSCODE: "open-sesame" });
    expect(isDemoLogin(cfg, "Demo.Rep", "open-sesame")).toBe(true);
    expect(isDemoLogin(cfg, "demo.rep", "open-sesame ")).toBe(false);
    expect(isDemoLogin(cfg, "demo.rep", "wrong")).toBe(false);
    expect(isDemoLogin(cfg, "other.rep", "open-sesame")).toBe(false);
  });
  it("compares strings of different lengths without throwing", () => {
    expect(safeEqual("a", "abc")).toBe(false);
    expect(safeEqual("abc", "abc")).toBe(true);
  });
});

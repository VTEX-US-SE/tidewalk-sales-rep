import { describe, expect, it } from "vitest";
import { cleanDescription, sortSizes } from "./catalog";

describe("cleanDescription", () => {
  it("removes the 'Buy online at' sentence and the empty paragraph it leaves", () => {
    expect(cleanDescription("<p>Soft strap.</p><p> Buy online at www.shop.example.com, the official store, and more.</p>")).toBe("<p>Soft strap.</p>");
    expect(cleanDescription("Comfy slide. Buy online at the store. Ships fast.")).toBe("Comfy slide. Ships fast.");
  });
});

describe("sortSizes", () => {
  it("orders kids, youth, adult and letter sizes", () => {
    expect(sortSizes(["US W 10.5-11 / M 9.5-10", "US 2Y-2.5Y", "US W 5.5-6 / M 4.5-5", "US 10C-10.5C", "L", "XS"])).toEqual([
      "US 10C-10.5C", "US 2Y-2.5Y", "US W 5.5-6 / M 4.5-5", "US W 10.5-11 / M 9.5-10", "XS", "L",
    ]);
  });
});

import { describe, expect, it } from "vitest";
import { parseCompareIds } from "./compare";

describe("parseCompareIds", () => {
  it("accepts repeated or comma-separated ids, de-duplicated, at most four", () => {
    expect(parseCompareIds(["3", "1", "3"])).toEqual([3, 1]);
    expect(parseCompareIds("1,2, 5,9,12")).toEqual([1, 2, 5, 9]);
  });
  it("ignores junk", () => {
    expect(parseCompareIds(["x", "-1", "2.5", "0", "7"])).toEqual([7]);
    expect(parseCompareIds(undefined)).toEqual([]);
  });
});

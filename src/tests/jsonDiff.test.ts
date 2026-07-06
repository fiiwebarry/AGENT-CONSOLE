import { describe, expect, it } from "vitest";

import { diffJson } from "@/lib/jsonDiff";

describe("diffJson", () => {
  it("detects added and changed keys", () => {
    const before = { a: 1, b: { c: 2 } };
    const after = { a: 1, b: { c: 3 }, d: true };

    const diff = diffJson(before, after);

    expect(diff).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: "$.b.c", kind: "changed" }),
        expect.objectContaining({ path: "$.d", kind: "added" })
      ])
    );
  });

  it("detects removed array entries", () => {
    const before = { arr: ["x", "y"] };
    const after = { arr: ["x"] };

    const diff = diffJson(before, after);

    expect(diff).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "$.arr[1]", kind: "removed" })])
    );
  });

  it("returns empty diff for identical payloads", () => {
    const payload = { hello: "world", n: [1, 2, 3] };
    expect(diffJson(payload, payload)).toEqual([]);
  });
});

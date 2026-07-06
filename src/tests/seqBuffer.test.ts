import { describe, expect, it } from "vitest";

import { SeqBuffer } from "@/lib/seqBuffer";
import type { ServerMessage } from "@/lib/protocol";

function token(seq: number, text: string): ServerMessage {
  return {
    type: "TOKEN",
    seq,
    stream_id: "s1",
    text
  };
}

describe("SeqBuffer", () => {
  it("returns contiguous messages in order", () => {
    const buffer = new SeqBuffer();

    expect(buffer.ingest(token(1, "a")).map((m) => m.seq)).toEqual([1]);
    expect(buffer.ingest(token(2, "b")).map((m) => m.seq)).toEqual([2]);
    expect(buffer.getLastProcessed()).toBe(2);
  });

  it("buffers out-of-order and flushes when gap fills", () => {
    const buffer = new SeqBuffer();

    expect(buffer.ingest(token(2, "b"))).toEqual([]);
    const flushed = buffer.ingest(token(1, "a"));
    expect(flushed.map((m) => m.seq)).toEqual([1, 2]);
    expect(buffer.getLastProcessed()).toBe(2);
  });

  it("deduplicates repeated sequence values", () => {
    const buffer = new SeqBuffer();

    expect(buffer.ingest(token(1, "a")).map((m) => m.seq)).toEqual([1]);
    expect(buffer.ingest(token(1, "again"))).toEqual([]);
    expect(buffer.getLastProcessed()).toBe(1);
  });

  it("handles fully reversed small window", () => {
    const buffer = new SeqBuffer();

    expect(buffer.ingest(token(5, "e"))).toEqual([]);
    expect(buffer.ingest(token(4, "d"))).toEqual([]);
    expect(buffer.ingest(token(3, "c"))).toEqual([]);
    expect(buffer.ingest(token(2, "b"))).toEqual([]);
    const flushed = buffer.ingest(token(1, "a"));

    expect(flushed.map((m) => m.seq)).toEqual([1, 2, 3, 4, 5]);
    expect(buffer.getLastProcessed()).toBe(5);
  });
});

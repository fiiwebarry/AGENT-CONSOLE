import type { ServerMessage } from "@/lib/protocol";

export class SeqBuffer {
  private pending = new Map<number, ServerMessage>();

  private seen = new Set<number>();

  private lastProcessed = 0;

  public getLastProcessed(): number {
    return this.lastProcessed;
  }

  public ingest(message: ServerMessage): ServerMessage[] {
    if (this.seen.has(message.seq) || this.pending.has(message.seq)) {
      return [];
    }

    if (message.seq <= this.lastProcessed) {
      this.seen.add(message.seq);
      return [];
    }

    this.pending.set(message.seq, message);

    const ordered: ServerMessage[] = [];
    let expected = this.lastProcessed + 1;

    while (this.pending.has(expected)) {
      const next = this.pending.get(expected);
      if (!next) {
        break;
      }

      this.pending.delete(expected);
      this.seen.add(expected);
      this.lastProcessed = expected;
      ordered.push(next);
      expected += 1;
    }

    return ordered;
  }

  public reset(lastProcessed = 0): void {
    this.pending.clear();
    this.seen.clear();
    this.lastProcessed = lastProcessed;
  }
}

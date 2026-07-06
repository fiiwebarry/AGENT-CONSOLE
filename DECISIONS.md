# Decisions

## 1) Seq Ordering and Deduplication

I used a `Map<number, ServerMessage>` pending buffer plus a `Set<number>` of seen sequence numbers (`src/lib/seqBuffer.ts`).

Flow:

1. Every parsed server message is ingested into the buffer by `seq`.
2. Duplicates (`seen` or already pending) are dropped.
3. The reducer only receives contiguous messages from `lastProcessed + 1` onward.
4. On reconnect, client sends `RESUME` with `lastFullyProcessedSeq` from store, and replayed events pass through the same buffer.

Why this structure:

- `Map` gives O(1) insert/lookup for sparse out-of-order windows.
- Flush is O(k) for contiguous run length.
- It keeps protocol concerns independent from rendering concerns.

## 2) Preventing Layout Shift During Tool Interruptions

I model each stream as an ordered sequence of render segments:

- text segment
- tool segment
- trailing text segment

On `TOOL_CALL`, the active text segment is finalized implicitly by inserting the tool card segment and creating a new empty text segment after it. Later tokens append only to that trailing segment. This prevents reflow of previously rendered text and makes tool interruptions stable even with rapid sequential calls.

## 3) Reconnection and State Recovery

`src/lib/wsClient.ts` handles lifecycle and recovery:

- Detect close/error and mark UI as reconnecting immediately.
- Retry with exponential backoff: 500ms, 1s, 2s, 4s, capped at 10s.
- On reconnect open, send `RESUME` as first message with `lastFullyProcessedSeq`.
- Then flush queued client messages.

Consumed vs received distinction:

- Received: raw frame arrival at socket.
- Consumed: message is in-order, reduced into app state, and `markProcessedSeq` is updated.

`RESUME` uses consumed sequence, not merely received sequence, to avoid skipping events that never reached the UI.

## 4) Scaling to 50 Concurrent Streams

If this became an operations dashboard:

- Partition store by stream and use memoized selectors per stream panel.
- Virtualize chat stream lists and timeline rows aggressively.
- Move sequence ordering and protocol parsing to a Web Worker to reduce main-thread pressure.
- Add bounded retention windows + archival strategy for historical events.
- Use binary framing (if protocol allowed) for lower parse overhead.

## 5) Handling 100x Longer Responses

For long-form generation:

- Persist token groups instead of full per-token strings in timeline.
- Introduce chunked text storage with windowed rendering (virtual text blocks).
- Add transcript pagination/loading by stream segment boundaries.
- Offload expensive diff/serialization work to worker threads.
- Add backpressure indicators and optional user-controlled render throttling for very high token rates.

## 6) Protocol Failure Modes Noted

A race exists around `TOOL_ACK` timeout behavior:

- Server may time out and send `TOOL_RESULT` anyway.
- Client reconnect/replay can deliver `TOOL_CALL`/`TOOL_RESULT` in combinations that make late ACKs ambiguous.

Mitigation used here:

- ACK is sent immediately when ordered `TOOL_CALL` is consumed.
- Tool cards are idempotent by `call_id`, so duplicate replays do not duplicate cards.

Potential future hardening:

- Include optional ack timestamp/client instance IDs for observability (if protocol evolves).

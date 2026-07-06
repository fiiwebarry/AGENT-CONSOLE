# Agent Console

A Next.js 14 (App Router) realtime client for the provided mock agent backend. The app is built around a protocol-first architecture: messages are parsed into strict discriminated unions, ordered through a sequence buffer, and only then reduced into UI state so chaos-mode transport issues do not corrupt rendering. Chat streaming, tool-call interruptions, live trace timeline, context snapshot history, and reconnection recovery are all driven by the same ordered event pipeline.

## Architecture Summary

- `src/lib/protocol.ts`: strict protocol parsing and message typing.
- `src/lib/seqBuffer.ts`: out-of-order buffering + deduplication by `seq`.
- `src/lib/wsClient.ts`: WebSocket lifecycle, heartbeat handling, reconnect backoff, `RESUME`-first recovery.
- `src/state/appStore.ts`: centralized event reducer for chat, timeline, and context state.
- `src/components/*`: rendering surfaces for chat, timeline, and context inspector.

## WebSocket State Machine

```mermaid
stateDiagram-v2
    [*] --> connecting
    connecting --> connected: socket open
    connected --> streaming: TOKEN/TOOL_CALL events
    streaming --> tool_call_pending: TOOL_CALL
    tool_call_pending --> streaming: TOOL_RESULT
    connected --> reconnecting: close/error
    streaming --> reconnecting: close/error mid-stream
    tool_call_pending --> reconnecting: close/error mid-tool
    reconnecting --> resuming: socket open
    resuming --> connected: send RESUME(last_seq) first
    connected --> closed: destroy/unmount
    reconnecting --> closed: destroy/unmount
```

## Run Instructions

1. Start backend (normal mode):

```bash
cd agent-server
docker build -t agent-server .
docker run -p 4747:4747 agent-server
```

2. Start frontend:

```bash
npm install
npm run dev
```

3. Open `http://localhost:3000`.

4. Build + production run:

```bash
npm run build
npm run start
```

5. Chaos mode backend:

```bash
docker run -p 4747:4747 agent-server --mode chaos
```

The client defaults to `ws://localhost:4747/ws`. Override with `NEXT_PUBLIC_AGENT_WS_URL` if needed.

## Requirement Mapping

- Incremental token render: stream text segments update token-by-token.
- Tool call interruption: tool card insertion freezes previous text segment; resume appends to trailing segment.
- Tool ack SLA: `TOOL_ACK` sent immediately upon ordered `TOOL_CALL` processing.
- Live trace timeline: grouped TOKEN rows, filter/search, event-to-chat linking and chat-to-timeline jump for tool cards.
- Context inspector: snapshot history per `context_id`, diff metadata, tree view with lazy expansion.
- Reconnection recovery: exponential backoff (`500ms -> 1s -> 2s -> 4s ... cap 10s`), `RESUME` first on reconnect, seq dedupe + ordering.

## Screenshots

Add screenshots in this section before submission:

- Streamed response with tool call interruption.
- Trace timeline panel view.
- Context inspector showing a diff.

## Chaos Recording

Add your recording link here before submission:

- Recording URL: `<replace-with-loom-or-youtube-link>`

## Tests

```bash
npm run test
```

Included tests cover sequence reordering/dedup and JSON diff edge cases.
# AGENT-CONSOLE

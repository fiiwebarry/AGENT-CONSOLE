"use client";

import { create } from "zustand";

import { diffJson, toDiffPathSet } from "@/lib/jsonDiff";
import type {
  ClientMessage,
  ContextSnapshotMessage,
  ErrorMessage,
  PingMessage,
  ServerMessage,
  StreamEndMessage,
  TokenMessage,
  ToolCallMessage,
  ToolResultMessage,
  UserMessage
} from "@/lib/protocol";
import type {
  AppState,
  ConnectionStatus,
  StreamItem,
  StreamSegment,
  TextSegment,
  TraceEventKind,
  TraceEventRow,
  TraceRow,
  TraceTokenGroupRow
} from "@/state/types";

interface AppActions {
  setConnectionStatus: (status: ConnectionStatus) => void;
  setReconnectAttempt: (attempt: number) => void;
  markProcessedSeq: (seq: number) => void;
  enqueueOutgoing: (message: ClientMessage) => void;
  clearOutgoingQueue: () => void;
  addUserMessage: (content: string) => UserMessage;
  processServerMessage: (message: ServerMessage, receivedAt: number) => void;
  addPongTrace: (echo: string, receivedAt: number) => void;
  setHighlightedChatTarget: (targetId: string | null) => void;
  setFocusedTimelineRow: (rowId: string | null) => void;
  focusTimelineByCallId: (callId: string) => void;
  setTimelineSearch: (search: string) => void;
  toggleTimelineEventType: (eventType: TraceEventKind) => void;
  setSelectedContextId: (contextId: string) => void;
  setContextCursor: (contextId: string, cursor: number) => void;
}

export type AppStore = AppState & AppActions;

const ALL_EVENT_TYPES: TraceEventKind[] = [
  "TOKEN",
  "TOOL_CALL",
  "TOOL_RESULT",
  "CONTEXT_SNAPSHOT",
  "PING",
  "PONG",
  "ERROR",
  "STREAM_END",
  "CLIENT_SEND"
];

export const useAppStore = create<AppStore>((set, get) => ({
  connectionStatus: "idle",
  reconnectAttempt: 0,
  lastFullyProcessedSeq: 0,
  userMessages: [],
  streamOrder: [],
  streamById: {},
  toolById: {},
  contextOrder: [],
  contexts: {},
  selectedContextId: null,
  contextCursorById: {},
  traceRows: [],
  callIdToTraceRowId: {},
  highlightedChatTargetId: null,
  focusedTimelineRowId: null,
  timelineFilter: {
    eventTypes: new Set(ALL_EVENT_TYPES),
    search: ""
  },
  queuedOutgoing: [],

  setConnectionStatus: (status) => set({ connectionStatus: status }),
  setReconnectAttempt: (attempt) => set({ reconnectAttempt: attempt }),
  markProcessedSeq: (seq) => set({ lastFullyProcessedSeq: Math.max(get().lastFullyProcessedSeq, seq) }),

  enqueueOutgoing: (message) => {
    set((state) => ({ queuedOutgoing: [...state.queuedOutgoing, message] }));
  },

  clearOutgoingQueue: () => set({ queuedOutgoing: [] }),

  addUserMessage: (content) => {
    const message: UserMessage = { type: "USER_MESSAGE", content };
    const id = `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const createdAt = Date.now();

    set((state) => {
      const traceRow: TraceEventRow = {
        rowType: "EVENT",
        id: `trace-client-${createdAt}-${state.traceRows.length}`,
        eventType: "CLIENT_SEND",
        content: `USER_MESSAGE: ${content}`,
        createdAt
      };

      return {
        userMessages: [...state.userMessages, { id, content, createdAt }],
        traceRows: [...state.traceRows, traceRow]
      };
    });

    return message;
  },

  processServerMessage: (message, receivedAt) => {
    const targetId = upsertChatState(message, receivedAt, set, get);
    addTraceRow(message, receivedAt, targetId, set, get);
  },

  addPongTrace: (echo, receivedAt) => {
    set((state) => {
      const row: TraceEventRow = {
        rowType: "EVENT",
        id: `trace-pong-${receivedAt}-${state.traceRows.length}`,
        eventType: "PONG",
        content: `echo=${echo.length > 0 ? echo : "<empty>"}`,
        createdAt: receivedAt
      };

      return { traceRows: [...state.traceRows, row] };
    });
  },

  setHighlightedChatTarget: (targetId) => set({ highlightedChatTargetId: targetId }),
  setFocusedTimelineRow: (rowId) => set({ focusedTimelineRowId: rowId }),

  focusTimelineByCallId: (callId) => {
    const rowId = get().callIdToTraceRowId[callId];
    if (rowId) {
      set({ focusedTimelineRowId: rowId });
    }
  },

  setTimelineSearch: (search) => {
    set((state) => ({
      timelineFilter: {
        ...state.timelineFilter,
        search
      }
    }));
  },

  toggleTimelineEventType: (eventType) => {
    set((state) => {
      const next = new Set(state.timelineFilter.eventTypes);
      if (next.has(eventType)) {
        next.delete(eventType);
      } else {
        next.add(eventType);
      }

      return {
        timelineFilter: {
          ...state.timelineFilter,
          eventTypes: next
        }
      };
    });
  },

  setSelectedContextId: (contextId) => {
    set({ selectedContextId: contextId });
  },

  setContextCursor: (contextId, cursor) => {
    set((state) => ({
      contextCursorById: {
        ...state.contextCursorById,
        [contextId]: cursor
      }
    }));
  }
}));

function upsertChatState(
  message: ServerMessage,
  receivedAt: number,
  setStore: (updater: (state: AppStore) => Partial<AppStore>) => void,
  getStore: () => AppStore
): string | undefined {
  let targetId: string | undefined;

  setStore((state) => {
    const nextStreamById = { ...state.streamById };
    const nextToolById = { ...state.toolById };
    const nextStreamOrder = [...state.streamOrder];
    const nextContexts = { ...state.contexts };
    const nextContextOrder = [...state.contextOrder];
    const nextContextCursorById = { ...state.contextCursorById };
    let nextSelectedContextId = state.selectedContextId;

    if (message.type === "TOKEN") {
      const stream = ensureStream(nextStreamById, nextStreamOrder, message.stream_id, receivedAt);
      const textSegment = ensureTrailingTextSegment(stream);
      textSegment.text += message.text;
      targetId = `segment-${textSegment.id}`;
    }

    if (message.type === "TOOL_CALL") {
      const stream = ensureStream(nextStreamById, nextStreamOrder, message.stream_id, receivedAt);

      if (!nextToolById[message.call_id]) {
        const toolSegment = { kind: "tool", id: `tool-seg-${message.call_id}`, callId: message.call_id } as const;
        stream.segments.push(toolSegment);
        stream.segments.push({
          kind: "text",
          id: `seg-${message.stream_id}-${stream.segments.length}`,
          text: ""
        });

        nextToolById[message.call_id] = {
          callId: message.call_id,
          streamId: message.stream_id,
          toolName: message.tool_name,
          args: message.args,
          status: "waiting",
          createdAt: receivedAt
        };
      }

      targetId = `tool-${message.call_id}`;
    }

    if (message.type === "TOOL_RESULT") {
      const existing = nextToolById[message.call_id];
      if (existing) {
        nextToolById[message.call_id] = {
          ...existing,
          status: "done",
          result: message.result
        };
      }
      targetId = `tool-${message.call_id}`;
    }

    if (message.type === "STREAM_END") {
      const stream = nextStreamById[message.stream_id];
      if (stream) {
        stream.ended = true;
      }
    }

    if (message.type === "CONTEXT_SNAPSHOT") {
      const previousTrack = nextContexts[message.context_id];
      const previousSnapshot = previousTrack?.snapshots[previousTrack.snapshots.length - 1];
      const diffFromPrevious = previousSnapshot ? diffJson(previousSnapshot.data, message.data) : [];

      const snapshot = {
        seq: message.seq,
        contextId: message.context_id,
        data: message.data,
        receivedAt,
        diffFromPrevious,
        diffMap: toDiffPathSet(diffFromPrevious)
      };

      if (!previousTrack) {
        nextContexts[message.context_id] = { contextId: message.context_id, snapshots: [snapshot] };
        nextContextOrder.push(message.context_id);
        nextContextCursorById[message.context_id] = 0;
      } else {
        nextContexts[message.context_id] = {
          ...previousTrack,
          snapshots: [...previousTrack.snapshots, snapshot]
        };
        nextContextCursorById[message.context_id] = nextContexts[message.context_id].snapshots.length - 1;
      }

      if (!nextSelectedContextId) {
        nextSelectedContextId = message.context_id;
      }
    }

    return {
      streamById: nextStreamById,
      toolById: nextToolById,
      streamOrder: nextStreamOrder,
      contexts: nextContexts,
      contextOrder: nextContextOrder,
      contextCursorById: nextContextCursorById,
      selectedContextId: nextSelectedContextId
    };
  });

  return targetId;
}

function addTraceRow(
  message: ServerMessage,
  receivedAt: number,
  targetId: string | undefined,
  setStore: (updater: (state: AppStore) => Partial<AppStore>) => void,
  getStore: () => AppStore
): void {
  setStore((state) => {
    const nextRows = [...state.traceRows];
    const nextCallIndex = { ...state.callIdToTraceRowId };

    if (message.type === "TOKEN") {
      const lastRow = nextRows[nextRows.length - 1];
      if (lastRow && lastRow.rowType === "TOKEN_GROUP" && lastRow.streamId === message.stream_id) {
        const updated: TraceTokenGroupRow = {
          ...lastRow,
          count: lastRow.count + 1,
          text: `${lastRow.text}${message.text}`,
          endedAt: receivedAt,
          seqEnd: message.seq,
          targetId: targetId ?? lastRow.targetId
        };
        nextRows[nextRows.length - 1] = updated;
      } else {
        const row: TraceTokenGroupRow = {
          rowType: "TOKEN_GROUP",
          id: `trace-token-group-${message.stream_id}-${message.seq}`,
          eventType: "TOKEN",
          streamId: message.stream_id,
          count: 1,
          text: message.text,
          startedAt: receivedAt,
          endedAt: receivedAt,
          seqStart: message.seq,
          seqEnd: message.seq,
          targetId: targetId ?? `stream-${message.stream_id}`
        };
        nextRows.push(row);
      }

      return { traceRows: nextRows };
    }

    const eventRow = createEventRow(message, receivedAt, targetId, getStore);

    if (message.type === "TOOL_RESULT") {
      eventRow.linkedRowId = nextCallIndex[message.call_id];
    }

    if (message.type === "TOOL_CALL") {
      nextCallIndex[message.call_id] = eventRow.id;
    }

    nextRows.push(eventRow);

    return {
      traceRows: nextRows,
      callIdToTraceRowId: nextCallIndex
    };
  });
}

function createEventRow(
  message: Exclude<ServerMessage, TokenMessage>,
  receivedAt: number,
  targetId: string | undefined,
  getStore: () => AppStore
): TraceEventRow {
  if (message.type === "TOOL_CALL") {
    return {
      rowType: "EVENT",
      id: `trace-${message.seq}`,
      eventType: message.type,
      seq: message.seq,
      streamId: message.stream_id,
      callId: message.call_id,
      content: `${message.tool_name}(${JSON.stringify(message.args)})`,
      createdAt: receivedAt,
      targetId
    };
  }

  if (message.type === "TOOL_RESULT") {
    return {
      rowType: "EVENT",
      id: `trace-${message.seq}`,
      eventType: message.type,
      seq: message.seq,
      streamId: message.stream_id,
      callId: message.call_id,
      content: JSON.stringify(message.result),
      createdAt: receivedAt,
      targetId
    };
  }

  if (message.type === "CONTEXT_SNAPSHOT") {
    const context = getStore().contexts[message.context_id];
    const count = context?.snapshots.length ?? 0;

    return {
      rowType: "EVENT",
      id: `trace-${message.seq}`,
      eventType: message.type,
      seq: message.seq,
      contextId: message.context_id,
      content: `snapshot #${count + 1}`,
      createdAt: receivedAt
    };
  }

  if (message.type === "PING") {
    return {
      rowType: "EVENT",
      id: `trace-${message.seq}`,
      eventType: message.type,
      seq: message.seq,
      content: `challenge=${message.challenge.length > 0 ? message.challenge : "<empty>"}`,
      createdAt: receivedAt
    };
  }

  if (message.type === "STREAM_END") {
    return {
      rowType: "EVENT",
      id: `trace-${message.seq}`,
      eventType: message.type,
      seq: message.seq,
      streamId: message.stream_id,
      content: `stream ${message.stream_id} ended`,
      createdAt: receivedAt,
      targetId: `stream-${message.stream_id}`
    };
  }

  return {
    rowType: "EVENT",
    id: `trace-${message.seq}`,
    eventType: (message as ErrorMessage | PingMessage | StreamEndMessage).type,
    seq: message.seq,
    content: `${(message as ErrorMessage).code ?? ""} ${(message as ErrorMessage).message ?? ""}`.trim(),
    createdAt: receivedAt
  };
}

function ensureStream(
  streamById: Record<string, StreamItem>,
  streamOrder: string[],
  streamId: string,
  createdAt: number
): StreamItem {
  const existing = streamById[streamId];
  if (existing) {
    return existing;
  }

  const stream: StreamItem = {
    streamId,
    createdAt,
    ended: false,
    segments: [
      {
        kind: "text",
        id: `seg-${streamId}-0`,
        text: ""
      }
    ]
  };

  streamById[streamId] = stream;
  streamOrder.push(streamId);
  return stream;
}

function ensureTrailingTextSegment(stream: StreamItem): TextSegment {
  const lastSegment = stream.segments[stream.segments.length - 1];

  if (lastSegment && lastSegment.kind === "text") {
    return lastSegment;
  }

  const newSegment: StreamSegment = {
    kind: "text",
    id: `seg-${stream.streamId}-${stream.segments.length}`,
    text: ""
  };

  stream.segments.push(newSegment);
  return newSegment;
}

import type { DiffEntry, DiffKind } from "@/lib/jsonDiff";
import type { ClientMessage, ServerMessageType } from "@/lib/protocol";

export type ConnectionStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "resuming"
  | "closed";

export interface UserMessageItem {
  id: string;
  content: string;
  createdAt: number;
}

export interface TextSegment {
  kind: "text";
  id: string;
  text: string;
}

export interface ToolSegment {
  kind: "tool";
  id: string;
  callId: string;
}

export type StreamSegment = TextSegment | ToolSegment;

export interface StreamItem {
  streamId: string;
  createdAt: number;
  segments: StreamSegment[];
  ended: boolean;
}

export interface ToolCard {
  callId: string;
  streamId: string;
  toolName: string;
  args: Record<string, unknown>;
  status: "waiting" | "done";
  result?: Record<string, unknown>;
  createdAt: number;
}

export interface ContextSnapshotRecord {
  seq: number;
  contextId: string;
  data: unknown;
  receivedAt: number;
  diffFromPrevious: DiffEntry[];
  diffMap: Map<string, DiffKind>;
}

export interface ContextTrack {
  contextId: string;
  snapshots: ContextSnapshotRecord[];
}

export type TraceEventKind = ServerMessageType | "PONG" | "CLIENT_SEND";

export interface TraceTokenGroupRow {
  rowType: "TOKEN_GROUP";
  id: string;
  eventType: "TOKEN";
  streamId: string;
  count: number;
  text: string;
  startedAt: number;
  endedAt: number;
  seqStart: number;
  seqEnd: number;
  targetId: string;
}

export interface TraceEventRow {
  rowType: "EVENT";
  id: string;
  eventType: Exclude<TraceEventKind, "TOKEN">;
  seq?: number;
  streamId?: string;
  callId?: string;
  contextId?: string;
  content: string;
  createdAt: number;
  targetId?: string;
  linkedRowId?: string;
}

export type TraceRow = TraceTokenGroupRow | TraceEventRow;

export interface TimelineFilter {
  eventTypes: Set<TraceEventKind>;
  search: string;
}

export interface AppState {
  connectionStatus: ConnectionStatus;
  reconnectAttempt: number;
  lastFullyProcessedSeq: number;
  userMessages: UserMessageItem[];
  streamOrder: string[];
  streamById: Record<string, StreamItem>;
  toolById: Record<string, ToolCard>;
  contextOrder: string[];
  contexts: Record<string, ContextTrack>;
  selectedContextId: string | null;
  contextCursorById: Record<string, number>;
  traceRows: TraceRow[];
  callIdToTraceRowId: Record<string, string>;
  highlightedChatTargetId: string | null;
  focusedTimelineRowId: string | null;
  timelineFilter: TimelineFilter;
  queuedOutgoing: ClientMessage[];
}

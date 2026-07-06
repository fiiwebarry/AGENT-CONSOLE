export type ServerMessage =
  | TokenMessage
  | ToolCallMessage
  | ToolResultMessage
  | ContextSnapshotMessage
  | PingMessage
  | StreamEndMessage
  | ErrorMessage;

export type ServerMessageType = ServerMessage["type"];

export interface BaseServerMessage {
  type: string;
  seq: number;
}

export interface TokenMessage extends BaseServerMessage {
  type: "TOKEN";
  text: string;
  stream_id: string;
}

export interface ToolCallMessage extends BaseServerMessage {
  type: "TOOL_CALL";
  call_id: string;
  tool_name: string;
  args: Record<string, unknown>;
  stream_id: string;
}

export interface ToolResultMessage extends BaseServerMessage {
  type: "TOOL_RESULT";
  call_id: string;
  result: Record<string, unknown>;
  stream_id: string;
}

export interface ContextSnapshotMessage extends BaseServerMessage {
  type: "CONTEXT_SNAPSHOT";
  context_id: string;
  data: unknown;
}

export interface PingMessage extends BaseServerMessage {
  type: "PING";
  challenge: string;
}

export interface StreamEndMessage extends BaseServerMessage {
  type: "STREAM_END";
  stream_id: string;
}

export interface ErrorMessage extends BaseServerMessage {
  type: "ERROR";
  code: string;
  message: string;
}

export type ClientMessage = UserMessage | PongMessage | ResumeMessage | ToolAckMessage;

export interface UserMessage {
  type: "USER_MESSAGE";
  content: string;
}

export interface PongMessage {
  type: "PONG";
  echo: string;
}

export interface ResumeMessage {
  type: "RESUME";
  last_seq: number;
}

export interface ToolAckMessage {
  type: "TOOL_ACK";
  call_id: string;
}

export function parseServerMessage(raw: string): ServerMessage | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed)) {
      return null;
    }

    const type = parsed.type;
    const seq = parsed.seq;
    if (typeof type !== "string" || typeof seq !== "number") {
      return null;
    }

    switch (type) {
      case "TOKEN":
        if (typeof parsed.text === "string" && typeof parsed.stream_id === "string") {
          return {
            type,
            seq,
            text: parsed.text,
            stream_id: parsed.stream_id
          };
        }
        return null;
      case "TOOL_CALL":
        if (
          typeof parsed.call_id === "string" &&
          typeof parsed.tool_name === "string" &&
          isRecord(parsed.args) &&
          typeof parsed.stream_id === "string"
        ) {
          return {
            type,
            seq,
            call_id: parsed.call_id,
            tool_name: parsed.tool_name,
            args: parsed.args,
            stream_id: parsed.stream_id
          };
        }
        return null;
      case "TOOL_RESULT":
        if (
          typeof parsed.call_id === "string" &&
          isRecord(parsed.result) &&
          typeof parsed.stream_id === "string"
        ) {
          return {
            type,
            seq,
            call_id: parsed.call_id,
            result: parsed.result,
            stream_id: parsed.stream_id
          };
        }
        return null;
      case "CONTEXT_SNAPSHOT":
        if (typeof parsed.context_id === "string") {
          return {
            type,
            seq,
            context_id: parsed.context_id,
            data: parsed.data
          };
        }
        return null;
      case "PING":
        if (typeof parsed.challenge === "string") {
          return {
            type,
            seq,
            challenge: parsed.challenge
          };
        }
        return null;
      case "STREAM_END":
        if (typeof parsed.stream_id === "string") {
          return {
            type,
            seq,
            stream_id: parsed.stream_id
          };
        }
        return null;
      case "ERROR":
        if (typeof parsed.code === "string" && typeof parsed.message === "string") {
          return {
            type,
            seq,
            code: parsed.code,
            message: parsed.message
          };
        }
        return null;
      default:
        return null;
    }
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

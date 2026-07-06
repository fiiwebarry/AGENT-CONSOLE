"use client";

import { parseServerMessage, type ClientMessage } from "@/lib/protocol";
import { SeqBuffer } from "@/lib/seqBuffer";
import { useAppStore } from "@/state/appStore";

const INITIAL_BACKOFF_MS = 500;
const MAX_BACKOFF_MS = 10_000;

export class AgentWsClient {
  private socket: WebSocket | null = null;

  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  private destroyed = false;

  private reconnectAttempt = 0;

  private connectionGeneration = 0;

  private seqBuffer = new SeqBuffer();

  private queuedOutgoing: ClientMessage[] = [];

  constructor(private readonly url: string) {}

  connect(): void {
    this.destroyed = false;
    this.openSocket();
  }

  destroy(): void {
    this.destroyed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }

    useAppStore.getState().setConnectionStatus("closed");
  }

  send(message: ClientMessage): void {
    const payload = JSON.stringify(message);
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      this.queuedOutgoing.push(message);
      useAppStore.getState().enqueueOutgoing(message as never);
      return;
    }

    this.socket.send(payload);
  }

  private openSocket(): void {
    if (this.destroyed) {
      return;
    }

    const isReconnect = this.connectionGeneration > 0;
    useAppStore.getState().setConnectionStatus(isReconnect ? "reconnecting" : "connecting");

    const socket = new WebSocket(this.url);
    this.socket = socket;
    const generation = this.connectionGeneration;

    socket.onopen = () => {
      if (this.destroyed || generation !== this.connectionGeneration) {
        socket.close();
        return;
      }

      if (isReconnect) {
        useAppStore.getState().setConnectionStatus("resuming");
        const resumeMessage: ClientMessage = {
          type: "RESUME",
          last_seq: useAppStore.getState().lastFullyProcessedSeq
        };
        socket.send(JSON.stringify(resumeMessage));
      }

      useAppStore.getState().setConnectionStatus("connected");
      useAppStore.getState().setReconnectAttempt(0);
      this.reconnectAttempt = 0;
      this.flushOutgoing();
    };

    socket.onmessage = (event) => {
      if (typeof event.data !== "string") {
        return;
      }

      const parsed = parseServerMessage(event.data);
      if (!parsed) {
        return;
      }

      if (parsed.type === "PING") {
        const pong: ClientMessage = {
          type: "PONG",
          echo: parsed.challenge
        };

        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify(pong));
          useAppStore.getState().addPongTrace(parsed.challenge, Date.now());
        }
      }

      const ordered = this.seqBuffer.ingest(parsed);
      for (const message of ordered) {
        const receivedAt = Date.now();
        useAppStore.getState().processServerMessage(message, receivedAt);

        if (message.type === "TOOL_CALL") {
          this.send({ type: "TOOL_ACK", call_id: message.call_id });
        }

        useAppStore.getState().markProcessedSeq(message.seq);
      }
    };

    socket.onerror = () => {
      useAppStore.getState().setConnectionStatus("reconnecting");
    };

    socket.onclose = () => {
      this.socket = null;

      if (this.destroyed) {
        return;
      }

      useAppStore.getState().setConnectionStatus("reconnecting");
      this.scheduleReconnect();
    };
  }

  private scheduleReconnect(): void {
    if (this.destroyed) {
      return;
    }

    this.reconnectAttempt += 1;
    useAppStore.getState().setReconnectAttempt(this.reconnectAttempt);

    const delay = Math.min(INITIAL_BACKOFF_MS * 2 ** (this.reconnectAttempt - 1), MAX_BACKOFF_MS);

    this.reconnectTimer = setTimeout(() => {
      this.connectionGeneration += 1;
      this.openSocket();
    }, delay);
  }

  private flushOutgoing(): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return;
    }

    const fromStore = useAppStore.getState().queuedOutgoing;
    const outgoing = [...fromStore, ...this.queuedOutgoing];
    this.queuedOutgoing = [];
    useAppStore.getState().clearOutgoingQueue();

    for (const message of outgoing) {
      this.socket.send(JSON.stringify(message));
    }
  }
}

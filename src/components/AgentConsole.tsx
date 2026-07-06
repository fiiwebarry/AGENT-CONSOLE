"use client";

import { useMemo, useState } from "react";

import { ChatPanel } from "@/components/ChatPanel";
import { ContextInspector } from "./ContextInspector";
import { TimelinePanel } from "@/components/TimelinePanel";
import { useAgentConnection } from "@/lib/useAgentConnection";
import { useAppStore } from "@/state/appStore";

export function AgentConsole(): JSX.Element {
  const client = useAgentConnection();
  const connectionStatus = useAppStore((state) => state.connectionStatus);
  const reconnectAttempt = useAppStore((state) => state.reconnectAttempt);

  const [showTimeline, setShowTimeline] = useState(true);
  const [showContext, setShowContext] = useState(true);

  const statusText = useMemo(() => {
    if (connectionStatus === "reconnecting") {
      return `Reconnecting (attempt ${reconnectAttempt})`;
    }
    if (connectionStatus === "resuming") {
      return "Resuming session";
    }
    return connectionStatus;
  }, [connectionStatus, reconnectAttempt]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <h1>Agent Console</h1>
          <p>Protocol-aware AI stream client for chaos mode validation</p>
        </div>
        <div className={`status-pill status-${connectionStatus}`}>
          {statusText}
        </div>
      </header>

      <div className="toolbar">
        <button type="button" onClick={() => setShowTimeline((v) => !v)}>
          {showTimeline ? "Hide" : "Show"} Timeline
        </button>
        <button type="button" onClick={() => setShowContext((v) => !v)}>
          {showContext ? "Hide" : "Show"} Context Inspector
        </button>
      </div>

      <main
        className={`grid ${showTimeline ? "with-timeline" : ""} ${showContext ? "with-context" : ""}`}
      >
        <ChatPanel client={client} />
        {showTimeline ? <TimelinePanel /> : null}
        {showContext ? <ContextInspector /> : null}
      </main>
    </div>
  );
}

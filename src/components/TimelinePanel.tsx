"use client";

import { useEffect, useMemo, useRef } from "react";

import { useAppStore } from "@/state/appStore";
import type { TraceEventKind, TraceRow } from "@/state/types";

const FILTER_TYPES: TraceEventKind[] = [
  "TOKEN",
  "TOOL_CALL",
  "TOOL_RESULT",
  "CONTEXT_SNAPSHOT",
  "PING",
  "PONG",
  "ERROR",
  "STREAM_END",
  "CLIENT_SEND",
];

export function TimelinePanel(): JSX.Element {
  const traceRows = useAppStore((state) => state.traceRows);
  const filter = useAppStore((state) => state.timelineFilter);
  const highlightedChatTargetId = useAppStore(
    (state) => state.highlightedChatTargetId,
  );
  const focusedTimelineRowId = useAppStore(
    (state) => state.focusedTimelineRowId,
  );
  const toggleTimelineEventType = useAppStore(
    (state) => state.toggleTimelineEventType,
  );
  const setTimelineSearch = useAppStore((state) => state.setTimelineSearch);
  const setHighlightedChatTarget = useAppStore(
    (state) => state.setHighlightedChatTarget,
  );

  const containerRef = useRef<HTMLDivElement | null>(null);

  const filteredRows = useMemo(() => {
    const search = filter.search.trim().toLowerCase();

    return traceRows.filter((row) => {
      if (!filter.eventTypes.has(row.eventType)) {
        return false;
      }

      if (!search) {
        return true;
      }

      return rowContent(row).toLowerCase().includes(search);
    });
  }, [filter.eventTypes, filter.search, traceRows]);

  const visibleRows = useMemo(() => {
    const MAX_ROWS = 500;
    if (filteredRows.length <= MAX_ROWS) {
      return filteredRows;
    }

    return filteredRows.slice(filteredRows.length - MAX_ROWS);
  }, [filteredRows]);

  useEffect(() => {
    if (!containerRef.current) {
      return;
    }

    containerRef.current.scrollTop = containerRef.current.scrollHeight;
  }, [visibleRows.length]);

  useEffect(() => {
    if (!focusedTimelineRowId) {
      return;
    }

    const element = document.getElementById(
      `timeline-row-${focusedTimelineRowId}`,
    );
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [focusedTimelineRowId]);

  return (
    <section className="panel timeline-panel">
      <h2>Agent Trace</h2>

      <div className="filter-bar">
        <input
          type="search"
          value={filter.search}
          placeholder="Search event content"
          onChange={(event) => setTimelineSearch(event.target.value)}
        />

        <div className="filter-options">
          {FILTER_TYPES.map((eventType) => (
            <label key={eventType}>
              <input
                type="checkbox"
                checked={filter.eventTypes.has(eventType)}
                onChange={() => toggleTimelineEventType(eventType)}
              />
              {eventType}
            </label>
          ))}
        </div>
      </div>

      <div className="timeline-list" ref={containerRef}>
        {visibleRows.map((row) => {
          const isActive = focusedTimelineRowId === row.id;
          const isLinked =
            highlightedChatTargetId !== null &&
            row.targetId === highlightedChatTargetId;

          return (
            <button
              type="button"
              key={row.id}
              id={`timeline-row-${row.id}`}
              className={`timeline-row ${isActive ? "active" : ""} ${isLinked ? "linked" : ""}`}
              onClick={() => {
                if (row.targetId) {
                  setHighlightedChatTarget(row.targetId);
                  const chatNode = document.getElementById(
                    `chat-target-${row.targetId}`,
                  );
                  chatNode?.scrollIntoView({
                    behavior: "smooth",
                    block: "center",
                  });
                }
              }}
            >
              {row.rowType === "TOKEN_GROUP" ? (
                <div>
                  <strong>
                    Streamed {row.count} tokens (
                    {((row.endedAt - row.startedAt) / 1000).toFixed(2)}s)
                  </strong>
                  <div className="timeline-meta">
                    seq {row.seqStart}..{row.seqEnd} • {row.streamId}
                  </div>
                  <pre>{row.text}</pre>
                </div>
              ) : (
                <div>
                  <strong>{row.eventType}</strong>
                  <div className="timeline-meta">
                    {row.seq ? `seq ${row.seq}` : "client"}
                    {row.callId ? ` • call ${row.callId}` : ""}
                    {row.streamId ? ` • ${row.streamId}` : ""}
                    {row.linkedRowId ? ` • linked ${row.linkedRowId}` : ""}
                  </div>
                  <pre>{row.content}</pre>
                </div>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function rowContent(row: TraceRow): string {
  if (row.rowType === "TOKEN_GROUP") {
    return `${row.streamId} ${row.text} ${row.count}`;
  }

  return `${row.eventType} ${row.content} ${row.callId ?? ""} ${row.streamId ?? ""}`;
}

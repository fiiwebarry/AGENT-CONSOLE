"use client";

import { useMemo } from "react";

import { JsonTree } from "@/components/JsonTree";
import { useAppStore } from "@/state/appStore";

export function ContextInspector(): JSX.Element {
  const contextOrder = useAppStore((state) => state.contextOrder);
  const contexts = useAppStore((state) => state.contexts);
  const selectedContextId = useAppStore((state) => state.selectedContextId);
  const contextCursorById = useAppStore((state) => state.contextCursorById);
  const setSelectedContextId = useAppStore(
    (state) => state.setSelectedContextId,
  );
  const setContextCursor = useAppStore((state) => state.setContextCursor);

  const currentContext = selectedContextId ? contexts[selectedContextId] : null;
  const cursor = selectedContextId
    ? (contextCursorById[selectedContextId] ?? 0)
    : 0;
  const snapshot = currentContext?.snapshots[cursor];

  const diffSummary = useMemo(() => {
    if (!snapshot) {
      return { added: 0, removed: 0, changed: 0 };
    }

    let added = 0;
    let removed = 0;
    let changed = 0;

    for (const entry of snapshot.diffFromPrevious) {
      if (entry.kind === "added") {
        added += 1;
      } else if (entry.kind === "removed") {
        removed += 1;
      } else {
        changed += 1;
      }
    }

    return { added, removed, changed };
  }, [snapshot]);

  return (
    <section className="panel context-panel">
      <h2>Context Inspector</h2>

      {contextOrder.length === 0 ? (
        <p className="muted">No CONTEXT_SNAPSHOT received yet.</p>
      ) : null}

      {contextOrder.length > 0 ? (
        <>
          <label className="context-label" htmlFor="context-select">
            Context ID
          </label>

          <select
            id="context-select"
            value={selectedContextId ?? ""}
            onChange={(event) => setSelectedContextId(event.target.value)}
          >
            {contextOrder.map((contextId) => (
              <option key={contextId} value={contextId}>
                {contextId}
              </option>
            ))}
          </select>

          {currentContext ? (
            <div className="context-history">
              <label htmlFor="history-scrubber">History</label>
              <input
                id="history-scrubber"
                type="range"
                min={0}
                max={Math.max(currentContext.snapshots.length - 1, 0)}
                value={cursor}
                onChange={(event) =>
                  setContextCursor(
                    currentContext.contextId,
                    Number(event.target.value),
                  )
                }
              />
              <div>
                Snapshot {cursor + 1} / {currentContext.snapshots.length}
              </div>
            </div>
          ) : null}

          {snapshot ? (
            <>
              <div className="diff-summary">
                <span>Added: {diffSummary.added}</span>
                <span>Removed: {diffSummary.removed}</span>
                <span>Changed: {diffSummary.changed}</span>
              </div>

              <JsonTree
                value={snapshot.data}
                path="$"
                diffMap={snapshot.diffMap}
              />
            </>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

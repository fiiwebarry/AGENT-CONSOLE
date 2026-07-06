"use client";

import { useMemo, useState } from "react";

import type { AgentWsClient } from "@/lib/wsClient";
import { useAppStore } from "@/state/appStore";

interface ChatPanelProps {
  client: AgentWsClient;
}

export function ChatPanel({ client }: ChatPanelProps): JSX.Element {
  const [input, setInput] = useState("");

  const userMessages = useAppStore((state) => state.userMessages);
  const streamOrder = useAppStore((state) => state.streamOrder);
  const streamById = useAppStore((state) => state.streamById);
  const toolById = useAppStore((state) => state.toolById);
  const highlightedChatTargetId = useAppStore(
    (state) => state.highlightedChatTargetId,
  );
  const focusTimelineByCallId = useAppStore(
    (state) => state.focusTimelineByCallId,
  );
  const addUserMessage = useAppStore((state) => state.addUserMessage);

  const combinedOrder = useMemo(() => {
    const items: Array<
      | { kind: "user"; id: string; createdAt: number }
      | { kind: "stream"; id: string; createdAt: number }
    > = [];

    for (const userMessage of userMessages) {
      items.push({
        kind: "user",
        id: userMessage.id,
        createdAt: userMessage.createdAt,
      });
    }

    for (const streamId of streamOrder) {
      const stream = streamById[streamId];
      if (stream) {
        items.push({
          kind: "stream",
          id: streamId,
          createdAt: stream.createdAt,
        });
      }
    }

    return items.sort((a, b) => a.createdAt - b.createdAt);
  }, [streamById, streamOrder, userMessages]);

  const handleSend = (): void => {
    const content = input.trim();
    if (!content) {
      return;
    }

    const message = addUserMessage(content);
    client.send(message);
    setInput("");
  };

  return (
    <section className="panel chat-panel">
      <h2>Chat</h2>

      <div className="chat-log">
        {combinedOrder.map((entry) => {
          if (entry.kind === "user") {
            const item = userMessages.find((x) => x.id === entry.id);
            if (!item) {
              return null;
            }

            const targetId = item.id;
            return (
              <article
                key={item.id}
                id={`chat-target-${targetId}`}
                className={`bubble bubble-user ${highlightedChatTargetId === targetId ? "highlighted" : ""}`}
              >
                <div className="bubble-label">You</div>
                <p>{item.content}</p>
              </article>
            );
          }

          const stream = streamById[entry.id];
          if (!stream) {
            return null;
          }

          return (
            <article
              key={stream.streamId}
              id={`chat-target-stream-${stream.streamId}`}
              className="bubble bubble-agent"
            >
              <div className="bubble-label">Agent • {stream.streamId}</div>
              {stream.segments.map((segment) => {
                if (segment.kind === "text") {
                  const textTarget = `segment-${segment.id}`;
                  return (
                    <p
                      key={segment.id}
                      id={`chat-target-${textTarget}`}
                      className={
                        highlightedChatTargetId === textTarget
                          ? "highlighted"
                          : ""
                      }
                    >
                      {segment.text.length > 0 ? (
                        segment.text
                      ) : (
                        <span className="muted">...</span>
                      )}
                    </p>
                  );
                }

                const card = toolById[segment.callId];
                if (!card) {
                  return null;
                }

                const toolTarget = `tool-${card.callId}`;
                return (
                  <div
                    key={segment.id}
                    id={`chat-target-${toolTarget}`}
                    className={`tool-card ${highlightedChatTargetId === toolTarget ? "highlighted" : ""}`}
                    onClick={() => focusTimelineByCallId(card.callId)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        focusTimelineByCallId(card.callId);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                  >
                    <div className="tool-title">
                      {card.toolName} • {card.callId}
                    </div>
                    <pre>{JSON.stringify(card.args, null, 2)}</pre>
                    {card.status === "waiting" ? (
                      <div className="tool-waiting">
                        Waiting for tool result...
                      </div>
                    ) : (
                      <pre>{JSON.stringify(card.result, null, 2)}</pre>
                    )}
                  </div>
                );
              })}
              {stream.ended ? (
                <div className="stream-end">Stream complete</div>
              ) : null}
            </article>
          );
        })}
      </div>

      <div className="composer">
        <textarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Send a USER_MESSAGE"
          rows={3}
        />
        <button type="button" onClick={handleSend}>
          Send
        </button>
      </div>
    </section>
  );
}

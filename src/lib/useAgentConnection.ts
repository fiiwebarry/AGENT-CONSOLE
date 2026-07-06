"use client";

import { useEffect, useMemo } from "react";

import { AgentWsClient } from "@/lib/wsClient";

const WS_URL = process.env.NEXT_PUBLIC_AGENT_WS_URL ?? "ws://localhost:4747/ws";

export function useAgentConnection(): AgentWsClient {
  const client = useMemo(() => new AgentWsClient(WS_URL), []);

  useEffect(() => {
    client.connect();
    return () => {
      client.destroy();
    };
  }, [client]);

  return client;
}

"use client";

import { useMemo, useState } from "react";

import type { DiffKind } from "@/lib/jsonDiff";

interface JsonTreeProps {
  value: unknown;
  path: string;
  diffMap: Map<string, DiffKind>;
}

export function JsonTree({ value, path, diffMap }: JsonTreeProps): JSX.Element {
  return (
    <div className="json-tree">
      <TreeNode
        value={value}
        path={path}
        diffMap={diffMap}
        depth={0}
        label="root"
        defaultExpanded
      />
    </div>
  );
}

interface TreeNodeProps {
  value: unknown;
  path: string;
  diffMap: Map<string, DiffKind>;
  depth: number;
  label: string;
  defaultExpanded?: boolean;
}

function TreeNode({
  value,
  path,
  diffMap,
  depth,
  label,
  defaultExpanded = false,
}: TreeNodeProps): JSX.Element {
  const [expanded, setExpanded] = useState(defaultExpanded || depth < 1);

  const diffKind = diffMap.get(path);
  const className = diffKind ? `json-node diff-${diffKind}` : "json-node";

  const isObject = typeof value === "object" && value !== null;

  const entries = useMemo(() => {
    if (!isObject) {
      return [] as Array<[string, unknown]>;
    }

    if (Array.isArray(value)) {
      return value.map((item, index) => [String(index), item]);
    }

    return Object.entries(value as Record<string, unknown>);
  }, [isObject, value]);

  if (!isObject) {
    return (
      <div className={className}>
        <span className="json-key">{label}: </span>
        <span className="json-value">{JSON.stringify(value)}</span>
      </div>
    );
  }

  return (
    <div className={className}>
      <button
        type="button"
        className="json-toggle"
        onClick={() => setExpanded((v) => !v)}
      >
        {expanded ? "▾" : "▸"} {label}{" "}
        {Array.isArray(value) ? `[${entries.length}]` : `{${entries.length}}`}
      </button>

      {expanded ? (
        <div className="json-children">
          {entries.map(([key, childValue]) => {
            const childPath = Array.isArray(value)
              ? `${path}[${key}]`
              : `${path}.${key}`;
            return (
              <TreeNode
                key={childPath}
                value={childValue}
                path={childPath}
                diffMap={diffMap}
                depth={depth + 1}
                label={key}
              />
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

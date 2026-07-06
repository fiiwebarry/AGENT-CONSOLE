export type DiffKind = "added" | "removed" | "changed";

export interface DiffEntry {
  path: string;
  kind: DiffKind;
  before?: unknown;
  after?: unknown;
}

export function diffJson(previousValue: unknown, nextValue: unknown): DiffEntry[] {
  const result: DiffEntry[] = [];
  walkDiff(previousValue, nextValue, "$", result);
  return result;
}

function walkDiff(previousValue: unknown, nextValue: unknown, path: string, acc: DiffEntry[]): void {
  if (Object.is(previousValue, nextValue)) {
    return;
  }

  const prevIsObject = isObjectLike(previousValue);
  const nextIsObject = isObjectLike(nextValue);

  if (!prevIsObject || !nextIsObject) {
    acc.push({ path, kind: "changed", before: previousValue, after: nextValue });
    return;
  }

  if (Array.isArray(previousValue) || Array.isArray(nextValue)) {
    if (!Array.isArray(previousValue) || !Array.isArray(nextValue)) {
      acc.push({ path, kind: "changed", before: previousValue, after: nextValue });
      return;
    }

    const maxLength = Math.max(previousValue.length, nextValue.length);
    for (let index = 0; index < maxLength; index += 1) {
      const childPath = `${path}[${index}]`;
      if (index >= previousValue.length) {
        acc.push({ path: childPath, kind: "added", after: nextValue[index] });
      } else if (index >= nextValue.length) {
        acc.push({ path: childPath, kind: "removed", before: previousValue[index] });
      } else {
        walkDiff(previousValue[index], nextValue[index], childPath, acc);
      }
    }

    return;
  }

  const prevObj = previousValue as Record<string, unknown>;
  const nextObj = nextValue as Record<string, unknown>;
  const keys = new Set([...Object.keys(prevObj), ...Object.keys(nextObj)]);

  for (const key of keys) {
    const childPath = `${path}.${key}`;
    if (!(key in prevObj)) {
      acc.push({ path: childPath, kind: "added", after: nextObj[key] });
    } else if (!(key in nextObj)) {
      acc.push({ path: childPath, kind: "removed", before: prevObj[key] });
    } else {
      walkDiff(prevObj[key], nextObj[key], childPath, acc);
    }
  }
}

function isObjectLike(value: unknown): value is Record<string, unknown> | unknown[] {
  return typeof value === "object" && value !== null;
}

export function toDiffPathSet(diffEntries: DiffEntry[]): Map<string, DiffKind> {
  const map = new Map<string, DiffKind>();
  for (const entry of diffEntries) {
    map.set(entry.path, entry.kind);
  }
  return map;
}

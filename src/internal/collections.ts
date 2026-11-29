/**
 * collections.ts — Small pure array, enum-param, and delimiter-depth helpers.
 *
 * NO side effects, NO browser dependencies. 100% unit-testable in Node.
 */

/** Returns `raw` when it is present in `allowed`, otherwise `fallback`. */
export function pickAllowedValue<T extends string>(
  raw: string | null | undefined,
  allowed: readonly T[],
  fallback: T,
): T {
  return raw !== null && raw !== undefined && (allowed as readonly string[]).includes(raw)
    ? (raw as T)
    : fallback;
}

/** Deduplicates items by `getKey(item)`, preserving the first occurrence. */
export function dedupeByKey<T>(items: readonly T[], getKey: (item: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const key = getKey(item);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(item);
    }
  }
  return out;
}

/** Moves an element from `fromIndex` to `toIndex` in a shallow copy of `items`. */
export function reorderArrayItems<T>(
  items: readonly T[],
  fromIndex: number,
  toIndex: number,
): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length
  ) {
    return [...items];
  }
  const out = [...items];
  const [moved] = out.splice(fromIndex, 1);
  out.splice(toIndex, 0, moved!);
  return out;
}

/** Updates a non-negative nesting depth counter for balanced open/close delimiters. */
export function stepDelimiterDepth(
  depth: number,
  ch: string,
  openCh: string,
  closeCh: string,
): number {
  if (ch === openCh) return depth + 1;
  if (ch === closeCh) return Math.max(0, depth - 1);
  return depth;
}

/**
 * Returns the label for the first `[minThreshold, label]` band satisfied by `value >= minThreshold`,
 * or `fallback` when none match. Bands must be ordered descending by threshold.
 */
export function classifyByMinThreshold<T>(
  value: number,
  bands: readonly (readonly [minThreshold: number, label: T])[],
  fallback: T,
): T {
  for (const [minThreshold, label] of bands) {
    if (value >= minThreshold) return label;
  }
  return fallback;
}

/**
 * Parses URL search parameters from `search` using `[allowedValues, fallback]`
 * tuples keyed by query parameter name.
 */
export function parseAllowedUrlParams<
  T extends Record<string, readonly [readonly string[], string]>,
>(
  search: string,
  specs: T,
): { [K in keyof T]: T[K][0][number] } {
  const params = new URLSearchParams(search);
  const out: Record<string, string> = {};
  for (const [key, [allowed, fallback]] of Object.entries(specs)) {
    out[key] = pickAllowedValue(params.get(key), allowed, fallback);
  }
  return out as { [K in keyof T]: T[K][0][number] };
}

/** Creates a reusable `(search: string) => TResult` URL query parser from `[allowed, fallback]` specs. */
export function createAllowedUrlParser<
  TResult,
  TSpecs extends Record<string, readonly [readonly string[], string]> = Record<
    string,
    readonly [readonly string[], string]
  >,
>(specs: TSpecs): (search: string) => TResult {
  return (search: string) => parseAllowedUrlParams(search, specs) as unknown as TResult;
}

export interface PaginatedSlice<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageSize: number;
  readonly totalItems: number;
  readonly totalPages: number;
  readonly startIndex: number;
  readonly endIndex: number;
}

/**
 * Returns a clamped 1-based page slice of `items` with pagination metadata.
 */
export function paginateItems<T>(
  items: readonly T[],
  page = 1,
  pageSize = 50,
): PaginatedSlice<T> {
  const safePageSize = Number.isFinite(pageSize) && pageSize >= 1 ? Math.floor(pageSize) : 1;
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const safePage = Number.isFinite(page) ? Math.min(Math.max(1, Math.floor(page)), totalPages) : 1;
  const startIndex = (safePage - 1) * safePageSize;
  const sliced = items.slice(startIndex, startIndex + safePageSize);
  return {
    items: sliced,
    page: safePage,
    pageSize: safePageSize,
    totalItems,
    totalPages,
    startIndex,
    endIndex: startIndex + sliced.length,
  };
}

export interface UndoHistory<T> {
  readonly past: readonly T[];
  readonly present: T;
  readonly future: readonly T[];
}

/** Creates an initial immutable undo/redo history container. */
export function createUndoHistory<T>(initial: T): UndoHistory<T> {
  return { past: [], present: initial, future: [] };
}

/** Pushes a new state onto `history`, clearing `future` and capping `past` at `maxHistory`. */
export function pushUndoState<T>(
  history: UndoHistory<T>,
  next: T,
  maxHistory = 50,
): UndoHistory<T> {
  const cap = Number.isFinite(maxHistory) && maxHistory >= 1 ? Math.floor(maxHistory) : 1;
  const nextPast = [...history.past, history.present];
  const past = nextPast.length > cap ? nextPast.slice(nextPast.length - cap) : nextPast;
  return {
    past,
    present: next,
    future: [],
  };
}

/** Steps back one state in `history`, returning `history` unchanged when `past` is empty. */
export function undoState<T>(history: UndoHistory<T>): UndoHistory<T> {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1]!;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

/** Steps forward one state in `history`, returning `history` unchanged when `future` is empty. */
export function redoState<T>(history: UndoHistory<T>): UndoHistory<T> {
  if (history.future.length === 0) return history;
  const next = history.future[0]!;
  return {
    past: [...history.past, history.present],
    present: next,
    future: history.future.slice(1),
  };
}

export interface HistoryStack<T> {
  readonly past: readonly T[];
  readonly future: readonly T[];
}

/**
 * Moves the boundary entry between `past` and `future` in `direction`,
 * returning `stack` unchanged when the source stack is empty.
 */
export function stepHistoryStack<T>(
  stack: HistoryStack<T>,
  direction: 'undo' | 'redo',
): HistoryStack<T> {
  if (direction === 'undo') {
    if (stack.past.length === 0) return stack;
    const item = stack.past[stack.past.length - 1]!;
    return { past: stack.past.slice(0, -1), future: [item, ...stack.future] };
  }
  if (stack.future.length === 0) return stack;
  const [item, ...rest] = stack.future;
  return { past: [...stack.past, item!], future: rest };
}

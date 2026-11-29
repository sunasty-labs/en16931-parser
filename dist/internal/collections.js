/**
 * collections.ts — Small pure array, enum-param, and delimiter-depth helpers.
 *
 * NO side effects, NO browser dependencies. 100% unit-testable in Node.
 */
/** Returns `raw` when it is present in `allowed`, otherwise `fallback`. */
export function pickAllowedValue(raw, allowed, fallback) {
    return raw !== null && raw !== undefined && allowed.includes(raw)
        ? raw
        : fallback;
}
/** Deduplicates items by `getKey(item)`, preserving the first occurrence. */
export function dedupeByKey(items, getKey) {
    const seen = new Set();
    const out = [];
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
export function reorderArrayItems(items, fromIndex, toIndex) {
    if (fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= items.length ||
        toIndex >= items.length) {
        return [...items];
    }
    const out = [...items];
    const [moved] = out.splice(fromIndex, 1);
    out.splice(toIndex, 0, moved);
    return out;
}
/** Updates a non-negative nesting depth counter for balanced open/close delimiters. */
export function stepDelimiterDepth(depth, ch, openCh, closeCh) {
    if (ch === openCh)
        return depth + 1;
    if (ch === closeCh)
        return Math.max(0, depth - 1);
    return depth;
}
/**
 * Returns the label for the first `[minThreshold, label]` band satisfied by `value >= minThreshold`,
 * or `fallback` when none match. Bands must be ordered descending by threshold.
 */
export function classifyByMinThreshold(value, bands, fallback) {
    for (const [minThreshold, label] of bands) {
        if (value >= minThreshold)
            return label;
    }
    return fallback;
}
/**
 * Parses URL search parameters from `search` using `[allowedValues, fallback]`
 * tuples keyed by query parameter name.
 */
export function parseAllowedUrlParams(search, specs) {
    const params = new URLSearchParams(search);
    const out = {};
    for (const [key, [allowed, fallback]] of Object.entries(specs)) {
        out[key] = pickAllowedValue(params.get(key), allowed, fallback);
    }
    return out;
}
/** Creates a reusable `(search: string) => TResult` URL query parser from `[allowed, fallback]` specs. */
export function createAllowedUrlParser(specs) {
    return (search) => parseAllowedUrlParams(search, specs);
}
/**
 * Returns a clamped 1-based page slice of `items` with pagination metadata.
 */
export function paginateItems(items, page = 1, pageSize = 50) {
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
/** Creates an initial immutable undo/redo history container. */
export function createUndoHistory(initial) {
    return { past: [], present: initial, future: [] };
}
/** Pushes a new state onto `history`, clearing `future` and capping `past` at `maxHistory`. */
export function pushUndoState(history, next, maxHistory = 50) {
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
export function undoState(history) {
    if (history.past.length === 0)
        return history;
    const previous = history.past[history.past.length - 1];
    return {
        past: history.past.slice(0, -1),
        present: previous,
        future: [history.present, ...history.future],
    };
}
/** Steps forward one state in `history`, returning `history` unchanged when `future` is empty. */
export function redoState(history) {
    if (history.future.length === 0)
        return history;
    const next = history.future[0];
    return {
        past: [...history.past, history.present],
        present: next,
        future: history.future.slice(1),
    };
}
/**
 * Moves the boundary entry between `past` and `future` in `direction`,
 * returning `stack` unchanged when the source stack is empty.
 */
export function stepHistoryStack(stack, direction) {
    if (direction === 'undo') {
        if (stack.past.length === 0)
            return stack;
        const item = stack.past[stack.past.length - 1];
        return { past: stack.past.slice(0, -1), future: [item, ...stack.future] };
    }
    if (stack.future.length === 0)
        return stack;
    const [item, ...rest] = stack.future;
    return { past: [...stack.past, item], future: rest };
}

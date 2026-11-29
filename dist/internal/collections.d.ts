/**
 * collections.ts — Small pure array, enum-param, and delimiter-depth helpers.
 *
 * NO side effects, NO browser dependencies. 100% unit-testable in Node.
 */
/** Returns `raw` when it is present in `allowed`, otherwise `fallback`. */
export declare function pickAllowedValue<T extends string>(raw: string | null | undefined, allowed: readonly T[], fallback: T): T;
/** Deduplicates items by `getKey(item)`, preserving the first occurrence. */
export declare function dedupeByKey<T>(items: readonly T[], getKey: (item: T) => string): T[];
/** Moves an element from `fromIndex` to `toIndex` in a shallow copy of `items`. */
export declare function reorderArrayItems<T>(items: readonly T[], fromIndex: number, toIndex: number): T[];
/** Updates a non-negative nesting depth counter for balanced open/close delimiters. */
export declare function stepDelimiterDepth(depth: number, ch: string, openCh: string, closeCh: string): number;
/**
 * Returns the label for the first `[minThreshold, label]` band satisfied by `value >= minThreshold`,
 * or `fallback` when none match. Bands must be ordered descending by threshold.
 */
export declare function classifyByMinThreshold<T>(value: number, bands: readonly (readonly [minThreshold: number, label: T])[], fallback: T): T;
/**
 * Parses URL search parameters from `search` using `[allowedValues, fallback]`
 * tuples keyed by query parameter name.
 */
export declare function parseAllowedUrlParams<T extends Record<string, readonly [readonly string[], string]>>(search: string, specs: T): {
    [K in keyof T]: T[K][0][number];
};
/** Creates a reusable `(search: string) => TResult` URL query parser from `[allowed, fallback]` specs. */
export declare function createAllowedUrlParser<TResult, TSpecs extends Record<string, readonly [readonly string[], string]> = Record<string, readonly [readonly string[], string]>>(specs: TSpecs): (search: string) => TResult;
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
export declare function paginateItems<T>(items: readonly T[], page?: number, pageSize?: number): PaginatedSlice<T>;
export interface UndoHistory<T> {
    readonly past: readonly T[];
    readonly present: T;
    readonly future: readonly T[];
}
/** Creates an initial immutable undo/redo history container. */
export declare function createUndoHistory<T>(initial: T): UndoHistory<T>;
/** Pushes a new state onto `history`, clearing `future` and capping `past` at `maxHistory`. */
export declare function pushUndoState<T>(history: UndoHistory<T>, next: T, maxHistory?: number): UndoHistory<T>;
/** Steps back one state in `history`, returning `history` unchanged when `past` is empty. */
export declare function undoState<T>(history: UndoHistory<T>): UndoHistory<T>;
/** Steps forward one state in `history`, returning `history` unchanged when `future` is empty. */
export declare function redoState<T>(history: UndoHistory<T>): UndoHistory<T>;
export interface HistoryStack<T> {
    readonly past: readonly T[];
    readonly future: readonly T[];
}
/**
 * Moves the boundary entry between `past` and `future` in `direction`,
 * returning `stack` unchanged when the source stack is empty.
 */
export declare function stepHistoryStack<T>(stack: HistoryStack<T>, direction: 'undo' | 'redo'): HistoryStack<T>;

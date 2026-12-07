import { browser } from '$app/environment';
import { readable, writable } from 'svelte/store';

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The kind of a value, telling arrays, objects and null apart, e.g. 'array', 'object', 'string' */
function kindOf(value: unknown): string {
    if (Array.isArray(value)) {
        return 'array';
    }
    return value === null ? 'null' : typeof value;
}

/**
 * A Svelte store that persists its value in localStorage.
 *
 * @param key The localStorage key
 * @param initial Initial value to use if nothing is stored
 */
export function persistedLocal<
    T,
    S extends typeof writable<T> | typeof readable<T> = typeof writable<T>
>(key: string, initial: T, storeType?: S): ReturnType<S> {
    // Start with initial value (safe for SSR)
    const start = (storeType ?? writable<T>)(initial, (set) => {
        if (browser) {
            // If there’s already something stored, load it
            const stored = localStorage.getItem(key);
            if (stored !== null) {
                try {
                    const parsed = JSON.parse(stored);
                    // Layer stored values over the initial object so keys added
                    // since the value was saved still get their defaults.
                    // A stored value that isn't an object can't be merged, so use initial.
                    if (isPlainObject(initial)) {
                        set(isPlainObject(parsed) ? ({ ...initial, ...parsed } as T) : initial);
                    } else if (
                        initial === null ||
                        initial === undefined ||
                        kindOf(parsed) === kindOf(initial)
                    ) {
                        set(parsed);
                    } else {
                        // A stored value of a different kind, e.g. a string where an array is
                        // expected, would break code that uses the store, so use initial.
                        set(initial);
                    }
                } catch {
                    // if parsing fails, fall back to initial
                    set(initial);
                }
            }
        }
    });

    // Keep localStorage in sync
    start.subscribe((value) => {
        if (browser) {
            localStorage.setItem(key, JSON.stringify(value));
        }
    });

    return start as ReturnType<S>;
}

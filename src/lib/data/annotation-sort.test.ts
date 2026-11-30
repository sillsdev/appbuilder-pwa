import { describe, expect, test } from 'vitest';
import { compareDate, compareReference, Sort, toSorted } from './annotation-sort';

// Minimal annotation-shaped objects; only the fields read by the comparators
// are populated.
function makeItems() {
    return [
        { bookIndex: 2, chapter: '1', verse: '1', date: 100, penColor: 'red' },
        { bookIndex: 1, chapter: '3', verse: '2', date: 300, penColor: 'blue' },
        { bookIndex: 1, chapter: '1', verse: '5', date: 200, penColor: 'green' }
    ];
}

describe('toSorted', () => {
    test('sorts by reference without mutating the input array', () => {
        const items = makeItems();
        const snapshot = items.slice();
        const result = toSorted(items as never, Sort.Reference);
        // original array must be untouched (toSorted semantics)
        expect(items).toEqual(snapshot);
        expect(result.map((i) => `${i.bookIndex}:${i.chapter}:${i.verse}`)).toEqual([
            '1:1:5',
            '1:3:2',
            '2:1:1'
        ]);
    });

    test('sorts by date (descending) without mutating the input array', () => {
        const items = makeItems();
        const snapshot = items.slice();
        const result = toSorted(items as never, Sort.Date);
        expect(items).toEqual(snapshot);
        expect(result.map((i) => i.date)).toEqual([300, 200, 100]);
    });

    test('returns the original items unchanged for an unknown sort type', () => {
        const items = makeItems();
        const result = toSorted(items as never, 999 as never);
        expect(result).toBe(items);
    });

    test('comparators are consistent with the sorted output', () => {
        const items = makeItems();
        const byRef = toSorted(items as never, Sort.Reference);
        expect(compareReference(byRef[0] as never, byRef[1] as never)).toBeLessThan(0);
        const byDate = toSorted(items as never, Sort.Date);
        expect(compareDate(byDate[0] as never, byDate[1] as never)).toBeLessThan(0);
    });
});
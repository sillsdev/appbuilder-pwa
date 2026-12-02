import { get } from 'svelte/store';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { persistedLocal } from './storage';

vi.mock('$app/environment', () => ({ browser: true }));

describe('persistedLocal', () => {
    beforeEach(() => localStorage.clear());

    test('uses the initial value when nothing is stored', () => {
        expect(get(persistedLocal('key', [1, 2]))).toEqual([1, 2]);
        expect(localStorage.getItem('key')).toBe('[1,2]');
    });

    test('uses a stored value of the same kind as the initial value', () => {
        localStorage.setItem('array', '["en","fr"]');
        localStorage.setItem('boolean', 'true');
        localStorage.setItem('number', '20');
        localStorage.setItem('string', '"Dark"');
        expect(get(persistedLocal<string[]>('array', []))).toEqual(['en', 'fr']);
        expect(get(persistedLocal('boolean', false))).toBe(true);
        expect(get(persistedLocal('number', 17))).toBe(20);
        expect(get(persistedLocal('string', 'Normal'))).toBe('Dark');
    });

    test('uses the initial value when the stored value is of a different kind', () => {
        localStorage.setItem('array', '"en"');
        localStorage.setItem('array-object', '{"0":"en"}');
        localStorage.setItem('array-null', 'null');
        localStorage.setItem('boolean', '"yes"');
        localStorage.setItem('number', '"20"');
        expect(get(persistedLocal<string[]>('array', []))).toEqual([]);
        expect(get(persistedLocal<string[]>('array-object', []))).toEqual([]);
        expect(get(persistedLocal<string[]>('array-null', []))).toEqual([]);
        expect(get(persistedLocal('boolean', false))).toBe(false);
        expect(get(persistedLocal('number', 17))).toBe(17);
        // The bad value is replaced in storage
        expect(localStorage.getItem('array')).toBe('[]');
    });

    test('merges a stored object over the initial object', () => {
        localStorage.setItem('object', '{"a":2}');
        localStorage.setItem('not-object', '[1]');
        expect(get(persistedLocal('object', { a: 1, b: 1 }))).toEqual({ a: 2, b: 1 });
        expect(get(persistedLocal('not-object', { a: 1 }))).toEqual({ a: 1 });
    });

    test('uses any stored value when the initial value is undefined or null', () => {
        localStorage.setItem('undefined', 'true');
        localStorage.setItem('null', '"x"');
        expect(get(persistedLocal<boolean | undefined>('undefined', undefined))).toBe(true);
        expect(get(persistedLocal<string | null>('null', null))).toBe('x');
    });

    test('uses the initial value when the stored value is not JSON', () => {
        localStorage.setItem('bad', '{oops');
        expect(get(persistedLocal('bad', 5))).toBe(5);
    });
});

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createContext, runInContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const source = readFileSync(resolve('static/custom-polyfills.js'), 'utf8');

describe('custom polyfills', () => {
    it('provides a non-mutating Array.toSorted when the browser lacks it', () => {
        const context = createContext({});
        runInContext('delete Array.prototype.toSorted', context);
        runInContext(source, context);

        const result = runInContext(
            `(() => {
                const input = [3, 1, 2];
                const sorted = input.toSorted((a, b) => a - b);
                const descriptor = Object.getOwnPropertyDescriptor(Array.prototype, 'toSorted');
                return JSON.stringify({
                    input,
                    sorted,
                    enumerable: descriptor.enumerable,
                    configurable: descriptor.configurable,
                    writable: descriptor.writable
                });
            })()`,
            context
        );

        expect(JSON.parse(result)).toEqual({
            input: [3, 1, 2],
            sorted: [1, 2, 3],
            enumerable: false,
            configurable: true,
            writable: true
        });
        expect(() => runInContext('[].toSorted("invalid")', context)).toThrow('not a function');
    });

    it('does not replace a native implementation', () => {
        const context = createContext({});
        runInContext(`Array.prototype.toSorted = () => ['native']`, context);
        runInContext(source, context);

        expect(runInContext('[].toSorted()[0]', context)).toBe('native');
    });
});

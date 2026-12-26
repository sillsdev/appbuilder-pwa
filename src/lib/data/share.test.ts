import { describe, expect, test } from 'vitest';
import { getCopyShareText } from './share';

describe('getCopyShareText', () => {
    test('puts the reference and the message below the text', () => {
        expect(getCopyShareText('Jesus wept.', 'John 11:35', 'From the example app')).toBe(
            'Jesus wept.\nJohn 11:35\nFrom the example app'
        );
    });

    test('leaves the message out when the collection has none', () => {
        expect(getCopyShareText('Jesus wept.', 'John 11:35')).toBe('Jesus wept.\nJohn 11:35');
        expect(getCopyShareText('Jesus wept.', 'John 11:35', '')).toBe('Jesus wept.\nJohn 11:35');
    });
});

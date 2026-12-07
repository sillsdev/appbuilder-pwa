import { describe, expect, test } from 'vitest';
import {
    decodeGlosses,
    FlashcardDeck,
    getAvailableWritingSystems,
    getPartOfSpeech,
    getSelectedCodes,
    removePartOfSpeech,
    type FlashcardEntry
} from './flashcardDeck';

function entry(id: number, summary: string, glosses: Record<string, string> | null = null) {
    return { id, name: `w${id}`, summary, glosses } satisfies FlashcardEntry;
}

const bySummary = (e: FlashcardEntry) => e.summary;

/** The ids of the cards in the order they are shown, starting from the current card */
function cardIds(deck: FlashcardDeck): number[] {
    const ids: number[] = [];
    for (let i = 0; i < deck.entryCount; i++) {
        ids.push(deck.getCurrentEntry()!.id);
        deck.moveNext();
    }
    return ids;
}

describe('FlashcardDeck', () => {
    test('skips entries without a gloss and wraps round', () => {
        const deck = new FlashcardDeck([entry(0, 'a'), entry(1, ''), entry(2, 'c')], bySummary);
        expect(deck.moveToFirst()).toBe(true);
        expect(deck.getCurrentEntry()?.id).toBe(0);
        deck.moveNext();
        expect(deck.getCurrentEntry()?.id).toBe(2);
        deck.moveNext();
        expect(deck.getCurrentEntry()?.id).toBe(0);
        deck.movePrevious();
        expect(deck.getCurrentEntry()?.id).toBe(2);
        deck.movePrevious();
        expect(deck.getCurrentEntry()?.id).toBe(0);
    });

    test('has no card when no entry has a gloss', () => {
        const deck = new FlashcardDeck([entry(0, ''), entry(1, ' ')], bySummary);
        expect(deck.shuffle(1)).toBe(false);
        expect(deck.hasCurrentCard()).toBe(false);
        expect(deck.getCurrentGloss()).toBe('');
    });

    test('the same seed gives the same order, and restore keeps the position', () => {
        const entries = Array.from({ length: 50 }, (_, i) => entry(i, `g${i}`));
        const a = new FlashcardDeck(entries, bySummary);
        const b = new FlashcardDeck(entries, bySummary);
        expect(a.shuffle(12345)).toBe(true);
        b.shuffle(12345);
        const order = cardIds(a);
        expect(cardIds(b)).toEqual(order);
        expect([...order].sort((x, y) => x - y)).toEqual(entries.map((e) => e.id));
        expect(order).not.toEqual(entries.map((e) => e.id));

        a.moveNext();
        a.moveNext();
        const c = new FlashcardDeck(entries, bySummary);
        c.restore(a.seed, a.entryCount, a.position);
        expect(c.getCurrentEntry()?.id).toBe(a.getCurrentEntry()?.id);

        const d = new FlashcardDeck(entries.slice(1), bySummary);
        d.restore(a.seed, a.entryCount, a.position);
        expect(d.hasCurrentCard()).toBe(false);
    });

    test('restore moves on when the saved card no longer has a gloss', () => {
        let lang = 'en';
        const entries = [
            entry(0, '', { en: 'one' }),
            entry(1, '', { en: 'two', fr: 'deux' }),
            entry(2, '', { en: 'three' })
        ];
        const glossProvider = (e: FlashcardEntry) => e.glosses?.[lang] ?? '';
        const saved = new FlashcardDeck(entries, glossProvider);
        saved.shuffle(42);
        while (saved.getCurrentEntry()?.id === 1) {
            saved.moveNext();
        }
        const savedId = saved.getCurrentEntry()?.id;
        expect(savedId).not.toBe(1);

        // Same languages: the saved card comes back
        const same = new FlashcardDeck(entries, glossProvider);
        expect(same.restore(saved.seed, saved.entryCount, saved.position)).toBe(true);
        expect(same.getCurrentEntry()?.id).toBe(savedId);

        // Only French now: the saved card has no gloss, so the deck moves to the one that has
        lang = 'fr';
        const moved = new FlashcardDeck(entries, glossProvider);
        expect(moved.restore(saved.seed, saved.entryCount, saved.position)).toBe(true);
        expect(moved.getCurrentEntry()?.id).toBe(1);

        // No glosses at all: no card
        lang = 'de';
        const none = new FlashcardDeck(entries, glossProvider);
        expect(none.restore(saved.seed, saved.entryCount, saved.position)).toBe(false);
        expect(none.hasCurrentCard()).toBe(false);
    });

    test('refreshGlosses moves on when the current card loses its gloss', () => {
        let lang = 'en';
        const entries = [
            entry(0, '', { en: 'one' }),
            entry(1, '', { en: 'two', fr: 'deux' }),
            entry(2, '', { fr: 'trois' })
        ];
        const deck = new FlashcardDeck(entries, (e) => e.glosses?.[lang] ?? '');
        deck.moveToFirst();
        expect(deck.getCurrentEntry()?.id).toBe(0);
        lang = 'fr';
        expect(deck.refreshGlosses()).toBe(true);
        expect(deck.getCurrentEntry()?.id).toBe(1);
        lang = 'de';
        expect(deck.refreshGlosses()).toBe(false);
        expect(deck.hasCurrentCard()).toBe(false);
    });
});

describe('gloss helpers', () => {
    test('part of speech', () => {
        expect(getPartOfSpeech('{n.} dog')).toBe('n.');
        expect(getPartOfSpeech('dog')).toBe('');
        expect(removePartOfSpeech('{n.} dog')).toBe('dog');
        expect(removePartOfSpeech('dog ')).toBe('dog');
    });

    test('decodeGlosses', () => {
        expect(decodeGlosses('en=dog\nfr= chien \nxx=\n=bad')).toEqual({ en: 'dog', fr: 'chien' });
        expect(decodeGlosses('')).toEqual({});
        expect(decodeGlosses(null)).toEqual({});
    });

    const writingSystems = [
        { code: 'nko', type: 'main|gloss' },
        { code: 'en', type: 'gloss' },
        { code: 'fr', type: 'gloss', features: { 'summary-gloss': true } },
        { code: 'de', type: 'gloss' },
        { code: 'es', type: 'gloss', enabled: false },
        { code: 'nko-Zxxx-x-audio', type: 'gloss' }
    ];

    test('available languages are enabled, non-audio, non-vernacular gloss languages used by entries', () => {
        const entries = [
            entry(0, '', { nko: 'x', fr: 'a', es: 'c' }),
            entry(1, '', { en: 'b', 'nko-Zxxx-x-audio': 'b.mp3' })
        ];
        expect(getAvailableWritingSystems(writingSystems, entries).map((ws) => ws.code)).toEqual([
            'en',
            'fr'
        ]);
    });

    test('selected codes default to the summary gloss language', () => {
        const available = writingSystems.slice(1, 3);
        expect(getSelectedCodes(writingSystems, available, [])).toEqual(['fr']);
        expect(getSelectedCodes(writingSystems, available, ['de'])).toEqual(['fr']);
        expect(getSelectedCodes(writingSystems, available, ['fr', 'en'])).toEqual(['en', 'fr']);
        expect(getSelectedCodes(writingSystems, [writingSystems[1]], [])).toEqual(['en']);
        expect(getSelectedCodes(writingSystems, [], ['en'])).toEqual([]);
    });
});

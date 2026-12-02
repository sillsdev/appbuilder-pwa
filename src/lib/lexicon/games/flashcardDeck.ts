/**
 * Port of the native Dictionary App Builder flashcard logic
 * (org.sil.app.lib.dictionary.flashcard.FlashcardDeck and FlashcardGlosses).
 */

export interface FlashcardEntry {
    id: number;
    name: string;
    /** Summary gloss, possibly with the part of speech in {} at the start, e.g. "{n.} dog" */
    summary: string;
    /** Gloss in each language (code -> gloss), or null if the data has no glosses column */
    glosses: Record<string, string> | null;
}

export type GlossProvider = (entry: FlashcardEntry) => string;

const isBlank = (s: string | null | undefined) => !s || s.trim().length === 0;

/**
 * Small seeded PRNG (mulberry32), so a shuffle can be restored from its seed
 */
function seededRandom(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function randomSeed(): number {
    return Math.floor(Math.random() * 0xffffffff);
}

/**
 * Deck of flashcards made from dictionary entries, showing the lexical name on one side
 * and the gloss on the other. Entries without a gloss are skipped. Moving past the last card
 * wraps round to the first.
 */
export class FlashcardDeck {
    private readonly entries: FlashcardEntry[];
    private readonly glossProvider: GlossProvider;
    private order: number[] = [];
    private glossCache: (string | undefined)[];
    position = -1;
    seed = 0;

    constructor(entries: FlashcardEntry[], glossProvider: GlossProvider) {
        this.entries = entries;
        this.glossProvider = glossProvider;
        this.glossCache = new Array(entries.length);
        this.resetOrder();
    }

    private resetOrder() {
        this.order = this.entries.map((_, i) => i);
    }

    get entryCount() {
        return this.entries.length;
    }

    getOrder() {
        return [...this.order];
    }

    /**
     * Restores a previously saved shuffle and position, if the deck still has the same number of entries.
     * If the card at that position no longer has a gloss, e.g. because the languages shown have changed,
     * moves to the next card that has one. Returns false if there is no card to show.
     */
    restore(seed: number, entryCount: number, position: number): boolean {
        if (entryCount !== this.entries.length || position < 0 || position >= this.entries.length) {
            return false;
        }
        this.shuffleWithSeed(seed);
        this.position = position;
        if (isBlank(this.getGlossAt(position)) && !this.moveNext()) {
            this.position = -1;
        }
        return this.hasCurrentCard();
    }

    /**
     * Shuffles the cards using the seed and moves to the first card that has a gloss
     */
    shuffle(seed: number): boolean {
        this.shuffleWithSeed(seed);
        return this.moveToFirst();
    }

    private shuffleWithSeed(seed: number) {
        this.seed = seed;
        this.resetOrder();
        const random = seededRandom(seed);
        for (let i = this.order.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            [this.order[i], this.order[j]] = [this.order[j], this.order[i]];
        }
    }

    moveToFirst(): boolean {
        this.position = -1;
        return this.moveNext();
    }

    /** Moves to the next card with a gloss, wrapping round. Returns false if no card has a gloss. */
    moveNext(): boolean {
        return this.move(1);
    }

    /** Moves to the previous card with a gloss, wrapping round. Returns false if no card has a gloss. */
    movePrevious(): boolean {
        return this.move(-1);
    }

    peekNext(): FlashcardEntry | null {
        return this.peek(1);
    }

    peekPrevious(): FlashcardEntry | null {
        return this.peek(-1);
    }

    private peek(step: number): FlashcardEntry | null {
        const position = this.findPosition(step);
        return position >= 0 ? this.getEntryAt(position) : null;
    }

    private move(step: number): boolean {
        const position = this.findPosition(step);
        if (position >= 0) {
            this.position = position;
        }
        return position >= 0;
    }

    /**
     * Finds the position of the next card with a gloss in the given direction, or -1 if there is none
     */
    private findPosition(step: number): number {
        const size = this.order.length;
        let position = this.position;
        if (position < 0) {
            position = step > 0 ? -1 : 0;
        }
        for (let i = 0; i < size; i++) {
            position = (position + step + size) % size;
            if (!isBlank(this.getGlossAt(position))) {
                return position;
            }
        }
        return -1;
    }

    /**
     * Forgets the glosses, e.g. when the languages shown have changed, and moves to the next card
     * if the current card no longer has a gloss. Returns false if no card has a gloss.
     */
    refreshGlosses(): boolean {
        this.glossCache = new Array(this.entries.length);
        let result = this.hasCurrentCard() && !isBlank(this.getGlossAt(this.position));
        if (!result) {
            result = this.moveNext();
            if (!result) {
                this.position = -1;
            }
        }
        return result;
    }

    hasCurrentCard(): boolean {
        return this.position >= 0 && this.position < this.order.length;
    }

    getCurrentEntry(): FlashcardEntry | null {
        return this.hasCurrentCard() ? this.getEntryAt(this.position) : null;
    }

    getCurrentGloss(): string {
        return this.hasCurrentCard() ? this.getGlossAt(this.position) : '';
    }

    private getEntryAt(position: number) {
        return this.entries[this.order[position]];
    }

    private getGlossAt(position: number): string {
        const index = this.order[position];
        let gloss = this.glossCache[index];
        if (gloss === undefined) {
            gloss = this.glossProvider(this.entries[index]) ?? '';
            this.glossCache[index] = gloss;
        }
        return gloss;
    }
}

/**
 * Returns the part of speech from a summary gloss, e.g. "n." from "{n.} dog"
 */
export function getPartOfSpeech(gloss: string | null | undefined): string {
    if (gloss?.startsWith('{')) {
        const end = gloss.indexOf('}');
        if (end > 0) {
            return gloss.substring(1, end).trim();
        }
    }
    return '';
}

/**
 * Returns a summary gloss without the part of speech at the start, e.g. "dog" from "{n.} dog"
 */
export function removePartOfSpeech(gloss: string | null | undefined): string {
    let result = gloss ?? '';
    if (result.startsWith('{')) {
        const end = result.indexOf('}');
        if (end > 0) {
            result = result.substring(end + 1);
        }
    }
    return result.trim();
}

/**
 * Decodes the glosses of an entry as stored by the builder, one line per language, e.g. "en=dog\nfr=chien"
 */
export function decodeGlosses(text: string | null | undefined): Record<string, string> {
    const result: Record<string, string> = {};
    if (!isBlank(text)) {
        for (const line of text!.split('\n')) {
            const pos = line.indexOf('=');
            if (pos > 0) {
                const gloss = line.substring(pos + 1).trim();
                if (gloss) {
                    result[line.substring(0, pos).trim()] = gloss;
                }
            }
        }
    }
    return result;
}

export interface GlossWritingSystem {
    code: string;
    type: string;
    features?: Record<string, unknown>;
    enabled?: boolean;
}

function isSummaryGloss(ws: GlossWritingSystem) {
    return !!ws.features?.['summary-gloss'];
}

/**
 * Writing systems whose glosses can be shown on the flashcards: the non-vernacular gloss languages
 * and any language chosen for the summary gloss, in the order of the lexicon.
 * Disabled and audio writing systems are skipped, as in the entry view.
 */
export function getGlossWritingSystems<T extends GlossWritingSystem>(writingSystems: T[]): T[] {
    return writingSystems.filter((ws) => {
        if (ws.enabled === false || ws.code.includes('-audio')) {
            return false;
        }
        const types = ws.type.split('|');
        return (types.includes('gloss') && !types.includes('main')) || isSummaryGloss(ws);
    });
}

export function getFirstSummaryGlossWritingSystem<T extends GlossWritingSystem>(
    writingSystems: T[]
): T | undefined {
    return writingSystems.find(isSummaryGloss);
}

/**
 * Returns the gloss writing systems used by at least one of the entries, in the order of the lexicon
 */
export function getAvailableWritingSystems<T extends GlossWritingSystem>(
    writingSystems: T[],
    entries: FlashcardEntry[]
): T[] {
    const codes = new Set<string>();
    for (const entry of entries) {
        if (entry.glosses) {
            Object.keys(entry.glosses).forEach((code) => codes.add(code));
        }
    }
    return getGlossWritingSystems(writingSystems).filter((ws) => codes.has(ws.code));
}

/**
 * Returns the codes of the languages to show, keeping only the available ones in the order of the lexicon.
 * If none of the saved languages is available, the first summary gloss language is used,
 * or else the first available language.
 */
export function getSelectedCodes<T extends GlossWritingSystem>(
    writingSystems: T[],
    available: T[],
    saved: string[]
): string[] {
    const result = available.filter((ws) => saved.includes(ws.code)).map((ws) => ws.code);
    if (result.length === 0 && available.length > 0) {
        const summaryWs = getFirstSummaryGlossWritingSystem(writingSystems);
        const isSummaryAvailable =
            !!summaryWs && available.some((ws) => ws.code === summaryWs.code);
        result.push(isSummaryAvailable ? summaryWs!.code : available[0].code);
    }
    return result;
}

import { dictionaryConfig } from '$assets/config';
import type { DictionaryWritingSystemConfig } from '$config';
import { initializeDatabase } from '$lib/data/stores/lexicon.svelte';
import { decodeGlosses, type FlashcardEntry } from '$lib/lexicon/games/flashcardDeck';
import type { PageLoad } from './$types';

export type FlashcardWritingSystem = DictionaryWritingSystemConfig & { code: string };

export const load: PageLoad = async ({ fetch, parent }) => {
    // The lexicon layout has opened the database
    await parent();
    const db = await initializeDatabase({ fetch });

    // Data from older builds has no glosses for each language, so only the summary gloss is used
    const columns = db.exec('PRAGMA table_info(entries)')[0]?.values.map((row) => row[1]) ?? [];
    const hasGlosses = columns.includes('glosses');

    // Main entries only: sub-entries have type 2, as in the native app
    const results = db.exec(
        `SELECT id, name, summary${hasGlosses ? ', glosses' : ''} FROM entries
         WHERE type <> 2 AND name <> '' ORDER BY id`
    );

    const entries: FlashcardEntry[] = (results[0]?.values ?? []).map((row) => ({
        id: row[0] as number,
        name: row[1] as string,
        summary: (row[2] as string) ?? '',
        // Compressed (binary) glosses are not supported, so fall back to the summary gloss
        glosses: hasGlosses && typeof row[3] === 'string' ? decodeGlosses(row[3]) : null
    }));

    const allWritingSystems = dictionaryConfig.writingSystems ?? {};
    const order = dictionaryConfig.writingSystemOrder?.length
        ? dictionaryConfig.writingSystemOrder
        : Object.keys(allWritingSystems);
    const writingSystems: FlashcardWritingSystem[] = order
        .filter((code) => allWritingSystems[code])
        .map((code) => ({ ...allWritingSystems[code], code }));

    return { entries, writingSystems };
};

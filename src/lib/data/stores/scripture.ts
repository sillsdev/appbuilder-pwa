import { scriptureConfig } from '$assets/config';
import type { Props as ScriptureViewProskommaProps } from '$lib/components/ScriptureViewProskomma.svelte';
import { persistedLocal } from '$lib/data/stores/storage';
import type { RenderScopeLevel } from '$lib/render-sofria/common';
import type { AnchorReference } from '$lib/scripts/scripture-reference-utils';
import { derived, get, writable, type Writable } from 'svelte/store';
import * as numerals from '../../scripts/numeralSystem';
import { isDefined } from '../../scripts/stringUtils';
import { loadDocSetIfNotLoaded } from '../scripture';
import { logs } from './log';
import { pk } from './pk';
import { referenceStore } from './reference';
import { userSettings } from './setting';

function createStack<T>() {
    const external = writable([] as T[]);

    return {
        subscribe: external.subscribe,
        push: (content: T) => {
            external.set([content, ...get(external)]);
        },
        pop: () => {
            external.set(get(external).slice(1));
        },
        reset: () => {
            external.set([]);
        }
    };
}

export type FootnoteItem = (
    | { type: 'plain'; body: string }
    | {
          type: 'rich';
          start: AnchorReference;
          end?: AnchorReference;
      }
) & { style: 'glossary' | 'footnote' | 'crossref'; props: ScriptureViewProskommaProps };

export const footnotes = createStack<FootnoteItem>();

/** current reference */
export const refs = referenceStore();

function createNextRef() {
    const external = writable({ book: '', chapter: '', verse: '' });

    return {
        subscribe: external.subscribe,
        set: external.set,
        reset: () => {
            external.set({ book: '', chapter: '', verse: '' });
        }
    };
}
export const nextRef = createNextRef();

/**list of selected verses */
function findIndex(id: string | number) {
    const references = get(selectedVerses);
    for (let i = 0; i < references.length; i++) {
        const entry = references[i];
        if (entry.verse == id) {
            return i;
        }
    }
    return -1;
}
function getInsertIndex(newVerseNumber: number, selections: Selection[]) {
    let index = 0;
    for (let i = 0; i < selections.length; i++) {
        const verseNumber = Number(selections[i].verse);
        if (verseNumber > newVerseNumber) {
            break;
        }
        index = i + 1;
    }
    return index;
}

export function getReference(item: Omit<Selection, 'reference'>) {
    const separator = scriptureConfig.bookCollections?.find((x) => x.id === item.collection)
        ?.features['ref-chapter-verse-separator'];
    const bookName =
        scriptureConfig.bookCollections
            ?.find((x) => x.id === item.collection)
            ?.books.find((x) => x.id === item.book)?.name || item.book;
    return bookName + ' ' + item.chapter + separator + item.verse;
}

/**
 * Returns a function that formats chapter/verse numbers using the
 * numeral system configured for the given book (e.g. Persian digits).
 */
function numberFormatter(collection: string, book: string) {
    const numeralSystem = numerals.systemForBook(scriptureConfig.bookCollections, collection, book);
    return (value: string | number) =>
        String(value).replace(/\d+/g, (digits) => numerals.formatNumber(numeralSystem, digits));
}

/**
 * Returns a right-to-left mark for RTL collections (empty string otherwise).
 * Placed before chapter/verse separators so that, as in the native app, the
 * reference reads right to left. Without it, digits such as Persian (bidi type
 * EN) and the separator between them form one left-to-right number run.
 */
function rtlMark(collection: string) {
    const textDirection = scriptureConfig.bookCollections?.find((x) => x.id === collection)?.style
        ?.textDirection;
    return textDirection?.toLowerCase() === 'rtl' ? '\u200F' : '';
}

/**
 * Formats a verse id, which may be a bridge such as "16-17", the way ScriptureView
 * formats verse numbers: numeral system digits and, for RTL collections, a
 * right-to-left mark before the range separator.
 */
function formatVerse(collection: string, book: string, verse: string) {
    const numeralSystem = numerals.systemForBook(scriptureConfig.bookCollections, collection, book);
    const direction =
        scriptureConfig.bookCollections?.find((x) => x.id === collection)?.style?.textDirection ??
        'ltr';
    try {
        return numerals.formatNumberRange(numeralSystem, verse, direction);
    } catch {
        // Not a number or number range; convert any digits it contains
        return numberFormatter(collection, book)(verse);
    }
}

export async function getVerseText(item: Selection, item2?: Selection) {
    const proskomma = get(pk);
    const scriptureCV =
        item2 !== undefined
            ? item.chapter === item2.chapter
                ? `${item.chapter}:${item.verse}-${item2.verse}`
                : `${item.chapter}:${item.verse}-${item2.chapter}:${item2.verse}`
            : `${item.chapter}:${item.verse}`;
    //console.log('getVerseText', scriptureCV);
    const query = `{
      docSet (id: "${item.docSet}") {
          document(bookCode:"${item.book}") {
              mainSequence {
                  blocks(withScriptureCV: "${scriptureCV}") {
                      text(withScriptureCV: "${scriptureCV}" normalizeSpace:true )
                  }
              }
          }
      }
  }`;
    //console.log(query);

    const { data } = await proskomma.gqlQuery(query);
    const text = [];
    for (const block of data.docSet.document.mainSequence.blocks) {
        if (block.text) {
            text.push(block.text);
        }
    }
    return text.join(' ');
}

export const docSet = derived(refs, ($refs) => $refs.docSet);

export type GlossaryBlock = { key: string; text: string; tokens: { payload: string }[] };
export type GlossaryQueryResult = {
    data: { docSets: { document?: { mainBlocks: GlossaryBlock[] } }[] };
};

/*
 *  glossary is returning a Promise
 */
/* eslint-disable-next-line svelte/no-store-async */
export const glossary = derived(docSet, async ($docSet) => {
    const proskomma = get(pk);
    await loadDocSetIfNotLoaded(proskomma, $docSet, fetch);
    // This query returns the text strings in the glossary along with the tokens
    // marked with a \k that are the words in the glossary.  Each glossary text
    // segment starts with the glossary word and then the definition.  If no glossary
    // book is present in the book collection, the document section is undefined.
    const glossaryQuery =
        '{docSets(ids: "' +
        $docSet +
        '") ' +
        '{ document(bookCode: "GLO")' +
        '{ mainBlocks ' +
        '{ ' +
        'text ' +
        'tokens(withScopes: "span/k") ' +
        '{ ' +
        'payload ' +
        '} ' +
        '} ' +
        '} ' +
        '} ' +
        '} ';
    const glossaryResults = proskomma.gqlQuerySync(glossaryQuery);
    if (isDefined(glossaryResults.data.docSets[0].document)) {
        glossaryResults.data.docSets[0].document.mainBlocks.forEach((block: GlossaryBlock) => {
            let key = '';
            block.tokens.forEach((token) => {
                key = key + token.payload;
            });
            block.key = key.trim();
        });
    }
    return glossaryResults as GlossaryQueryResult;
});

function getDefaultCurrentFonts() {
    const currentFonts: Record<string, string> = {};
    // This is for Scripture PWA, not Dictionary
    if (scriptureConfig.bookCollections) {
        for (const collection of scriptureConfig.bookCollections) {
            // Sometimes, the collection.style.font doesn't exist in the array of fonts!
            const font =
                collection.style?.font &&
                scriptureConfig.fonts?.some((font) => font.family === collection.style?.font)
                    ? collection.style.font
                    : scriptureConfig.fonts?.[0].family;
            if (font) {
                currentFonts[collection.id] = font;
            }
        }
    }
    return currentFonts;
}

export const currentFonts = persistedLocal('currentFonts', getDefaultCurrentFonts());

export const currentFont = derived([refs, currentFonts], ([$refs, $currentFonts]) => {
    if (!$refs.initialized) {
        return scriptureConfig.fonts?.[0].family;
    }
    return $currentFonts[$refs.collection];
});

const configFonts = [...new Set(scriptureConfig.fonts?.map((x) => x.family))];

export const fontChoices = derived(refs, ($refs) => {
    if (!$refs.initialized) {
        return configFonts;
    }
    const bookFonts = scriptureConfig.bookCollections
        ?.find((x) => x.id === $refs.collection)
        ?.books.find((x) => x.id === $refs.book)?.fonts;
    const colFonts = scriptureConfig.bookCollections?.find((x) => x.id === $refs.collection)?.fonts;
    const allFonts = [...new Set(scriptureConfig.fonts?.map((x) => x.family))];
    const currentFonts =
        (bookFonts?.length ?? 0) > 0
            ? bookFonts
            : (colFonts?.length ?? 0) > 0
              ? colFonts
              : allFonts;
    return currentFonts ?? [];
});

export type Selection = {
    docSet: string;
    collection: string;
    book: string;
    chapter: string;
    reference: string;
    verse: string;
};

function createSelectedVerses() {
    const external: Writable<Selection[]> = persistedLocal('selectedVerses', []);
    return {
        subscribe: external.subscribe,
        addVerse: (id: string | number) => {
            const currentRefs = get(refs);
            const reference = getReference({ ...currentRefs, verse: String(id) });
            const selection = {
                docSet: currentRefs.docSet,
                collection: currentRefs.collection,
                book: currentRefs.book,
                chapter: currentRefs.chapter,
                reference: reference,
                verse: String(id)
            };
            const selections = get(external);
            const newVerseNumber = Number(id);
            const newIndex = getInsertIndex(newVerseNumber, selections);
            selections.splice(newIndex, 0, selection);
            external.set(selections);
        },
        removeVerse: (id: string | number) => {
            const selections = get(external);
            const index = findIndex(id);
            if (index > -1) {
                selections.splice(index, 1);
                external.set(selections);
            }
        },
        reset: () => {
            external.set([]);
        },
        length: () => {
            const selections = get(external);
            return selections.length;
        },
        getVerseTextByIndex: async (i: string | number) => {
            const selections = get(external);
            let text = '';
            const index = Number(i);
            if (index > -1 && index < selections.length) {
                const selection = selections[index];
                text = await getVerseText(selection);
            }
            return text;
        },
        getVerseByIndex: (i: string | number) => {
            const selections = get(external);
            const index = Number(i);
            if (index > -1 && index < selections.length) {
                return selections[index];
            } else {
                const selection = {
                    docSet: '',
                    collection: '',
                    book: '',
                    chapter: '',
                    verse: ''
                };
                return selection;
            }
        },
        getVerseByVerseNumber: (i: string | number) => {
            const selections = get(external);
            const index = findIndex(i);
            if (index > -1) {
                return selections[index];
            } else {
                const selection = {
                    docSet: '',
                    collection: '',
                    book: '',
                    chapter: '',
                    verse: ''
                };
                return selection;
            }
        },
        getReference: (i: string | number) => {
            const selections = get(external);
            const index = Number(i);
            if (index > -1 && index < selections.length) {
                const selection = selections[index];
                const fmt = numberFormatter(selection.collection, selection.book);
                const separator = scriptureConfig.bookCollections?.find(
                    (x) => x.id === selection.collection
                )?.features['ref-chapter-verse-separator'];
                const bookName =
                    scriptureConfig.bookCollections
                        ?.find((x) => x.id === selection.collection)
                        ?.books.find((x) => x.id === selection.book)?.name || selection.book;
                return (
                    bookName +
                    ' ' +
                    fmt(selection.chapter) +
                    rtlMark(selection.collection) +
                    separator +
                    formatVerse(selection.collection, selection.book, selection.verse)
                );
            } else {
                return '';
            }
        },

        getCompositeReference: () => {
            const selections = get(external);
            if (selections.length <= 1) {
                return selectedVerses.getReference(0);
            } else {
                const selectionStart = selections[0];
                const fmt = numberFormatter(selectionStart.collection, selectionStart.book);
                const verseSeparator = scriptureConfig.bookCollections?.find(
                    (x) => x.id === selectionStart.collection
                )?.features['ref-chapter-verse-separator'];
                const rangeSeparator = scriptureConfig.bookCollections?.find(
                    (x) => x.id === selectionStart.collection
                )?.features['ref-verse-range-separator'];
                const verseListSeparator = scriptureConfig.bookCollections?.find(
                    (x) => x.id === selectionStart.collection
                )?.features['ref-verse-list-separator'];
                const bookName =
                    scriptureConfig.bookCollections
                        ?.find((x) => x.id === selectionStart.collection)
                        ?.books.find((x) => x.id === selectionStart.book)?.name ||
                    selectionStart.book;
                let reference =
                    bookName +
                    ' ' +
                    fmt(selectionStart.chapter) +
                    rtlMark(selectionStart.collection) +
                    verseSeparator +
                    fmt(selectionStart.verse);
                let wasConsecutive = false;
                let lastVerse = Number(selectionStart.verse);
                let currVerse = Number(selectionStart.verse);
                for (let i = 1; i < selections.length; i++) {
                    lastVerse = currVerse;
                    currVerse = Number(selections[i].verse);
                    if (currVerse - lastVerse > 1) {
                        if (wasConsecutive) {
                            reference += fmt(lastVerse);
                            wasConsecutive = false;
                        }
                        reference += verseListSeparator + ' ' + fmt(currVerse);
                    } else {
                        if (reference.charAt(reference.length - 1) != rangeSeparator) {
                            reference += rtlMark(selectionStart.collection) + rangeSeparator;
                            wasConsecutive = true;
                        }
                    }
                }
                if (reference.charAt(reference.length - 1) == rangeSeparator) {
                    reference += fmt(currVerse);
                }
                return reference;
            }
        },

        getCompositeText: async () => {
            const selections = get(external);
            const verseText = [];
            for (let i = 0; i < selections.length; i++) {
                const t = await getVerseText(selections[i]);
                verseText.push(t);
            }
            return verseText.join(' ');
        }
    };
}

export type SelectedVersesStore = ReturnType<typeof createSelectedVerses>;

export const selectedVerses = createSelectedVerses();

export type ScriptureLogConfig = Partial<
    {
        root: number;
        docResult: number;
        placement: number;
        actions: number;
    } & Record<RenderScopeLevel, number>
>;

export const logWhichPanes = derived(
    userSettings,
    ($userSettings) => $userSettings['scripture-log-panes']
);

export const scriptureLogs = derived([userSettings, logs], ([$userSettings, $logs]) => {
    return (
        $userSettings['scripture-logs']
            ? ({
                  root: 1,
                  docResult: 1,
                  document: 1,
                  paragraph: 1,
                  phrase: 1,
                  chapter: 1,
                  verses: 1,
                  text: 1,
                  sequence: 1,
                  wrapper: 1,
                  milestone: 1,
                  blockGraft: 1,
                  inlineGraft: 1,
                  mark: 1,
                  metaContent: 1,
                  row: 1,
                  table: 1,
                  placement: 1,
                  actions: 1
              } satisfies ScriptureLogConfig)
            : ($logs['scripture'] ?? {})
    ) as ScriptureLogConfig;
});

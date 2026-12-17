import type { AnchorReference } from '$lib/scripts/scripture-reference-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { parseCustomTags } from '../../../../convert/convertConfig';
import { NONE } from '../common';
import { renderUsfm, type RenderOptions } from './renderUsfm';

// $lib/data/audio spawns a Web Worker at import time; render-sofria only needs these two functions
vi.mock('$lib/data/audio', () => ({ hasAudioPlayed: () => false, seekToVerse: () => {} }));

// The convert filter removeMissingFigures drops \fig unless data/illustrations/<file> exists.
// data/ is gitignored, so treat every illustration as present unless its name starts with "missing".
vi.mock('fs', async (importOriginal) => {
    const actual = await importOriginal<typeof import('fs')>();
    const existsSync = (p: import('fs').PathLike) =>
        /data[\\/]illustrations[\\/]/.test(String(p))
            ? !/[\\/]missing[^\\/]*$/.test(String(p))
            : actual.existsSync(p);
    return { ...actual, default: { ...actual, existsSync }, existsSync };
});

// $assets/config is generated from whichever project was last built. Modules in the render chain
// (e.g. $lib/video) read it directly, so replace it with a test-owned config that tests set as needed.
const appConfig = vi.hoisted(() => ({
    mainFeatures: {} as Record<string, unknown>,
    audio: undefined as unknown,
    interfaceLanguages: { writingSystems: {} }
}));
vi.mock('$assets/config', () => ({
    default: appConfig,
    config: appConfig,
    scriptureConfig: appConfig,
    dictionaryConfig: appConfig
}));

const chapter = (body: string) => `\\c 1\n\\p\n${body}\n`;

describe('paragraphs', () => {
    test('\\p renders a div with class p', () => {
        const root = renderUsfm(chapter('\\v 1 In the beginning.'));
        expect(root.querySelector('div.p')?.textContent).toContain('In the beginning.');
    });

    test('\\b renders a div containing a non-breaking space', () => {
        const root = renderUsfm('\\c 1\n\\p\n\\v 1 One.\n\\b\n\\p\n\\v 2 Two.\n');
        expect(root.querySelector('div.b')?.innerHTML).toBe('&nbsp;');
    });
});

describe('chapter and verse numbers', () => {
    test('chapter number renders as div.c', () => {
        const root = renderUsfm(chapter('\\v 1 Text.'));
        expect(root.querySelector('div.c')?.textContent).toBe('1');
    });

    test('chapter number renders at top of text (below title)', () => {
        const root = renderUsfm(`\\mt Genesis\n\\s Heading\n${chapter('\\v 1 Text.')}`);
        const chapterNum = root.querySelector('div.c')!;
        const title = chapterNum.compareDocumentPosition(
            root.querySelector('[data-verse="title"]')!
        );
        const heading = chapterNum.compareDocumentPosition(root.querySelector('div.s')!);

        expect(
            title & Node.DOCUMENT_POSITION_PRECEDING && heading & Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
    });

    test('chapter number renders as div.c-drop', () => {
        const root = renderUsfm(chapter('\\v 1 One. \\v 2 Two.'), {
            features: {
                'chapter-number-format': 'drop-cap',
                'hide-verse-number-1': true
            }
        });
        expect(root.querySelector('div.m')?.textContent).toContain('1');
        expect(root.querySelector('div.c-drop')?.textContent).toBe('1');
        const verses = [...root.querySelectorAll('span.v')].map((v) => v.textContent);
        expect(verses).toEqual(['2']);
    });

    test('verse number renders as span.v', () => {
        const root = renderUsfm(chapter('\\v 1 One. \\v 2 Two.'));
        const verses = [...root.querySelectorAll('span.v')].map((v) => v.textContent);
        expect(verses).toEqual(['1', '2']);
    });
});

// Unlike legacy, render-sofria aims to put each whole verse in one div[data-verse] (see
// endParagraph in features/main-text.ts), e.g. for hover shading of a verse (#1115).
// A paragraph with several verses holds one div per verse; a verse with several paragraphs
// is one div holding those paragraphs.
describe('verse divs', () => {
    const verseDiv = (el: Element) =>
        el.parentElement?.closest('[data-verse]:not([data-phrase])') ?? null;
    /** phrases not inside the div of their own verse: [phrase id, data-verse of the div] */
    const misplacedPhrases = (root: Element) =>
        [...root.querySelectorAll('[data-phrase]:not([data-phrase="none"])')]
            .map((p) => [p, verseDiv(p)?.getAttribute('data-verse')] as const)
            .filter(([p, verse]) => p.getAttribute('data-verse') !== verse)
            .map(([p, verse]) => [p.id, verse]);
    /** phrases of `verse` all share one verse div, which holds no other verse */
    const expectWholeVerse = (root: Element, verse: string) => {
        const phrases = [...root.querySelectorAll(`[data-verse="${verse}"][data-phrase]`)];
        const divs = new Set(phrases.map(verseDiv));
        expect(divs.size).toBe(1);
        const [div] = divs;
        expect(div?.getAttribute('data-verse')).toBe(verse);
        const others = div!.querySelectorAll(`[data-phrase]:not([data-verse="${verse}"])`);
        expect([...others].map((p) => p.id)).toEqual([]);
    };

    test('several verses in a paragraph each get a div.txs inside the paragraph', () => {
        const root = renderUsfm(chapter('\\v 1 One.\n\\v 2 Two.'));
        const divs = [...root.querySelectorAll('div.p > div.txs[data-verse]')];
        expect(divs.map((d) => d.getAttribute('data-verse'))).toEqual(['1', '2']);
        expectWholeVerse(root, '1');
        expectWholeVerse(root, '2');
    });

    test('one-per-line layout uses div.verse-block', () => {
        const root = renderUsfm(chapter('\\v 1 One.\n\\v 2 Two.'), {
            verseLayout: 'one-per-line'
        });
        const divs = [...root.querySelectorAll('div.verse-block')];
        expect(divs.map((d) => d.getAttribute('data-verse'))).toEqual(['1', '2']);
    });

    test('a verse range keeps the range in data-verse', () => {
        const root = renderUsfm(chapter('\\v 1-2 One and two.\n\\v 3 Three.'));
        expectWholeVerse(root, '1-2');
    });

    test('a verse over several paragraphs is one div holding the paragraphs', () => {
        const root = renderUsfm('\\c 1\n\\p\n\\v 1 One a.\n\\p One b.\n\\p\n\\v 2 Two.\n');
        const div = root.querySelector('div.txs[data-verse="1"]');
        expect([...div!.children].map((c) => c.className)).toEqual(['p', 'p']);
        expectWholeVerse(root, '1');
        expectWholeVerse(root, '2');
    });

    test('poetry lines of a verse share one verse div', () => {
        const root = renderUsfm(
            '\\c 1\n\\q1\n\\v 1 Line a\n\\q2 line b\n\\q1\n\\v 2 Line c\n\\q2 line d\n'
        );
        expectWholeVerse(root, '1');
        expectWholeVerse(root, '2');
    });

    test('a heading between verses is outside the verse divs', () => {
        const root = renderUsfm('\\c 1\n\\p\n\\v 1 One.\n\\s1 Head\n\\p\n\\v 2 Two.\n');
        expect(verseDiv(root.querySelector('div.s')!)).toBeNull();
        expectWholeVerse(root, '1');
        expectWholeVerse(root, '2');
    });

    // BUG (render-sofria only; legacy has no whole-verse divs): when a paragraph continues
    // a verse and then starts another, endParagraph sees one verse started in it and wraps
    // the whole paragraph in that verse's div, so the continued text belongs to the wrong
    // verse (shaded with it on hover, and media placed "before" it lands mid-verse).
    // When the paragraph starts two or more verses, the continued text is in no verse div.
    test.fails.each([
        ['continues verse 1, starts verse 2', '\\p\n\\v 1 One a.\n\\p One b.\n\\v 2 Two.'],
        [
            'continues verse 1 over two paragraphs, starts verse 2',
            '\\p\n\\v 1 One a.\n\\p One b.\n\\p One c.\n\\v 2 Two.'
        ],
        [
            'continues verse 2 of a multi-verse paragraph, starts verse 3',
            '\\p\n\\v 1 One.\n\\v 2 Two a.\n\\p Two b.\n\\v 3 Three.'
        ],
        [
            'continues verse 1, starts verses 2 and 3',
            '\\p\n\\v 1 One a.\n\\p One b.\n\\v 2 Two.\n\\v 3 Three.'
        ]
    ])('paragraph that %s: every phrase is in its own verse div', (_name, body) => {
        const root = renderUsfm(`\\c 1\n${body}\n`);
        expect(misplacedPhrases(root)).toEqual([]);
    });
});

describe('generic character markers', () => {
    test.each([
        'add',
        'bd',
        'it',
        'nd',
        'sig',
        'bk',
        'ord',
        'qs',
        'tl',
        'dc',
        'em',
        'no',
        'k',
        'pn'
    ])('\\%s renders span.%s around its text', (marker) => {
        const root = renderUsfm(chapter(`\\v 1 before \\${marker} inside\\${marker}* after`));
        const span = root.querySelector(`span.${marker}`);
        expect(span?.textContent).toBe('inside');
    });

    test('nested \\+nd inside \\add', () => {
        const root = renderUsfm(chapter('\\v 1 \\add outer \\+nd LORD\\+nd* text\\add*'));
        expect(root.querySelector('span.add span.nd')?.textContent).toBe('LORD');
    });

    test('wrappers contain no block elements', () => {
        const root = renderUsfm(chapter('\\v 1 \\it jiyan\\it*'));
        expect(root.querySelector('span.it div')).toBeNull();
    });

    test('wrapper with phrase breaks is split', () => {
        const root = renderUsfm(chapter('\\v 1 \\it before, after\\it*'), {
            hasAudio: true,
            bibleBook: true
        });
        expect(root.querySelectorAll('div span.it').length).toBe(2);
    });
});

describe('words of Jesus', () => {
    const usfm = chapter('\\v 1 He said, \\wj Follow me.\\wj*');
    test('red letters on → span.wj', () => {
        expect(renderUsfm(usfm, { redLetters: true }).querySelector('span.wj')?.textContent).toBe(
            'Follow me.'
        );
    });
    test('red letters off → no span.wj, text kept', () => {
        const root = renderUsfm(usfm, { redLetters: false });
        expect(root.querySelector('span.wj')).toBeNull();
        expect(root.textContent).toContain('Follow me.');
    });
});

describe('footnotes', () => {
    test('\\f renders caller sup and hidden content', () => {
        const root = renderUsfm(chapter('\\v 1 Text\\f + \\fr 1:1 \\ft A note.\\f* more.'));
        const graft = root.querySelector('span[data-graft]');
        expect(graft?.querySelector('sup.footnote')?.textContent).toBe('a ');
        const content = graft?.querySelector(`div[id="${graft.getAttribute('data-graft')}"]`);
        expect(content?.querySelector('span.ft')?.textContent).toContain('A note.');
    });
});

describe('tables', () => {
    test('\\tr/\\tc render table cells', () => {
        const root = renderUsfm(
            chapter('\\v 1 Table:\n\\tr \\tc1 A \\tc2 B \\tc3 C\n\\tr \\tc1 D \\tc2 E \\tc3 F')
        );
        const cells = [...root.querySelectorAll('table td')].map((td) => td.textContent?.trim());
        expect(cells).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
    });

    test('\\tr/\\tc render table cells with tc1-2 in row 2', () => {
        const root = renderUsfm(
            chapter('\\v 1 Table:\n\\tr \\tc1 A \\tc2 B \\tc3 C\n\\tr \\tc1-2 D E \\tc3 F')
        );
        const cells = [...root.querySelectorAll('table td')].map((td) => td.textContent?.trim());
        expect(cells).toEqual(['A', 'B', 'C', 'D E', 'F']);
    });

    test('\\tr/\\tc render table cells with tc2-3 in row 2', () => {
        const root = renderUsfm(
            chapter('\\v 1 Table:\n\\tr \\tc1 A \\tc2 B \\tc3 C\n\\tr \\tc1 D \\tc2-3 E F')
        );
        const cells = [...root.querySelectorAll('table td')].map((td) => td.textContent?.trim());
        expect(cells).toEqual(['A', 'B', 'C', 'D', 'E F']);
    });

    test('\\tr/\\tc render table cells with tc1-2 in row 1', () => {
        const root = renderUsfm(
            chapter('\\v 1 Table:\n\\tr \\tc1-2 A B \\tc3 C\n\\tr \\tc1 D \\tc2 E \\tc3 F')
        );
        const cells = [...root.querySelectorAll('table td')].map((td) => td.textContent?.trim());
        expect(cells).toEqual(['A B', 'C', 'D', 'E', 'F']);
    });

    // see https://github.com/Proskomma/proskomma-json-tools/issues/69
    describe('multiple tables', () => {
        const render = (separator: string) =>
            renderUsfm(
                chapter(
                    `\\v 1 Table:\n\\tr \\tc A \\tc B\n${separator}\n\\s1 Header\n\\tr \\tc C \\tc D`
                )
            );

        test('two tables with intervening empty paragraph', () => {
            const root = render('\\p');
            expect(root.querySelectorAll('table').length).toBe(2);
            expect(root.querySelectorAll('table div.s').length).toBe(0);
        });

        test('two tables with intervening break', () => {
            const root = render('\\b');
            expect(root.querySelectorAll('table').length).toBe(2);
            expect(root.querySelectorAll('table div.s').length).toBe(0);
        });

        describe('two tables with intervening paragraph', () => {
            const root = render('\\p abc');
            const tables = root.querySelectorAll('table');
            const para = root.querySelectorAll('div.p')[1];

            test('two tables, no section heading inside', () => {
                expect(tables.length).toBe(2);
                expect(root.querySelectorAll('table div.s').length).toBe(0);
                expect(para?.textContent).toBe('abc');
            });

            // BUG: renderer appends the paragraph to the open verse div, ahead of the first table
            test.fails('paragraph is between tables', () => {
                const table0 = para!.compareDocumentPosition(tables[0]);
                const table1 = para!.compareDocumentPosition(tables[1]);
                expect(
                    table0 & Node.DOCUMENT_POSITION_PRECEDING &&
                        table1 & Node.DOCUMENT_POSITION_FOLLOWING
                ).toBeTruthy();
            });
        });
    });

    describe('headers', () => {
        const root = renderUsfm(
            chapter('\\v 1 Table:\n\\tr \\th A \\th B\n\\tr \\tc C \\tc D\n\\tr \\th E \\th F')
        );

        test('cells are rendered as cells', () => {
            expect(
                Array.from(root.querySelectorAll('table td')).map((el) => el.textContent?.trim())
            ).toEqual(['C', 'D']);
        });

        test('headers are rendered as headers', () => {
            expect(
                Array.from(root.querySelectorAll('table th')).map((el) => el.textContent?.trim())
            ).toEqual(['A', 'B', 'E', 'F']);
        });

        test('header rows are in order relative to content rows', () => {
            expect(
                Array.from(root.querySelectorAll('table th, table td')).map((el) =>
                    el.textContent?.trim()
                )
            ).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
        });
    });
});

describe('\\jmp links', () => {
    test('https href renders a.web-link', () => {
        const root = renderUsfm(chapter('\\v 1 See \\jmp site|href="https://example.org"\\jmp*.'));
        const a = root.querySelector('a.web-link');
        expect(a?.getAttribute('href')).toBe('https://example.org');
        expect(a?.textContent).toBe('site');
    });
    test('javascript: href does not render a link', () => {
        const root = renderUsfm(chapter('\\v 1 See \\jmp bad|href="javascript:alert(1)"\\jmp*.'));
        expect(root.querySelector('a[href^="javascript:alert"]')).toBeNull();
        expect(root.textContent).toContain('bad');
    });
});

describe('SAB SFM extensions (via convert filters)', () => {
    test('\\c_XXX character style renders span.c_XXX', () => {
        const root = renderUsfm(chapter('\\v 1 plain \\c_red styled text\\c_red* plain'));
        expect(root.querySelector('span.c_red')?.textContent).toBe(' styled text');
    });

    test('\\p_XXX paragraph style adds the class to the paragraph', () => {
        const root = renderUsfm('\\c 1\n\\p_callout\n\\v 1 Boxed text.\n');
        expect(root.querySelector('div.p_callout')?.textContent).toContain('Boxed text.');
    });

    test('\\zuli1 marks the paragraph as a list item', () => {
        const root = renderUsfm(
            '\\c 1\n\\p\n\\v 1 Intro.\n\\zuli1 First item\n\\zuli1 Second item\n'
        );
        const items = [...root.querySelectorAll('div.list-item')].map((d) => d.textContent?.trim());
        expect(items).toEqual(['First item', 'Second item']);
    });

    describe('ordered lists', () => {
        // \zon# N sets the start number; each \zoli# becomes a \nb paragraph numbered by
        // counter-set and indented by level
        const list = (body: string) => renderUsfm(`\\c 1\n\\p\n\\v 1 Intro.\n${body}\n`);
        const items = (root: Element) =>
            [...root.querySelectorAll('div.list-item')].map((d) => {
                const style = (d as HTMLElement).style;
                return [
                    d.textContent?.trim(),
                    style.getPropertyValue('counter-set'),
                    style.paddingInlineStart
                ];
            });

        test('\\zoli1 renders numbered list items starting at 1', () => {
            const root = list('\\zoli1 One\n\\zoli1 Two');
            expect(root.querySelectorAll('div.nb.list-item.list-decimal.list-inside').length).toBe(
                2
            );
            expect(items(root)).toEqual([
                ['One', 'list-item 1', '1rem'],
                ['Two', 'list-item 2', '1rem']
            ]);
        });

        test('\\zon1 sets the start number', () => {
            expect(items(list('\\zon1 10\n\\zoli1 One\n\\zoli1 Two'))).toEqual([
                ['One', 'list-item 10', '1rem'],
                ['Two', 'list-item 11', '1rem']
            ]);
        });

        test('several \\zoli1 on one line become separate items', () => {
            expect(items(list('\\zoli1 One \\zoli1 Two')).map(([text]) => text)).toEqual([
                'One',
                'Two'
            ]);
        });

        test('\\zoli2 is indented and numbered separately, restarting under each \\zoli1', () => {
            const root = list('\\zoli1 A\n\\zoli2 A1\n\\zoli2 A2\n\\zoli1 B\n\\zoli2 B1');
            expect(items(root)).toEqual([
                ['A', 'list-item 1', '1rem'],
                ['A1', 'list-item 1', '3rem'],
                ['A2', 'list-item 2', '3rem'],
                ['B', 'list-item 2', '1rem'],
                ['B1', 'list-item 1', '3rem']
            ]);
        });

        test('\\zon2 sets the start number of a nested list', () => {
            expect(items(list('\\zoli1 A\n\\zon2 5\n\\zoli2 A1\n\\zoli2 A2'))).toEqual([
                ['A', 'list-item 1', '1rem'],
                ['A1', 'list-item 5', '3rem'],
                ['A2', 'list-item 6', '3rem']
            ]);
        });

        test('\\zon1 1 restarts the numbering', () => {
            const numbers = items(list('\\zoli1 A\n\\zoli1 B\n\\zon1 1\n\\zoli1 C'));
            expect(numbers.map(([, counter]) => counter)).toEqual([
                'list-item 1',
                'list-item 2',
                'list-item 1'
            ]);
        });

        // Only \zon restarts a list: numbering carries on across other paragraphs and verses
        test('numbering continues after an intervening paragraph', () => {
            const root = list('\\zoli1 A\n\\zoli1 B\n\\p\n\\v 2 Middle.\n\\zoli1 C');
            expect(items(root).map(([, counter]) => counter)).toEqual([
                'list-item 1',
                'list-item 2',
                'list-item 3'
            ]);
        });

        test('character markup stays inside the list item', () => {
            const item = list('\\zoli1 A \\bd bold\\bd* text').querySelector('div.list-item');
            expect(item?.querySelector('span.bd')?.textContent).toBe('bold');
            expect(item?.textContent).toBe('A bold text');
        });

        test('a verse starting in a list item puts its verse number in the item', () => {
            const item = list('\\zoli1 A\n\\zoli1 \\v 2 B').querySelectorAll('div.list-item')[1];
            expect(item.querySelector('span.v')?.textContent).toBe('2');
            expect(item.closest('[data-verse="2"]')).not.toBeNull();
        });
    });

    test('markdown [label](GEN.1.2) becomes an internal reference link', () => {
        const root = renderUsfm(chapter('\\v 1 See [next verse](GEN.1.2) here.'));
        const a = root.querySelector('a.markdown_ref-link');
        expect(a?.textContent).toBe('next verse');
        const ref: AnchorReference = JSON.parse(a!.getAttribute('data-start-ref')!);
        expect(ref.reference).toBe('C01.GEN.1.2');
        expect(ref.docSet).toBe('eng_C01');
    });
});

// Footnotes adapted from real projects (\add is not valid inside notes in USFM 3.1)
describe('nested markup inside footnotes', () => {
    const renderNote = (note: string) => {
        const root = renderUsfm(chapter(`\\v 1 Text${note} more.`));
        const graft = root.querySelector('span[data-graft]')!;
        const content = graft.querySelector(`div[id="${graft.getAttribute('data-graft')}"]`)!;
        return { root, content };
    };

    test.each([
        ['it', '\\f + \\fr 3:20 \\fq Hewa \\ft bi îbranî \\+it jiyan\\+it* e.\\f*', 'jiyan'],
        ['nd', '\\f + \\fr 1:6 \\ft hinanggan \\+nd Apu Dios\\+nd*.\\f*', 'Apu Dios'],
        ['w', '\\f + \\fr 1:1 \\ft bnêre \\+w Yahweh\\+w*\\f*', 'Yahweh']
    ])('\\+%s inside \\ft stays inside the footnote content', (marker, note, inner) => {
        const { root, content } = renderNote(note);
        expect(content.querySelector(`span.ft span.${marker}`)?.textContent).toBe(inner);
        expect(content.querySelector('div.seltxt')).toBeNull();
        // the footnote must not consume a main-text phrase id
        const phrases = [...root.querySelectorAll('div.seltxt')].map((d) => d.id);
        expect(phrases).toEqual(['1a', '1b']);
    });

    test('nested markup inside \\ft contains no block elements', () => {
        const { content } = renderNote('\\f + \\ft bi îbranî \\+it jiyan\\+it* e.\\f*');
        expect(content.querySelector('span.it div')).toBeNull();
    });
});

describe('glossary words', () => {
    test("Strong's numbers are stripped from \\w", () => {
        const root = renderUsfm(chapter('\\v 1 \\w In|strong="H0430"\\w* the beginning'));
        expect(root.querySelector('span.w')).toBeNull();
        expect(root.textContent).toContain('In the beginning');
    });

    test('glossary words are present', () => {
        const root = renderUsfm(chapter('\\v 1 fruit from the \\w tree\\w*'), {
            traits: { 'has-glossary': true },
            settings: { 'glossary-words': true },
            bcGlossary: ['tree']
        });
        expect(root.querySelector('span.glossary')?.textContent).toEqual('tree');
        expect(root.querySelector('span.glossary')?.getAttribute('data-match')).toBeNull();
    });

    test('glossary words use lemma', () => {
        const root = renderUsfm(chapter('\\v 1 fruit from the \\w trees|tree\\w*'), {
            traits: { 'has-glossary': true },
            settings: { 'glossary-words': true },
            bcGlossary: ['tree']
        });
        expect(root.querySelector('span.glossary')?.textContent).toEqual('trees');
        expect(
            root.querySelector('span.glossary a[data-match]')?.getAttribute('data-match')
        ).toEqual('tree');
    });
});

// https://docs.usfm.bible/usfm/3.1/para/titles-sections/index.html (\mt# and \mte# are titles)
describe('headings', () => {
    const heading = (markers: string) => renderUsfm(`\\c 1\n${markers}\n\\p\n\\v 1 Text.\n`);

    test('\\s1 renders div.s with an id', () => {
        const root = heading('\\s1 The Creation');
        const s = root.querySelector('div.s');
        expect(s?.id).toBe('s1');
        expect(s?.textContent).toBe('The Creation');
    });

    test('\\s2-\\s4 keep their level in the class', () => {
        const root = heading('\\s2 Two\n\\s3 Three\n\\s4 Four');
        expect(root.querySelector('div.s2')?.textContent).toBe('Two');
        expect(root.querySelector('div.s3')?.textContent).toBe('Three');
        expect(root.querySelector('div.s4')?.textContent).toBe('Four');
    });

    test('ids count headings by marker prefix, not by level (as legacy did)', () => {
        const root = heading('\\s1 First\n\\s2 Second\n\\s1 Third');
        const ids = [...root.querySelectorAll('div.s, div.s2')].map((d) => d.id);
        expect(ids).toEqual(['s1', 's2', 's3']);
    });

    test('\\ms1 and \\mr render major section heading and range', () => {
        const root = heading('\\ms1 Book One\n\\mr (Psalms 1–41)');
        expect(root.querySelector('div.ms#ms1')?.textContent).toBe('Book One');
        expect(root.querySelector('div.mr#mr1')?.textContent).toBe('(Psalms 1–41)');
    });

    test('\\sr renders section range', () => {
        const root = heading('\\s1 Head\n\\sr (1:1-5)');
        expect(root.querySelector('div.sr#sr1')?.textContent).toBe('(1:1-5)');
    });

    test('\\r renders parallel references', () => {
        const root = heading('\\s1 Head\n\\r (John 1:1-3)');
        expect(root.querySelector('div.r#r1')?.textContent).toBe('(John 1:1-3)');
    });

    test('\\sp renders speaker identification', () => {
        const root = heading('\\sp Lover');
        expect(root.querySelector('div.sp#sp1')?.textContent).toBe('Lover');
    });

    test('a heading mid-chapter is placed between the verses', () => {
        const root = renderUsfm('\\c 1\n\\p\n\\v 1 One.\n\\s1 Mid\n\\p\n\\v 2 Two.\n');
        const s = root.querySelector('div.s')!;
        expect(s.previousElementSibling?.getAttribute('data-verse')).toBe('1');
        expect(s.nextElementSibling?.getAttribute('data-verse')).toBe('2');
    });

    test('empty \\s5 (translationStudio chunk marker) renders nothing', () => {
        const root = renderUsfm('\\c 1\n\\s5\n\\p\n\\v 1 One.\n\\s5\n\\p\n\\v 2 Two.\n');
        expect(root.querySelector('div.s5')).toBeNull();
        const verses = [...root.querySelectorAll('span.v')].map((v) => v.textContent);
        expect(verses).toEqual(['1', '2']);
    });

    test('\\d renders a descriptive title before verse 1', () => {
        const root = renderUsfm('\\c 1\n\\d A psalm of David.\n\\q1\n\\v 1 Text.\n');
        const d = root.querySelector('div.d')!;
        expect(d.textContent).toBe('A psalm of David.');
        expect(d.nextElementSibling?.getAttribute('data-verse')).toBe('1');
    });

    test('\\d before verse 1 is not selectable', () => {
        const root = renderUsfm('\\c 1\n\\d A psalm of David.\n\\q1\n\\v 1 Text.\n');
        const d = root.querySelector('div.d')!;
        expect(d.querySelector('.seltxt')).toBeNull();
        expect(d.querySelector('[data-verse]')).toBeNull();
        expect(root.querySelector('[id^="none"]')).toBeNull();
        expect(root.querySelector('div[data-verse="1"] div.seltxt')?.textContent).toContain(
            'Text.'
        );
    });

    test('text in a paragraph before verse 1 is not selectable', () => {
        const root = renderUsfm('\\c 1\n\\p Before any verse.\n\\v 1 Text.\n');
        expect(root.querySelector('[id^="none"]')).toBeNull();
        const selectable = [...root.querySelectorAll('div.seltxt')].map((d) => d.textContent);
        expect(selectable.join('')).not.toContain('Before any verse.');
    });

    test('\\d after a verse is not selectable', () => {
        const root = renderUsfm('\\c 1\n\\p\n\\v 1 One.\n\\d Mid desc\n\\p\n\\v 2 Two.\n');
        const d = root.querySelector('div.d')!;
        expect(d.textContent).toContain('Mid desc');
        expect(d.querySelector('.seltxt')).toBeNull();
    });

    test('\\d containing \\v 1 puts verse 1 inside the title', () => {
        const root = renderUsfm('\\c 1\n\\d \\v 1 A psalm of David.\n\\q1\n\\v 2 Text.\n');
        expect(root.querySelector('div.d span.v')?.textContent).toBe('1');
        expect(root.querySelector('div.d')?.textContent).toContain('A psalm of David.');
        const verse = root.querySelector('[data-verse="1"][data-phrase="a"]');
        expect(verse).not.toBe(null);
        expect(verse?.classList.contains('seltxt')).toBe(true);
    });

    test('\\cd renders a chapter description', () => {
        const root = heading('\\cd About the chapter.');
        expect(root.querySelector('div.cd')?.textContent).toBe('About the chapter.');
    });

    test.each([
        ['nd', 'Praise the \\nd Lord\\nd*', 'Lord', 'Praise the Lord'],
        ['it', 'The \\it Holy\\it* Land', 'Holy', 'The Holy Land'],
        ['w', 'The \\w Lord\\w* speaks', 'Lord', 'The Lord speaks']
    ])('\\%s inside \\s1 renders span.%s in the heading', (marker, content, inner, full) => {
        const s = heading(`\\s1 ${content}`).querySelector('div.s')!;
        expect(s.querySelector(`span.${marker}`)?.textContent).toBe(inner);
        expect(s.textContent).toBe(full);
    });

    test('character markup inside a heading contains no block elements', () => {
        const s = heading('\\s1 Praise the \\nd Lord\\nd*').querySelector('div.s')!;
        expect(s.querySelector('span.nd div')).toBeNull();
    });

    test('footnote inside \\s1 stays in the heading', () => {
        const s = heading('\\s1 Heading\\f + \\fr 1:1 \\ft Note.\\f* end').querySelector('div.s')!;
        const graft = s.querySelector('span[data-graft]')!;
        expect(graft.querySelector('sup.footnote')).not.toBeNull();
        const content = graft.querySelector(`div[id="${graft.getAttribute('data-graft')}"]`);
        expect(content?.querySelector('span.ft')?.textContent).toBe('Note.');
        expect(s.querySelector(':scope > div.txs:last-child')?.textContent).toBe(' end');
    });

    test('\\xt inside \\r keeps its position in the text', () => {
        const r = heading('\\s1 Head\n\\r (\\xt Genesis 1:1\\xt*)').querySelector('div.r');
        expect(r?.textContent).toBe('(Genesis 1:1)');
    });

    describe('\\x inside \\s1', () => {
        const render = (ref: string) =>
            renderUsfm(chapter(`\\s1 Header \\x + \\xo 1:1 \\xt ${ref}\\x*`));
        test('\\x renders caller sup and hidden content', () => {
            const root = render('Genesis 1:1');
            const graft = root.querySelector('span[data-graft]');
            expect(graft?.querySelector('sup.footnote')?.textContent).toBe('a ');
            const content = graft?.querySelector(`div[id="${graft.getAttribute('data-graft')}"]`);
            expect(content?.querySelector('span.xt')?.textContent).toContain('Genesis 1:1');
        });

        test('\\xt renders with link for valid book', () => {
            const root = render('Genesis 1:1');
            expect(root?.querySelector('span.xt a.crossref_ref-link')?.textContent).toContain(
                'Genesis 1:1'
            );
        });
    });

    // \cl occurs ~8.6k times in Scriptoria projects and is currently dropped (legacy has no
    // handling for it either); expected behaviour not decided yet
    test.todo('\\cl chapter label');
    test.todo('\\sd# semantic division renders vertical space');
});

// https://docs.usfm.bible/usfm/3.1/para/titles-sections/index.html (\mt# and \mte#)
describe('titles', () => {
    const chapter1 = '\\c 1\n\\p\n\\v 1 Text.\n';
    const titleBlock = (root: HTMLElement) => root.querySelector('div[data-verse="title"]');

    test('\\mt renders a scroll-item title block before the chapter number', () => {
        const root = renderUsfm(`\\mt Genesis\n${chapter1}`);
        const block = titleBlock(root)!;
        expect(block.classList.contains('scroll-item')).toBe(true);
        expect(block.querySelector('div.mt')?.textContent).toBe('Genesis');
        expect(block.nextElementSibling?.classList.contains('c')).toBe(true);
    });

    test('title block ends with two blank-line spacers', () => {
        const block = titleBlock(renderUsfm(`\\mt1 Genesis\n${chapter1}`))!;
        const tail = [...block.children].slice(-2).map((d) => d.className);
        expect(tail).toEqual(['b', 'b']);
    });

    test('\\mt1 uses class mt (Proskomma normalizes the 1)', () => {
        const block = titleBlock(renderUsfm(`\\mt1 Genesis\n${chapter1}`))!;
        expect(block.querySelector('div.mt')?.textContent).toBe('Genesis');
        expect(block.querySelector('div.mt1')).toBeNull();
    });

    test('\\mt2-\\mt4 keep their level and source order', () => {
        const root = renderUsfm(
            `\\mt2 The Book of\n\\mt1 Genesis\n\\mt3 or Beginnings\n\\mt4 small\n${chapter1}`
        );
        const lines = [...titleBlock(root)!.querySelectorAll('div[class^="mt"]')].map((d) => [
            d.className,
            d.textContent
        ]);
        expect(lines).toEqual([
            ['mt2', 'The Book of'],
            ['mt', 'Genesis'],
            ['mt3', 'or Beginnings'],
            ['mt4', 'small']
        ]);
    });

    test('title text is not a selectable phrase', () => {
        const block = titleBlock(renderUsfm(`\\mt1 Genesis\n${chapter1}`))!;
        expect(block.querySelector('.seltxt')).toBeNull();
    });

    test('title only renders with chapter 1', () => {
        const root = renderUsfm(`\\mt1 Genesis\n${chapter1}\\c 2\n\\p\n\\v 1 Two.\n`, {
            chapter: '2'
        });
        expect(titleBlock(root)).toBeNull();
        expect(root.querySelector('div.c')?.textContent).toBe('2');
    });

    test('title renders with the introduction', () => {
        const root = renderUsfm(`\\mt1 Genesis\n\\ip Intro.\n${chapter1}`, {
            hackRenderIntro: true
        });
        expect(titleBlock(root)?.querySelector('div.mt')?.textContent).toBe('Genesis');
        expect(root.querySelector('div.ip')?.textContent).toBe('Intro.');
    });

    test('title renders in a non-Bible book', () => {
        const root = renderUsfm(`\\mt1 Glossary\n${chapter1}`, { bibleBook: false });
        expect(titleBlock(root)?.querySelector('div.mt')?.textContent).toBe('Glossary');
    });

    test('footnote inside \\mt1 stays in the title', () => {
        const mt = titleBlock(
            renderUsfm(`\\mt1 Genesis\\f + \\fr 0:0 \\ft Title note.\\f*\n${chapter1}`)
        )!.querySelector('div.mt')!;
        const graft = mt.querySelector('span[data-graft]')!;
        expect(graft.querySelector('sup.footnote')).not.toBeNull();
        const content = graft.querySelector(`div[id="${graft.getAttribute('data-graft')}"]`);
        expect(content?.querySelector('span.ft')?.textContent).toBe('Title note.');
    });

    test('character markup inside \\mt1 renders its text once', () => {
        const mt = titleBlock(renderUsfm(`\\mt1 The \\it Good\\it* News\n${chapter1}`))!;
        expect(mt.querySelector('span.it')?.textContent).toBe('Good');
        expect(mt.querySelector('div.mt')?.textContent).toBe('The Good News');
    });

    // \mte is dropped wherever it appears (legacy has no handling either). ~200 uses in
    // Scriptoria projects, almost all placed before \c 1 rather than at the end of the book
    test.todo('\\mte main title at ending');
});

// https://docs.usfm.bible/usfm/3.1.1/para/introductions/index.html
// The introduction is only rendered when the view asks for it (hackRenderIntro), and then
// only the introduction is rendered, not the chapter.
describe('introductions', () => {
    const chapter1 = '\\c 1\n\\p\n\\v 1 Text.\n';
    const intro = (markers: string) =>
        renderUsfm(`${markers}\n${chapter1}`, { hackRenderIntro: true });

    test('introduction is not rendered with the chapter', () => {
        const root = renderUsfm(`\\ip Intro para.\n${chapter1}`);
        expect(root.querySelector('div.ip')).toBeNull();
        expect(root.querySelector('div.c')?.textContent).toBe('1');
    });

    test('chapter is not rendered with the introduction', () => {
        const root = intro('\\ip Intro para.');
        expect(root.querySelector('div.ip')?.textContent).toBe('Intro para.');
        expect(root.querySelector('div.c')).toBeNull();
        expect(root.querySelector('span.v')).toBeNull();
    });

    test.each(['ip', 'ipi', 'im', 'imi', 'ipq', 'imq', 'ipr', 'iex'])(
        '\\%s renders div.%s',
        (marker) => {
            const root = intro(`\\${marker} Some text.`);
            expect(root.querySelector(`div.${marker}`)?.textContent).toBe('Some text.');
        }
    );

    test('\\iq# and \\ili# keep their level (Proskomma normalizes the 1)', () => {
        const root = intro('\\iq1 Line one\n\\iq2 Line two\n\\ili1 Item one\n\\ili2 Item two');
        expect(root.querySelector('div.iq')?.textContent).toBe('Line one');
        expect(root.querySelector('div.iq2')?.textContent).toBe('Line two');
        expect(root.querySelector('div.ili')?.textContent).toBe('Item one');
        expect(root.querySelector('div.ili2')?.textContent).toBe('Item two');
    });

    test('\\ib renders div.ib', () => {
        const root = intro('\\ip Before.\n\\ib\n\\ip After.');
        const ib = root.querySelector('div.ib')!;
        expect(ib.previousElementSibling?.textContent).toBe('Before.');
        expect(ib.nextElementSibling?.textContent).toBe('After.');
    });

    test('\\is1 and \\is2 render as headings with ids', () => {
        const root = intro('\\is1 Section\n\\ip Text.\n\\is2 Sub section');
        expect(root.querySelector('div.is#is1')?.textContent).toBe('Section');
        expect(root.querySelector('div.is2#is2')?.textContent).toBe('Sub section');
    });

    test('\\imt# renders in a title block', () => {
        const root = intro('\\imt1 Introduction\n\\imt2 to Genesis\n\\ip Text.');
        const block = root.querySelector('div[data-verse="title"]')!;
        expect(block.querySelector('div.imt')?.textContent).toBe('Introduction');
        expect(block.querySelector('div.imt2')?.textContent).toBe('to Genesis');
    });

    test('\\mt# title block comes before the \\imt# title block', () => {
        const root = intro('\\mt1 Genesis\n\\imt1 Introduction\n\\ip Text.');
        const blocks = [...root.querySelectorAll('div[data-verse="title"]')];
        expect(blocks.map((b) => b.textContent)).toEqual(['Genesis', 'Introduction']);
    });

    test('\\iot and \\io1-\\io3 render the outline with \\ior references', () => {
        const root = intro(
            '\\iot Outline\n\\io1 Part one \\ior (1:1-3)\\ior*\n\\io2 Sub part \\ior 1:4\\ior*\n\\io3 Deep'
        );
        expect(root.querySelector('div.iot#iot1')?.textContent).toBe('Outline');
        expect(root.querySelector('div.io')?.textContent).toBe('Part one (1:1-3)');
        expect(root.querySelector('div.io span.ior')?.textContent).toBe('(1:1-3)');
        expect(root.querySelector('div.io2 span.ior')?.textContent).toBe('1:4');
        expect(root.querySelector('div.io3')?.textContent).toBe('Deep');
    });

    test('\\ie renders nothing', () => {
        const root = intro('\\ip Text.\n\\ie');
        expect(root.querySelector('div.ie')).toBeNull();
        expect(root.querySelector('div.ip')?.textContent).toBe('Text.');
    });

    test('introduction text is not selectable and uses +N ids (as legacy did)', () => {
        const root = intro('\\is1 Section\n\\ip One. Two.\n\\ip Three.');
        expect(root.querySelector('.seltxt')).toBeNull();
        const ids = [...root.querySelectorAll('div.txs')].map((d) => d.id);
        expect(ids.every((id) => /^\+\d+$/.test(id))).toBe(true);
        expect(new Set(ids).size).toBe(ids.length);
    });

    test.each([
        ['bk', 'The \\bk Book\\bk* says', 'Book'],
        ['k', 'A \\k keyword\\k* here', 'keyword'],
        ['iqt', 'He said \\iqt quoted\\iqt* there', 'quoted']
    ])('\\%s inside \\ip renders span.%s', (marker, content, inner) => {
        const ip = intro(`\\ip ${content}`).querySelector('div.ip')!;
        expect(ip.querySelector(`span.${marker}`)?.textContent).toBe(inner);
    });

    test('\\xt inside \\ip renders a reference link', () => {
        const ip = intro('\\ip See \\xt Genesis 1:1\\xt*.').querySelector('div.ip')!;
        expect(ip.querySelector('span.xt a.crossref_ref-link')?.textContent).toBe('Genesis 1:1');
        expect(ip.textContent).toBe('See Genesis 1:1.');
    });

    test('footnote inside \\ip stays in the paragraph', () => {
        const ip = intro('\\ip Para\\f + \\fr 0:0 \\ft Note.\\f* end.').querySelector('div.ip')!;
        const graft = ip.querySelector('span[data-graft]')!;
        expect(graft.querySelector('sup.footnote')).not.toBeNull();
        const content = graft.querySelector(`div[id="${graft.getAttribute('data-graft')}"]`);
        expect(content?.querySelector('span.ft')?.textContent).toBe('Note.');
    });

    test('\\ior contains no block elements', () => {
        const root = intro('\\io1 Part one \\ior (1:1-3)\\ior*');
        expect(root.querySelector('span.ior div')).toBeNull();
    });

    // \ipc is new in USFM 3.1.1 and Proskomma does not support it. Not needed yet: SAB writes
    // \ipc as \pc in the PWA data files. Only 1 Scriptoria project uses \ipc.
    test.todo('\\ipc renders div.ipc');

    // \imte# (~260 uses) becomes an introEndTitle graft in Proskomma, which is not handled
    test.todo('\\imte# introduction ending title');
});

// \fig: https://docs.usfm.bible/usfm/3.1/char/features/fig.html
// Image src is not checked: it comes from an import.meta.glob of src/gen-assets/illustrations,
// which is gitignored and empty in CI.
describe('illustrations', () => {
    const imageBlock = (el: Element | null | undefined) => el?.querySelector('div.image-block');
    const caption = (el: Element | null | undefined) =>
        imageBlock(el)?.querySelector('div.caption span.caption')?.textContent;

    // The image block checks its src with a HEAD request and hides itself if that fails
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    beforeEach(() => vi.stubGlobal('fetch', fetchMock));
    afterEach(() => {
        vi.unstubAllGlobals();
        fetchMock.mockClear();
    });

    describe('\\fig in the text', () => {
        const twoParagraphs = (fig: string) =>
            `\\c 1\n\\p\n\\v 1 Text ${fig} more.\n\\v 2 Two.\n\\p\n\\v 3 Three.\n`;

        test('USFM 3 \\fig renders an image block with its caption', () => {
            const root = renderUsfm(
                twoParagraphs('\\fig A caption|src="pic.jpg" size="col"\\fig*')
            );
            expect(imageBlock(root)?.querySelector('span.image img')).not.toBeNull();
            expect(caption(root)).toBe('A caption');
        });

        test('caption text is not part of the verse text', () => {
            const root = renderUsfm(twoParagraphs('\\fig A caption|src="pic.jpg"\\fig*'));
            expect(root.querySelector('div[data-verse="1"] div.seltxt')?.textContent).toBe(
                'Text more. '
            );
        });

        test('\\fig is moved to the end of its paragraph (convert moveFigureToNextNonVerseMarker)', () => {
            const root = renderUsfm(twoParagraphs('\\fig A caption|src="pic.jpg"\\fig*'));
            const block = imageBlock(root)!;
            expect(block.previousElementSibling?.id).toBe('bookmarks2');
            expect(block.parentElement?.textContent).toContain('Two.');
        });

        test('USFM 3 \\fig without a caption renders no caption', () => {
            const root = renderUsfm(twoParagraphs('\\fig |src="pic.jpg" size="col"\\fig*'));
            expect(imageBlock(root)).not.toBeNull();
            expect(root.querySelector('div.caption')).toBeNull();
            expect(root.textContent).not.toContain('NO_CAPTION');
        });

        test('\\fig whose image file is missing is removed', () => {
            const root = renderUsfm(twoParagraphs('\\fig A caption|src="missing.jpg"\\fig*'));
            expect(imageBlock(root)).toBeFalsy();
            expect(root.querySelector('div[data-verse="1"]')?.textContent).toContain('Text more.');
        });

        test('USFM 2 \\fig renders an image block', () => {
            const root = renderUsfm(
                twoParagraphs('\\fig Heads of barley|pic.png|col||Louise Bass|Barley|1:1\\fig*')
            );
            expect(imageBlock(root)).not.toBeNull();
        });

        // BUG (also in legacy): USFM 2 is DESC|FILE|SIZE|LOC|COPY|CAP|REF. CAP is the printed
        // caption, but the caption shown is DESC. ~5k of ~6.5k \fig in Scriptoria projects use
        // USFM 2 syntax; ~1.8k have an empty DESC, so their caption is lost entirely.
        test.fails.each([
            ['Heads of barley|pic.png|col||Louise Bass|Barley|1:1', 'Barley'],
            ['|pic.png|col|||Kaampono angguru|1.1', 'Kaampono angguru']
        ])('USFM 2 \\fig %s shows the CAP field as caption', (fig, cap) => {
            const root = renderUsfm(twoParagraphs(`\\fig ${fig}\\fig*`));
            expect(caption(root)).toBe(cap);
        });

        test('display-images-in-bible-text off hides \\fig in a Bible book', () => {
            const root = renderUsfm(twoParagraphs('\\fig A caption|src="pic.jpg"\\fig*'), {
                settings: { 'display-images-in-bible-text': 'off' }
            });
            expect(imageBlock(root)).toBeFalsy();
        });

        test('display-images-in-bible-text off still shows \\fig in a non-Bible book', () => {
            const root = renderUsfm(twoParagraphs('\\fig A caption|src="pic.jpg"\\fig*'), {
                bibleBook: false,
                settings: { 'display-images-in-bible-text': 'off' }
            });
            expect(caption(root)).toBe('A caption');
        });

        test('show-illustrations off hides \\fig', () => {
            const root = renderUsfm(twoParagraphs('\\fig A caption|src="pic.jpg"\\fig*'), {
                features: { 'show-illustrations': false }
            });
            expect(imageBlock(root)).toBeFalsy();
            expect(root.textContent).not.toContain('A caption');
        });

        test('image block is hidden when its image cannot be fetched', async () => {
            fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));
            const root = renderUsfm(twoParagraphs('\\fig A caption|src="pic.jpg"\\fig*'));
            await vi.waitFor(() =>
                expect(imageBlock(root)!.getAttribute('style')).toContain('display: none')
            );
            expect(fetchMock).toHaveBeenCalledWith(expect.anything(), { method: 'HEAD' });
        });

        test('zoom-illustrations opens a fullscreen popup on click', () => {
            const root = renderUsfm(twoParagraphs('\\fig A caption|src="pic.jpg"\\fig*'), {
                features: { 'zoom-illustrations': true }
            });
            imageBlock(root)!.querySelector('img')!.click();
            const popup = document.body.querySelector('div.fullscreen-popup');
            expect(popup?.querySelector('img')).not.toBeNull();
            popup!.querySelector<HTMLButtonElement>('button.close-btn')!.click();
            expect(document.body.querySelector('div.fullscreen-popup')).toBeNull();
        });
    });

    describe('illustrations placed by the appDef (config.illustrations)', () => {
        const usfm = '\\c 1\n\\p\n\\v 1 One.\n\\v 2 Two.\n\\p\n\\v 3 Three.\n';
        const placed = (pos: string, ref: string, collection = 'C01') => [
            {
                width: 100,
                height: 100,
                filename: 'pic.jpg',
                placement: { pos, ref, collection, caption: 'Placed' }
            }
        ];

        test('before: placed before the verse div', () => {
            const root = renderUsfm(usfm, { illustrations: placed('before', 'GEN 1:2') });
            const block = imageBlock(root)!;
            expect(caption(root)).toBe('Placed');
            expect(block.nextElementSibling?.getAttribute('data-verse')).toBe('2');
        });

        test('after: placed after the verse bookmarks (ref with dots)', () => {
            const root = renderUsfm(usfm, { illustrations: placed('after', 'GEN.1.2') });
            expect(imageBlock(root)!.previousElementSibling?.id).toBe('bookmarks2');
        });

        test('top: placed before the chapter number', () => {
            const root = renderUsfm(usfm, { illustrations: placed('top', 'GEN 1:1') });
            expect(imageBlock(root)!.nextElementSibling?.classList.contains('c')).toBe(true);
        });

        test('top with drop-cap chapter number: placed before the drop-cap paragraph', () => {
            const root = renderUsfm(usfm, {
                illustrations: placed('top', 'GEN 1:1'),
                features: { 'chapter-number-format': 'drop-cap' }
            });
            expect(imageBlock(root)!.nextElementSibling?.classList.contains('m')).toBe(true);
        });

        test('before verse 1 with drop-cap chapter number: placed before the drop cap', () => {
            const root = renderUsfm(usfm, {
                illustrations: placed('before', 'GEN 1:1'),
                features: { 'chapter-number-format': 'drop-cap' }
            });
            expect(imageBlock(root)!.nextElementSibling?.classList.contains('c-drop')).toBe(true);
        });

        test('bottom: placed after the last verse bookmarks', () => {
            const root = renderUsfm(usfm, { illustrations: placed('bottom', 'GEN 1:1') });
            expect(imageBlock(root)!.previousElementSibling?.id).toBe('bookmarks3');
        });

        test.each([
            ['another collection', placed('before', 'GEN 1:2', 'C02')],
            ['another chapter', placed('before', 'GEN 2:2')],
            ['another book', placed('before', 'EXO 1:2')]
        ])('not placed for %s', (_name, illustrations) => {
            expect(imageBlock(renderUsfm(usfm, { illustrations }))).toBeFalsy();
        });

        test('display-images-in-bible-text off hides placed illustrations', () => {
            const root = renderUsfm(usfm, {
                illustrations: placed('before', 'GEN 1:2'),
                settings: { 'display-images-in-bible-text': 'off' }
            });
            expect(imageBlock(root)).toBeFalsy();
        });
    });
});

// Audio clips are markdown links to .mp3/.wav files, converted to \zaudioc milestones.
// Asset src is only checked for its suffix: it may come from an import.meta.glob of
// src/gen-assets/clips, which is gitignored and empty in CI.
describe('audio clips', () => {
    const audio = {
        files: [
            { name: 'clip one.mp3', src: 'assets' },
            { name: 'remote.wav', src: 'download' },
            { name: 'fcbh.mp3', src: 'fcbh' }
        ],
        sources: {
            assets: { type: 'assets', name: 'Assets' },
            download: { type: 'download', name: 'Web', address: 'https://example.org/audio' },
            fcbh: { type: 'fcbh', name: 'FCBH' }
        }
    };
    const render = (body: string, options: Parameters<typeof renderUsfm>[1] = { audio }) =>
        renderUsfm(chapter(body), options);
    const clipSrcs = (root: Element) =>
        [...root.querySelectorAll('audio')].map((a) => [a.id, a.getAttribute('src')]);

    beforeEach(() => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    test('clip from an assets source renders an audio element and an audioclip link', () => {
        const root = render('\\v 1 Hear [Listen](clip one.mp3) now.');
        const a = root.querySelector('a.audioclip');
        expect(a?.textContent).toBe('Listen');
        expect(a?.getAttribute('href')).toBe('javascript:void(0)');
        const el = a?.previousElementSibling as HTMLAudioElement;
        expect(el.tagName).toBe('AUDIO');
        expect(el.id).toBe('audio001');
        expect(el.getAttribute('preload')).toBe('auto');
        expect(el.getAttribute('src')).toMatch(/clips\/clip one\.mp3$/);
    });

    test('clip from a download source uses the source address', () => {
        const root = render('\\v 1 Hear [Listen](remote.wav) now.');
        expect(clipSrcs(root)).toEqual([['audio001', 'https://example.org/audio/remote.wav']]);
    });

    test('the path in the link is ignored when matching the file', () => {
        const root = render('\\v 1 Hear [Listen](sounds/remote.wav) now.');
        expect(clipSrcs(root)).toEqual([['audio001', 'https://example.org/audio/remote.wav']]);
    });

    test('ids count clips across the text and footnotes', () => {
        const root = render(
            '\\v 1 [A](clip one.mp3)\\f + \\fr 1:1 \\ft Note [B](remote.wav)\\f* and [C](remote.wav)'
        );
        expect(clipSrcs(root).map(([id]) => id)).toEqual(['audio001', 'audio002', 'audio003']);
        expect(root.querySelector('div[data-type="footnote"] a.audioclip')?.textContent).toBe('B');
    });

    test('clicking a clip plays its audio element', () => {
        const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
        const root = render('\\v 1 [A](clip one.mp3) and [B](remote.wav)');
        root.querySelectorAll<HTMLElement>('a.audioclip')[1].click();
        expect(play).toHaveBeenCalledOnce();
        expect(play.mock.contexts[0]).toBe(root.querySelector('audio#audio002'));
    });

    test.each([
        ['a file not in config.audio.files', 'missing.mp3', audio],
        ['an unsupported source type', 'fcbh.mp3', audio],
        ['no config.audio.files', 'clip one.mp3', { sources: {} }]
    ])('%s renders the label as plain text', (_name, file, config) => {
        const root = render(`\\v 1 Hear [Listen](${file}) now.`, { audio: config });
        expect(root.querySelector('audio')).toBeNull();
        expect(root.querySelector('a')).toBeNull();
        expect(root.querySelector('div.p')?.textContent).toContain('Hear Listen now.');
    });

    // BUG (also in legacy): convertMarkdown wraps the \zaudioc milestone in spaces, so
    // punctuation after a clip is pushed away from it ("Listen .")
    test.fails('punctuation directly after a clip is not separated by a space', () => {
        const root = render('\\v 1 Hear [Listen](clip one.mp3).');
        expect(root.querySelector('div.p')?.textContent).toContain('Listen.');
    });
});

// \video ids (converted to \zvideo milestones) and videos placed by the appDef.
// createVideoBlock reads mainFeatures and audio from the mocked $assets/config (appConfig),
// so the keys it uses are reset before each test.
describe('videos', () => {
    const video = (id: string, onlineUrl: string, extra: object = {}) => ({
        id,
        onlineUrl,
        width: 640,
        height: 360,
        thumbnail: `${id}.jpg`,
        filename: `${id}.mp4`,
        title: `Title ${id}`,
        ...extra
    });
    const youtube = video('V1', 'https://www.youtube.com/watch?v=abc');
    const vimeo = video('V2', 'https://vimeo.com/123');
    const hls = video('V3', 'https://example.org/v3.m3u8');
    const local = video('V4', 'https://example.org/v4.mp4', { src: 'local' });
    const videos = [youtube, vimeo, hls, local];

    const blocks = (root: Element) => [...root.querySelectorAll('div.video-block')];
    const container = (block: Element | undefined) => block?.querySelector('div.video-container');
    const onclick = (block: Element | undefined) =>
        block?.querySelector('a')?.getAttribute('onclick');
    const scripts = () => [...document.head.querySelectorAll('script')].map((s) => s.id);

    beforeEach(() => {
        appConfig.mainFeatures = {
            'video-show-titles': true,
            'video-youtube-related-same-channel': false
        };
        appConfig.audio = { sources: { local: { type: 'assets', name: 'Local' } } };
    });

    afterEach(() => {
        document.head.querySelectorAll('script').forEach((s) => s.remove());
    });

    describe('\\video in the text', () => {
        const render = (markers: string, options: Parameters<typeof renderUsfm>[1] = {}) =>
            renderUsfm(`\\c 1\n\\p\n\\v 1 One.\n${markers}\n\\v 2 Two.\n`, {
                videos,
                ...options
            });

        test('a video id from config.videos renders a video block with a play link', () => {
            const block = blocks(render('\\video V1'))[0];
            expect(container(block)?.id).toBe('VIDEO0');
            expect([...container(block)!.classList]).toEqual([
                'video-container',
                'video-YouTube',
                'video-16-9'
            ]);
            expect(onclick(block)).toBe(
                "playOnlineVideo('VIDEO0', 'https://www.youtube.com/watch?v=abc&rel=0'); return false;"
            );
            expect(block.querySelector('span.video-title')?.textContent).toBe('Title V1');
        });

        test('video-youtube-related-same-channel leaves the YouTube url as is', () => {
            appConfig.mainFeatures['video-youtube-related-same-channel'] = true;
            expect(onclick(blocks(render('\\video V1'))[0])).toBe(
                "playOnlineVideo('VIDEO0', 'https://www.youtube.com/watch?v=abc'); return false;"
            );
        });

        test('video-show-titles off hides the title', () => {
            appConfig.mainFeatures['video-show-titles'] = false;
            expect(blocks(render('\\video V1'))[0].querySelector('.video-title')).toBeNull();
        });

        test('a video from an assets source plays the video file', () => {
            expect(onclick(blocks(render('\\video V4'))[0])).toMatch(/^playVideoFile\('VIDEO0', /);
        });

        test('ids count the videos in the text', () => {
            const root = render('\\video V1\n\\v 2 Two.\n\\video V2');
            expect(blocks(root).map((b) => container(b)?.id)).toEqual(['VIDEO0', 'VIDEO1']);
        });

        test.each([
            ['https://vimeo.com/999', 'https://player.vimeo.com/video/999'],
            ['https://www.youtube.com/watch?v=xyz', 'https://www.youtube.com/embed/xyz']
        ])('a url not in config.videos (%s) renders an embedded player', (url, src) => {
            const block = blocks(render(`\\video ${url}`))[0];
            expect(block.querySelector('iframe')?.getAttribute('src')).toBe(src);
        });

        test('the video follows the text of its paragraph', () => {
            const root = render('\\video V1');
            const text = root.querySelector('[data-verse="1"]')!;
            const position = text.compareDocumentPosition(blocks(root)[0]);
            expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        });

        // BUG (also in legacy): addVideoLinks is only given the appDef-placed videos, so an
        // HLS video in the text does not load hls.js
        test.fails('an HLS video loads hls.js', () => {
            render('\\video V3');
            expect(scripts()).toContain('js_hls');
        });
    });

    describe('videos placed by the appDef (config.videos)', () => {
        const usfm = '\\c 1\n\\p\n\\v 1 One.\n\\v 2 Two.\n\\p\n\\v 3 Three.\n';
        const placed = (pos: string, ref: string, v = vimeo, collection = 'C01') => [
            { ...v, placement: { pos, ref, collection } }
        ];

        test('after: placed after the verse bookmarks', () => {
            const root = renderUsfm(usfm, { videos: placed('after', 'GEN 1:2') });
            const block = blocks(root)[0];
            expect(block.previousElementSibling?.id).toBe('bookmarks2');
            expect(container(block)?.classList.contains('video-vimeo')).toBe(true);
        });

        test('before: placed before the verse div (ref with dots)', () => {
            const root = renderUsfm(usfm, { videos: placed('before', 'GEN.1.3') });
            expect(blocks(root)[0].nextElementSibling?.getAttribute('data-verse')).toBe('3');
        });

        test.each([
            ['another collection', placed('after', 'GEN 1:2', vimeo, 'C02')],
            ['another chapter', placed('after', 'GEN 2:2')],
            ['another book', placed('after', 'EXO 1:2')]
        ])('not placed for %s', (_name, placedVideos) => {
            expect(blocks(renderUsfm(usfm, { videos: placedVideos }))).toEqual([]);
        });

        test('loads the video script, and hls.js for an HLS video', () => {
            renderUsfm(usfm, { videos: placed('after', 'GEN 1:2') });
            expect(scripts()).toEqual(['js_video']);
            renderUsfm(usfm, { videos: placed('after', 'GEN 1:2', hls) });
            expect(scripts()).toEqual(['js_video', 'js_hls']);
        });

        test('display-videos-in-bible-text off hides placed videos in a Bible book', () => {
            const root = renderUsfm(usfm, {
                videos: placed('after', 'GEN 1:2'),
                settings: { 'display-videos-in-bible-text': 'off' }
            });
            expect(blocks(root)).toEqual([]);
        });

        test('display-videos-in-bible-text off still shows placed videos in other books', () => {
            const root = renderUsfm(usfm, {
                videos: placed('after', 'GEN 1:2'),
                settings: { 'display-videos-in-bible-text': 'off' },
                bibleBook: false
            });
            expect(blocks(root)).toHaveLength(1);
        });

        test('a placed video and a video in the text get different ids', () => {
            const root = renderUsfm('\\c 1\n\\p\n\\v 1 One.\n\\video V1\n\\v 2 Two.\n', {
                videos: [youtube, ...placed('after', 'GEN 1:2')]
            });
            const ids = blocks(root).map((b) => container(b)?.id);
            expect(ids).toHaveLength(2);
            expect(new Set(ids).size).toBe(2);
        });
    });
});

describe('cross-references', () => {
    const render = (ref: string) =>
        renderUsfm(chapter(`\\v 1 One. \\x + \\xo 1:1 \\xt ${ref}\\x*`));
    test('\\x renders caller sup and hidden content', () => {
        const root = render('Genesis 1:1');
        const graft = root.querySelector('span[data-graft]');
        expect(graft?.querySelector('sup.footnote')?.textContent).toBe('a ');
        const content = graft?.querySelector(`div[id="${graft.getAttribute('data-graft')}"]`);
        expect(content?.querySelector('span.xt')?.textContent).toBe('Genesis 1:1');
    });

    test('\\xt renders with link for valid book', () => {
        const root = render('Genesis 1:1');
        expect(root?.querySelector('span.xt a.crossref_ref-link')?.textContent).toBe('Genesis 1:1');
    });

    test('\\xt renders without link for invalid book', () => {
        const root = render('Matthew 1:1');
        expect(root.querySelector('span.xt a.crossref_ref-link')).toBe(null);
        expect(root.querySelector('span.xt')?.textContent).toBe('Matthew 1:1');
    });

    test('\\xt renders with separate text from link-href', () => {
        const root = render('The Beginning | link-href="GEN 1:1"');
        const a = root?.querySelector('span.xt a.crossref_ref-link');
        expect(a?.textContent).toBe('The Beginning');
        const startRef: AnchorReference = JSON.parse(a?.getAttribute('data-start-ref') || '{}');
        expect(startRef.book).toBe('GEN');
        expect(startRef.chapter).toBe('1');
        expect(startRef.verse).toBe('1');
    });
});

describe('verse ranges', () => {
    const renderWithRange = (range: { start: number; end?: number }, options?: RenderOptions) =>
        renderUsfm(
            `\\mt Genesis\n${chapter(
                `\\q1 Intro text. \\v 1 One. \\q2 \\v 2 Two.\n\\s1 Heading\n\\p \\v 3-4 Three and Four. \\v 5 Five.`
            )}`,
            { ...options, verseRange: { start: range.start, end: range.end ?? range.start } }
        );

    test('only one verse is rendered when end is omitted', () => {
        const root = renderWithRange({ start: 2 });
        const verseDivs = root.querySelectorAll('[data-verse]:not([data-phrase])');
        expect(verseDivs.length).toBe(1);
        expect(verseDivs[0].getAttribute('data-verse')).toBe('2');
    });

    test('title is included if verse 1 (of chapter 1) is included', () => {
        const root = renderWithRange({ start: 1 });
        expect(root.querySelector('div[data-verse="title"]')?.textContent).toBe('Genesis');
    });

    test('title is excluded if verse 1 is excluded', () => {
        const root = renderWithRange({ start: 2 });
        expect(root.querySelector('div[data-verse="title"]')).toBe(null);
    });

    test('heading is included if following verse is included', () => {
        const root = renderWithRange({ start: 3 });
        expect(root.querySelector('div.s')?.textContent).toBe('Heading');
    });

    test('heading is excluded if following verse is excluded', () => {
        const root = renderWithRange({ start: 5 });
        expect(root.querySelector('div.s')).toBe(null);
    });

    test('verse-less text is excluded if following verse is excluded', () => {
        const root = renderWithRange({ start: 2 });
        expect(root.querySelector('div.txs:not([data-verse])')).toBe(null);
    });

    test('footer is excluded even if last verse is included', () => {
        const root = renderWithRange({ start: 5 }, { footer: 'Footer' });
        expect(root.querySelector('div.footer')).toBe(null);
    });

    describe('ranges that include verse ranges', () => {
        test('partial verse range at start', () => {
            const root = renderWithRange({ start: 4, end: 5 });
            const verses = Array.from(root.querySelectorAll('[data-verse]:not([data-phrase])')).map(
                (el) => el.getAttribute('data-verse')!
            );
            expect(verses[0]).toBe('3-4');
            expect(verses.length).toBe(2);
        });

        test('partial verse range at end', () => {
            const root = renderWithRange({ start: 2, end: 3 });
            const verses = Array.from(root.querySelectorAll('[data-verse]:not([data-phrase])')).map(
                (el) => el.getAttribute('data-verse')!
            );
            expect(verses[1]).toBe('3-4');
            expect(verses.length).toBe(2);
        });

        test('fully overlapping verse range', () => {
            const root = renderWithRange({ start: 3, end: 4 });
            const verses = Array.from(root.querySelectorAll('[data-verse]:not([data-phrase])')).map(
                (el) => el.getAttribute('data-verse')!
            );
            expect(verses[0]).toBe('3-4');
            expect(verses.length).toBe(1);
        });
    });
});

describe('inline references (\\rq)', () => {
    const render = (ref: string) => renderUsfm(chapter(`\\v 1 One. \\rq ${ref}\\rq*`));

    test('\\rq renders with link for valid book', () => {
        const root = render('Genesis 1:1');
        expect(root?.querySelector('span.rq a.inline_ref-link')?.textContent).toBe('Genesis 1:1');
    });

    test('\\rq renders without link for invalid book', () => {
        const root = render('Matthew 1:1');
        expect(root.querySelector('span.rq a.inline_ref-link')).toBe(null);
        expect(root.querySelector('span.rq')?.textContent).toBe('Matthew 1:1');
    });

    test('\\rq renders with separate text from link-href', () => {
        const root = render('The Beginning | link-href="GEN 1:1"');
        const a = root?.querySelector('span.rq a.inline_ref-link');
        expect(a?.textContent).toBe('The Beginning');
        const startRef: AnchorReference = JSON.parse(a?.getAttribute('data-start-ref') || '{}');
        expect(startRef.book).toBe('GEN');
        expect(startRef.chapter).toBe('1');
        expect(startRef.verse).toBe('1');
    });
});

describe('ChordPro chords', () => {
    const root = renderUsfm(chapter('\\q1 How [G]precious did that [C]grace ap[G]pear'), {
        sourceFormat: 'chordpro'
    });
    const line = root.querySelector('div.q')!;

    test('line includes both text and chords', () => {
        expect(line.textContent).toBe('How preciousG did that graceC appearG');
    });

    test('chords are rendered above main text', () => {
        expect(
            Array.from(line.querySelectorAll('ruby.chord rt')).map((el) => el.textContent)
        ).toEqual(['G', 'C', 'G']);
    });

    test('chords are rendered only above the immediately following word portion', () => {
        expect(Array.from(line.querySelectorAll('ruby.chord')).map((el) => el.textContent)).toEqual(
            ['preciousG', 'graceC', 'pearG']
        );
    });
});

describe('verses continued into a paragraph that starts another verse', () => {
    /** verse 2 continues into a paragraph that starts one new verse (3) */
    const startsOneVerse =
        '\\c 1\n\\p\n\\v 1 One.\n\\v 2 Two a.\n\\p Two b.\n\\v 3 Three.\n\\p\n\\v 4 Four.\n';
    /** verse 2 continues into a paragraph that starts two new verses (3, 4) */
    const startsTwoVerses =
        '\\c 1\n\\p\n\\v 1 One.\n\\p\n\\v 2 Two a.\n\\p Two b.\n\\v 3 Three.\n\\v 4 Four.\n\\p\n\\v 5 Five.\n';

    const phraseText = (root: Element, verse: string) =>
        [...root.querySelectorAll(`[data-verse="${verse}"][data-phrase]`)].map((el) =>
            el.textContent?.trim()
        );
    const versesWithText = (root: Element) => [
        ...new Set(
            [...root.querySelectorAll('[data-phrase]:not([data-verse="none"])')]
                .filter((el) => el.textContent?.trim())
                .map((el) => el.getAttribute('data-verse'))
        )
    ];
    const range = (start: number, end = start) => ({ verseRange: { start, end } });

    describe('verse ranges', () => {
        test.each([
            ['one new verse', startsOneVerse],
            ['two new verses', startsTwoVerses]
        ])('continued verse keeps its continuation (paragraph starts %s)', (_name, usfm) => {
            const root = renderUsfm(usfm, range(2));
            expect(phraseText(root, '2')).toEqual(['Two a.', 'Two b.']);
            // verse 1 is checked by 'the verse before the range is not rendered' below
            expect(versesWithText(root).filter((v) => Number(v) > 2)).toEqual([]);
        });

        test('a verse after the continuation excludes the continued text', () => {
            const root = renderUsfm(startsTwoVerses, range(3));
            expect(phraseText(root, '3')).toEqual(['Three.']);
            expect(versesWithText(root)).toEqual(['3']);
        });

        test('a range of the new verses excludes the continued text', () => {
            const root = renderUsfm(startsTwoVerses, range(3, 4));
            expect(versesWithText(root)).toEqual(['3', '4']);
        });

        test('the single new verse in a continuation paragraph is rendered', () => {
            const root = renderUsfm(startsOneVerse, range(3));
            expect(phraseText(root, '3')).toEqual(['Three.']);
        });

        test('the verse before the range is not rendered', () => {
            const root = renderUsfm(startsTwoVerses, range(2));
            expect(phraseText(root, '1')).toEqual([]);
        });

        test('text before the first verse in the same paragraph is kept', () => {
            const root = renderUsfm(
                '\\c 1\n\\p Intro text \\v 1 One.\n\\p\n\\v 2 Two.\n',
                range(1, 2)
            );
            expect(root.textContent).toContain('Intro text');
        });
    });

    describe('hover', () => {
        const over = (el: Element) =>
            el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
        const leave = (el: Element) => el.dispatchEvent(new MouseEvent('mouseleave'));
        const hovered = (root: Element) =>
            [...root.querySelectorAll('.force-hover')].map(
                (el) => `${el.getAttribute('data-verse')}${el.getAttribute('data-phrase') ?? ''}`
            );
        const continuation = (root: Element) =>
            [...root.querySelectorAll('[data-verse="2"][data-phrase]')].find(
                (el) => el.textContent?.trim() === 'Two b.'
            )!;

        test.each([
            ['one new verse', startsOneVerse],
            ['two new verses', startsTwoVerses]
        ])(
            'hovering the continuation shades only the phrases of its verse (paragraph starts %s)',
            (_name, usfm) => {
                const root = renderUsfm(usfm, { attachHoverListeners: true });
                const phrases = root.querySelectorAll('[data-verse="2"][data-phrase]');
                over(continuation(root));
                expect(hovered(root).sort()).toEqual(
                    [...phrases].map((el) => `2${el.getAttribute('data-phrase')}`).sort()
                );
                const verseDiv = root.querySelector('[data-verse="2"]:not([data-phrase])')!;
                expect(verseDiv.classList.contains('force-hover')).toBe(false);
                leave(continuation(root));
                expect(hovered(root)).toEqual([]);
            }
        );

        test('no hover listeners when attachHoverListeners is false', () => {
            const root = renderUsfm(startsOneVerse, { attachHoverListeners: false });
            over(continuation(root));
            expect(hovered(root)).toEqual([]);
        });

        test('text before the first verse is not shaded as if it were a verse', () => {
            const root = renderUsfm(
                '\\c 1\n\\d A title.\n\\p Intro text \\v 1 One.\n\\p More.\n\\v 2 Two.\n',
                { attachHoverListeners: true }
            );
            const none = [...root.querySelectorAll('div.txs:not([data-verse])')];
            expect(none.length).toBe(2);
            over(none.find((el) => el.textContent?.includes('Intro'))!);
            expect(hovered(root).filter((h) => h.startsWith(NONE))).toEqual([]);
        });
    });
});

describe('bookmarks and notes are placed at the end of the verse', () => {
    test.each([
        ['several verses in a paragraph', '\\v 1 One.\n\\v 2 Two.', 'One. '],
        ['several paragraphs in a verse', '\\v 1 One a.\n\\p One b.\n\\p\n\\v 2 Two.\n', 'One b.'],
        ['discontinuous verse', '\\v 1 One a.\n\\p One b.\n\\v 2 Two.', 'One b. ']
    ])('for %s in bible text', (_name, body, content) => {
        const root = renderUsfm(chapter(body));
        const noteSpan = root.querySelector('#notes1');
        expect(noteSpan?.previousElementSibling?.textContent).toBe(content);
        const bookmarkSpan = root.querySelector('#bookmarks1');
        expect(bookmarkSpan?.previousElementSibling).toBe(noteSpan);
    });
});

describe('custom tags', () => {
    afterEach(() => vi.restoreAllMocks());
    const styles = [
        { name: '.lp1', type: 'paragraph', category: 'custom', properties: {} },
        { name: '.lp2', type: 'paragraph', category: 'custom', properties: {} },
        { name: '.lw', type: 'character', category: 'custom', properties: {} },
        { name: 'la', type: 'character', properties: {} }
    ];

    test('custom tags are parsed from config', () => {
        const mockLog = vi.spyOn(console, 'log').mockImplementation(() => {});
        expect(
            parseCustomTags([
                ...styles,
                { name: '.LW', type: 'character', category: 'custom', properties: {} },
                { name: '.la21', type: 'character', category: 'custom', properties: {} }
            ])
        ).toEqual({ paragraph: ['lp'], char: ['lw'] });
        expect(mockLog).toHaveBeenCalledWith(`⚠️ Skipping invalid custom SFM tag: 'LW'`);
        expect(mockLog).toHaveBeenCalledWith(`⚠️ Skipping invalid custom SFM tag: 'la21'`);
    });

    test('custom paragraph tags are rendered', () => {
        const root = renderUsfm(chapter('\\lp custom paragraph \\lp1 custom 1 \\lp2 custom 2'), {
            styles
        });

        expect(root.querySelectorAll('div.lp')[0]?.textContent).toBe('custom paragraph');
        expect(root.querySelectorAll('div.lp')[1]?.textContent).toBe('custom 1');
        expect(root.querySelector('div.lp2')?.textContent).toBe('custom 2');
    });

    test('custom character tags are rendered', () => {
        const root = renderUsfm(chapter('\\lw custom word \\lw*'), { styles });

        expect(root.querySelector('span.lw')?.textContent).toBe('custom word');
    });
});

describe('phrase division', () => {
    const text = chapter('\\v 1 a b, c d? e f.');
    test.each([
        ['with audio', 3, { hasAudio: true }],
        ['without audio', 1, {}],
        ['without separator characters', 1, { hasAudio: true, separatorChars: '' }],
        ['with space as separator', 6, { hasAudio: true, separatorChars: ' ' }]
    ])('text %s', (_name, num, options) => {
        const root = renderUsfm(text, options);
        const phrases = root.querySelectorAll('[data-verse="1"][data-phrase]');
        expect(phrases.length).toBe(num);
    });
});

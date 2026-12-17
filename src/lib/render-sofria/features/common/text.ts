import { addToScratchPad, NONE, type RenderWorkspace } from '$lib/render-sofria/common';
import { createLetterIndex, phraseTerminated, subdividePhrases } from '$lib/render-sofria/util';

export type SharedTextScratch = {
    text?: { introductionIndex?: number; cleanedText?: string; empty?: boolean };
};

export function terminatePhrase(workspace: RenderWorkspace, requireTop = false) {
    const depth = workspace.scopeManager.depth('phrase');
    if (!requireTop || depth === 0) {
        const previousPhrase = workspace.scopeManager.remove('phrase')?.root;
        if (previousPhrase?.innerHTML) {
            workspace.scopeManager.at(depth).root.append(previousPhrase);
        }
    }
}

type PhraseOptions = { requireTop?: boolean; newPhrase?: boolean };

export function getPhraseDiv(
    workspace: RenderWorkspace<SharedTextScratch>,
    options: PhraseOptions = {}
) {
    const depth = workspace.scopeManager.depth('phrase');
    const { requireTop = false, newPhrase = true } = options;
    const previousPhrase =
        !requireTop || depth === 0 ? workspace.scopeManager.remove('phrase')?.root : undefined;
    const phraseDiv = previousPhrase ?? workspace.document.createElement('div');
    if (!previousPhrase) {
        const phraseIndex = createLetterIndex(workspace.currentTextPosition.phraseIndex ?? 0);

        if (workspace.hackRenderIntro) {
            const introductionIndex = workspace.scratch.text?.introductionIndex ?? 0;
            phraseDiv.id = '+' + introductionIndex;
            phraseDiv.classList.add('txs');
            addToScratchPad(workspace.scratch, 'text', {
                introductionIndex: introductionIndex + 1
            });
        } else if (
            newPhrase &&
            workspace.viewSettings.isBibleBook &&
            !(
                workspace.scopeManager.has('inlineGraft') ||
                workspace.scopeManager.has('blockGraft')
            ) &&
            workspace.currentTextPosition.markPhrase &&
            workspace.currentTextPosition.verse !== NONE
        ) {
            phraseDiv.id = workspace.currentTextPosition.verse + phraseIndex;
            phraseDiv.setAttribute('data-verse', workspace.currentTextPosition.verse);
            phraseDiv.setAttribute('data-phrase', phraseIndex);
            phraseDiv.classList.add('txs', 'seltxt', 'scroll-item');

            workspace.currentTextPosition.phraseIndex =
                (workspace.currentTextPosition.phraseIndex ?? 0) + 1;
        } else {
            phraseDiv.classList.add('txs');
            if (workspace.currentTextPosition.verse === NONE) {
                //phraseDiv.setAttribute('data-verse', NONE);
            }
        }
    }
    return phraseDiv;
}

export function addPhrases(
    workspace: RenderWorkspace<SharedTextScratch>,
    text: string,
    options: PhraseOptions = {}
) {
    const phrases = subdividePhrases(workspace, text);
    for (const phrase of phrases) {
        const phraseDiv = getPhraseDiv(workspace, options);
        phraseDiv.innerHTML += phrase;

        if (phrases.length <= 1 || phraseTerminated(workspace, phrase)) {
            workspace.scopeManager.appendContent(phraseDiv);
        } else {
            workspace.scopeManager.push('phrase', phraseDiv);
        }
    }
}

export function isTopWrapper(
    workspace: RenderWorkspace,
    wrapper: `wrapper:${string}` | undefined
): boolean {
    const depth = workspace.scopeManager.depth(wrapper);
    return !!wrapper && depth >= 0 && depth === workspace.scopeManager.depth('wrapper');
}

export function safeDecodeAttribute(attr: string | null | undefined) {
    let ret = attr ?? '';
    try {
        ret = decodeURIComponent(ret);
    } catch {
        // empty
    }
    return ret;
}

export function unwrapWrapperWithPhraseDivs(wrapper: HTMLElement) {
    const container = document.createElement('div');

    const phraseDivs = Array.from(wrapper.querySelectorAll('div.txs') ?? []);
    if (phraseDivs.length) {
        for (const div of phraseDivs) {
            const w = wrapper.cloneNode();
            for (const child of Array.from(div.childNodes)) {
                w.appendChild(child);
            }
            div.replaceChildren(w);
            container.appendChild(div);
        }
    } else {
        container.append(wrapper);
    }

    return container;
}

/**
 * Proskomma replaces slashes in attributes
 */
export function cleanAttribute(attr: string) {
    return attr.replace(/÷/g, '/');
}

export function cleanText(text: string) {
    // Next line is a HACK: Proskomma adds default="" to anonymous bars in text
    // See https://community.scripture.software.sil.org/t/issues-with-cross-references-in-pwa-modern/4476
    return text.replaceAll(
        /(\|\s*)default="([^"]*)"/g,
        (_m, bar, quoted) => ` ${bar}${cleanAttribute(quoted)}`
    );
}

export function parseVerseRange(range: string) {
    const parts = range.split('-');
    return {
        start: Number(parts[0]),
        end: Number(parts[1] || parts[0])
    };
}

export function verseInRange(workspace: RenderWorkspace, verse: string) {
    if (!workspace.viewSettings.verseRange) {
        return true;
    }
    const range = parseVerseRange(verse);
    return (
        (range.start >= workspace.viewSettings.verseRange.start ||
            range.end >= workspace.viewSettings.verseRange.start) &&
        (range.end <= workspace.viewSettings.verseRange.end ||
            range.start <= workspace.viewSettings.verseRange.end)
    );
}

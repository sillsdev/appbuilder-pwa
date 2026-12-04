import { parsePhrase, prepareAudioPhraseEndChars } from '$lib/scripts/parsePhrase';
import type { RenderWorkspace } from './common';

function escapeSpecialChars(separators: string) {
    return separators.replace(/[.*+\-?^${}()|[\]\\]/g, '\\$&');
}

export function getSeparatorRegex(inputChars: string) {
    if (inputChars) {
        const separators = prepareAudioPhraseEndChars(inputChars);
        let result = '(';
        for (let i = 0; i < separators.length; i++) {
            if (i > 0) {
                result += '|';
            }
            result += escapeSpecialChars(separators[i]);
        }
        result += ')';
        const regEx = new RegExp(result, 'g');
        return regEx;
    } else {
        return null;
    }
}

const fnc = 'abcdefghijklmnopqrstuvwxyz';
/** calculate letter index from number
 *
 * 0-25 => a-z; 26+ => aa, ab, ... zz
 */
export function createLetterIndex(index: number) {
    return (
        (index >= fnc.length ? fnc.charAt(Math.floor(index / fnc.length) - 1) : '') +
        fnc.charAt(index % fnc.length)
    );
}

export function subdividePhrases(workspace: RenderWorkspace, text: string) {
    // Only subdivide into phrase divs if we're in a non-intro audio chapter
    if (
        !workspace.hackRenderIntro &&
        workspace.stores.references.hasAudio &&
        workspace.viewSettings.isBibleBook &&
        workspace.textConfig.separatorRegex
    ) {
        return parsePhrase(text, workspace.textConfig.separatorRegex);
    } else {
        return [text];
    }
}

export function phraseTerminated(workspace: RenderWorkspace, phrase: string) {
    return (
        workspace.textConfig.separatorRegex &&
        phrase.match(workspace.textConfig.separatorRegex) !== null
    );
}

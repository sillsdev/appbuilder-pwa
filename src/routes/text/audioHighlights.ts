export function updateAudioHighlights(
    panel: HTMLElement | undefined,
    elementIds: string[],
    color: string
) {
    const highlighted: HTMLElement[] = [];
    if (!panel) {
        return highlighted;
    }

    for (const element of panel.querySelectorAll<HTMLElement>('.container .highlighting')) {
        element.style.removeProperty('background-color');
        element.classList.remove('highlighting');
    }

    for (const id of elementIds) {
        const adjustedId = /[a-z]/.test(id) ? id : id + 'a';
        const element = panel.querySelector<HTMLElement>(`[id="${adjustedId}"]`);
        if (!element) {
            continue;
        }
        element.style.backgroundColor = color;
        element.classList.add('highlighting');
        highlighted.push(element);
    }
    return highlighted;
}

export function createHighlightScroller(makeVisible: (element: HTMLElement) => void) {
    let currentVerse = '';
    return (highlighted: HTMLElement[]) => {
        const element = highlighted[highlighted.length - 1];
        if (!element) {
            return;
        }
        const verseSegment = `${element.dataset.verse}-${element.dataset.phrase}`;
        if (verseSegment !== currentVerse) {
            currentVerse = verseSegment;
            makeVisible(element);
        }
    };
}

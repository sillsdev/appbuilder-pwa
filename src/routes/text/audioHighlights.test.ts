import { expect, test } from 'vitest';
import { createHighlightScroller, updateAudioHighlights } from './audioHighlights';

function createPanel() {
    const panel = document.createElement('div');
    panel.innerHTML =
        '<div class="container"><div id="1a" data-verse="1" data-phrase="a"></div><div id="2b" data-verse="2" data-phrase="b"></div></div>';
    return panel;
}

test('clears every highlight when overlapping timings end', () => {
    const panel = createPanel();
    const highlighted = updateAudioHighlights(panel, ['1', '2b'], 'red');
    expect(highlighted.map((el) => el.id)).toEqual(['1a', '2b']);
    updateAudioHighlights(panel, [], 'red');
    expect(panel.querySelector('.highlighting')).toBeNull();
    for (const el of highlighted) {
        expect(el.style.backgroundColor).toBe('');
    }
});

test('a missing timing target does not suppress the next highlight', () => {
    const panel = createPanel();
    updateAudioHighlights(panel, ['missing', '1'], 'red');
    expect(panel.querySelector('.highlighting')?.id).toBe('1a');
});

test('overlapping timings scroll only once until the last matched segment changes', () => {
    const panel = createPanel();
    const targets: string[] = [];
    const scroll = createHighlightScroller((element) => targets.push(element.id));
    const ids = ['missing', '1', '2b'];
    for (let tick = 0; tick < 3; tick++) {
        scroll(updateAudioHighlights(panel, ids, 'red'));
        expect(panel.querySelectorAll('.highlighting')).toHaveLength(2);
    }
    expect(targets).toEqual(['2b']);
    scroll(updateAudioHighlights(panel, ['1'], 'red'));
    expect(targets).toEqual(['2b', '1a']);
});

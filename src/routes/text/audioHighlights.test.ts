import { expect, test } from 'vitest';
import { updateAudioHighlights } from './audioHighlights';

function createPanel() {
    const panel = document.createElement('div');
    panel.innerHTML = '<div class="container"><div id="1a"></div><div id="2b"></div></div>';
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

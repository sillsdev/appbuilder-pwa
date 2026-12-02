<!--
@component
Flashcards: dictionary words shown one at a time. By default the word is on the front of the card
and the gloss on the back, but the user can swap the sides. Tapping the card turns it over and
swiping moves to the next or previous card. If the lexicon has more than one gloss language,
the user can choose which languages to show.

Port of FlashcardFragment in the native Dictionary App Builder app.
-->
<script module lang="ts">
    // Kept while the app is open, so returning to the screen shows the same card
    let savedState: { seed: number; count: number; position: number } | null = null;
</script>

<script lang="ts">
    import { goto } from '$app/navigation';
    import config from '$assets/config';
    import Modal from '$lib/components/Modal.svelte';
    import Navbar from '$lib/components/Navbar.svelte';
    import {
        actionBarColor,
        backgroundColor,
        language,
        s,
        t,
        theme,
        themeColors,
        themeIsDark
    } from '$lib/data/stores';
    import {
        flashcardsGlossFirst,
        flashcardsGlossLanguages
    } from '$lib/data/stores/lexicon.svelte';
    import { ChevronIcon, LanguageIcon, ShuffleIcon, SwapSidesIcon } from '$lib/icons';
    import {
        FlashcardDeck,
        getAvailableWritingSystems,
        getFirstSummaryGlossWritingSystem,
        getPartOfSpeech,
        getSelectedCodes,
        randomSeed,
        removePartOfSpeech,
        type FlashcardEntry
    } from '$lib/lexicon/games/flashcardDeck';
    import { resolve } from '$lib/utils/paths';
    import { tick, untrack } from 'svelte';
    import type { FlashcardWritingSystem } from './+page';
    import type { PageData } from './$types';

    let { data }: { data: PageData } = $props();

    // Not reactive: the deck is made once from the entries loaded for the page
    const { entries, writingSystems } = untrack(() => data);

    const FLIP_DURATION_MS = 300;
    const FADE_DURATION_MS = 200;
    const SLIDE_OUT_DURATION_MS = 180;
    const SLIDE_IN_DURATION_MS = 250;
    const MAX_DRAG_ROTATION = 8;
    const DRAG_START_PX = 8;
    const FLING_MIN_PX = 60;
    const FLING_MAX_MS = 300;

    // Colors for the second and later gloss languages: teal, purple, orange and blue,
    // darker on light backgrounds and lighter on dark backgrounds
    const GLOSS_COLORS_LIGHT = ['#00796B', '#8E24AA', '#D84315', '#1565C0'];
    const GLOSS_COLORS_DARK = ['#4DB6AC', '#CE93D8', '#FFAB91', '#90CAF9'];

    const includePartOfSpeech = !!config.mainFeatures['summary-gloss-part-of-speech'];
    const wordWs = writingSystems.find((ws) => ws.type.split('|').includes('main'));
    const partOfSpeechWs = getFirstSummaryGlossWritingSystem(writingSystems) ?? wordWs;
    const glossLanguages = getAvailableWritingSystems(writingSystems, entries);
    const usesLanguageGlosses = glossLanguages.length > 0;
    const wordIsRtl = isRtl(wordWs);

    let selectedCodes = $state(
        getSelectedCodes(writingSystems, glossLanguages, $flashcardsGlossLanguages)
    );

    type Kind = 'word' | 'gloss' | 'pos';
    interface CardLine {
        text: string;
        kind: Kind;
        ws?: FlashcardWritingSystem;
    }

    /**
     * Gloss for an entry in the chosen languages, with the part of speech in {} at the start.
     * If there are no glosses for each language, e.g. in data from an older build, the summary gloss is used.
     */
    function getGloss(entry: FlashcardEntry): string {
        const summary = getSummaryGloss(entry);
        if (!usesLanguageGlosses) {
            // A summary with only the part of speech has no meaning to show, so the card is skipped
            return removePartOfSpeech(summary) ? summary : '';
        }
        const gloss = getGlossLines(entry)
            .map((line) => line.text)
            .join('; ');
        const partOfSpeech = getPartOfSpeech(summary);
        return gloss && partOfSpeech ? `{${partOfSpeech}} ${gloss}` : gloss;
    }

    function getSummaryGloss(entry: FlashcardEntry) {
        const summary = plainText(entry.summary);
        return includePartOfSpeech ? summary : removePartOfSpeech(summary);
    }

    /**
     * A line for the gloss in each chosen language that the entry has, in the order of the lexicon.
     * Glosses are plain text, so a gloss that is only formatting counts as no gloss and its card is skipped.
     */
    function getGlossLines(entry: FlashcardEntry): CardLine[] {
        return glossLanguages
            .filter((ws) => selectedCodes.includes(ws.code))
            .map(
                (ws): CardLine => ({ text: plainText(entry.glosses?.[ws.code]), kind: 'gloss', ws })
            )
            .filter((line) => line.text.trim());
    }

    /** Lines for one side of a card: the word, or the glosses without the part of speech */
    function getCardLines(entry: FlashcardEntry, isGloss: boolean): CardLine[] {
        if (!isGloss) {
            return [{ text: entry.name, kind: 'word', ws: wordWs }];
        }
        if (usesLanguageGlosses) {
            return getGlossLines(entry);
        }
        return [{ text: removePartOfSpeech(getGloss(entry)), kind: 'gloss', ws: partOfSpeechWs }];
    }

    const deck = new FlashcardDeck(entries, getGloss);
    // Show the same card as last time, or else start with a new shuffle
    if (!savedState || !deck.restore(savedState.seed, savedState.count, savedState.position)) {
        deck.shuffle(randomSeed());
    }

    interface Face {
        lines: CardLine[];
        partOfSpeech: string;
    }
    interface Card {
        id: number;
        front: Face;
        back: Face;
    }

    function getFace(entry: FlashcardEntry, isGloss: boolean): Face {
        return {
            lines: getCardLines(entry, isGloss),
            partOfSpeech: isGloss ? getPartOfSpeech(deck.getCurrentGloss()) : ''
        };
    }

    function readCard(): Card | null {
        const entry = deck.getCurrentEntry();
        // Forget the saved card when there is none, so an old position is not restored later
        savedState = entry
            ? { seed: deck.seed, count: deck.entryCount, position: deck.position }
            : null;
        if (!entry) {
            return null;
        }
        return {
            id: entry.id,
            front: getFace(entry, $flashcardsGlossFirst),
            back: getFace(entry, !$flashcardsGlossFirst)
        };
    }

    let card: Card | null = $state(readCard());
    let showingFront = $state(true);
    let flipping = $state(false);
    let changingCard = $state(false);
    let instantFlip = $state(false);

    let slot: HTMLDivElement | undefined = $state();
    let cardElement: HTMLDivElement | undefined = $state();
    let dragX = $state(0);
    let dragging = $state(false);
    let pointer: { id: number; x: number; y: number; time: number } | null = null;

    const reduceMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const duration = (ms: number) => (reduceMotion ? 0 : ms);

    const canChangeCard = () => !!card && !flipping && !changingCard;

    /** Shows the front of the card straight away, without turning it */
    async function resetCardFaces() {
        instantFlip = true;
        showingFront = true;
        flipping = false;
        await tick();
        // Make the browser apply the reset now, while the transition is off. Otherwise the reset
        // and turning the transition back on are styled together, and the card visibly turns over.
        if (cardElement) {
            void getComputedStyle(cardElement).transform;
        }
        instantFlip = false;
        await tick();
    }

    async function redisplayWithFade() {
        await resetCardFaces();
        card = readCard();
        slot?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: duration(FADE_DURATION_MS) });
    }

    function flipCard() {
        if (!card || flipping || changingCard) {
            return;
        }
        flipping = true;
        showingFront = !showingFront;
        setTimeout(() => (flipping = false), duration(FLIP_DURATION_MS));
    }

    function shuffle() {
        if (canChangeCard()) {
            deck.shuffle(randomSeed());
            redisplayWithFade();
        }
    }

    function swapSides() {
        if (!changingCard) {
            flashcardsGlossFirst.set(!$flashcardsGlossFirst);
            redisplayWithFade();
        }
    }

    function chooseLanguages(codes: string[]) {
        selectedCodes = getSelectedCodes(writingSystems, glossLanguages, codes);
        flashcardsGlossLanguages.set(selectedCodes);
        // Cards without a gloss in the chosen languages are skipped
        deck.refreshGlosses();
        redisplayWithFade();
    }

    /** Moves to the next card when swiping towards the start of the line, otherwise the previous card */
    function swipeToNewCard(swipedLeft: boolean) {
        changeCard(swipedLeft !== wordIsRtl, swipedLeft);
    }

    /** Slides the current card off the screen and slides the new card in from the other side */
    async function changeCard(forward: boolean, exitToLeft: boolean) {
        if (!slot || changingCard || flipping) {
            return;
        }
        const moved = forward ? deck.moveNext() : deck.movePrevious();
        if (!moved) {
            returnCardToCentre();
            return;
        }

        changingCard = true;
        const element = slot;
        const width = Math.max(element.offsetWidth, 1);
        const direction = exitToLeft ? -1 : 1;
        const startX = dragX;
        dragX = 0;

        // The deck has already moved, so the new card is shown even if an animation is cancelled,
        // and the user can always change cards again afterwards
        try {
            const slideOut = element.animate(
                [
                    { transform: dragTransform(startX, width), opacity: 1 },
                    {
                        transform: `translateX(${direction * width * 1.2}px) rotate(${direction * MAX_DRAG_ROTATION}deg)`,
                        opacity: 0
                    }
                ],
                { duration: duration(SLIDE_OUT_DURATION_MS), easing: 'ease-in', fill: 'forwards' }
            );
            // Rejects if the animation is cancelled
            await slideOut.finished.catch(() => {});

            await resetCardFaces();
            card = readCard();
            await tick();

            const slideIn = element.animate(
                [
                    {
                        transform: `translateX(${-direction * width}px) rotate(${-direction * MAX_DRAG_ROTATION}deg)`,
                        opacity: 0
                    },
                    { transform: 'none', opacity: 1 }
                ],
                { duration: duration(SLIDE_IN_DURATION_MS), easing: 'ease-out' }
            );
            slideOut.cancel();
            await slideIn.finished.catch(() => {});
        } finally {
            changingCard = false;
        }
    }

    /** Returns a dragged card to its resting place when the swipe was too short */
    function returnCardToCentre() {
        if (slot && dragX !== 0) {
            slot.animate(
                [{ transform: dragTransform(dragX, slot.offsetWidth) }, { transform: 'none' }],
                {
                    duration: duration(SLIDE_IN_DURATION_MS),
                    easing: 'cubic-bezier(.34, 1.56, .64, 1)'
                }
            );
        }
        dragX = 0;
    }

    function dragTransform(x: number, width: number) {
        return `translateX(${x}px) rotate(${(MAX_DRAG_ROTATION * x) / Math.max(1, width)}deg)`;
    }

    function previous() {
        changeCard(false, wordIsRtl);
    }

    function next() {
        changeCard(true, !wordIsRtl);
    }

    // Tap to turn the card over; drag sideways to move to the next or previous card
    function onPointerDown(e: PointerEvent) {
        if (e.button !== 0 || !card) {
            return;
        }
        pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp };
        dragging = false;
    }

    function onPointerMove(e: PointerEvent) {
        if (!pointer || e.pointerId !== pointer.id) {
            return;
        }
        const dx = e.clientX - pointer.x;
        const dy = e.clientY - pointer.y;
        if (
            !dragging &&
            canChangeCard() &&
            Math.abs(dx) > DRAG_START_PX &&
            Math.abs(dx) > Math.abs(dy)
        ) {
            dragging = true;
            slot?.setPointerCapture(e.pointerId);
        }
        if (dragging) {
            dragX = dx;
        }
    }

    function onPointerUp(e: PointerEvent) {
        if (!pointer || e.pointerId !== pointer.id) {
            return;
        }
        const dx = e.clientX - pointer.x;
        const elapsed = e.timeStamp - pointer.time;
        const wasDragging = dragging;
        pointer = null;
        dragging = false;

        if (!wasDragging) {
            flipCard();
        } else {
            const width = slot?.offsetWidth ?? 1;
            const fling = Math.abs(dx) > FLING_MIN_PX && elapsed < FLING_MAX_MS;
            if (fling || Math.abs(dx) > width / 3) {
                swipeToNewCard(dx < 0);
            } else {
                returnCardToCentre();
            }
        }
    }

    function onPointerCancel() {
        pointer = null;
        dragging = false;
        returnCardToCentre();
    }

    function onCardKeyDown(e: KeyboardEvent) {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            flipCard();
        }
    }

    function onWindowKeyDown(e: KeyboardEvent) {
        if (languageDialog?.open || e.altKey || e.ctrlKey || e.metaKey) {
            return;
        }
        if (e.key === 'ArrowLeft') {
            e.preventDefault();
            if (wordIsRtl) {
                next();
            } else {
                previous();
            }
        } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            if (wordIsRtl) {
                previous();
            } else {
                next();
            }
        }
    }

    // Language chooser
    let languageDialog: HTMLDialogElement | undefined = $state();
    let checkedCodes: string[] = $state([]);

    function showLanguageChooser() {
        checkedCodes = [...selectedCodes];
        languageDialog?.showModal();
    }

    // Formatting
    function isRtl(ws?: FlashcardWritingSystem) {
        return ws?.textDirection?.toUpperCase() === 'RTL';
    }

    function displayName(ws: FlashcardWritingSystem) {
        return ws.displayNames[$language] || ws.displayNames.default || ws.code;
    }

    /** Glosses can include HTML formatting, which is removed as for screen readers in the native app */
    function plainText(text: string | null | undefined): string {
        if (!text || !/[<&]/.test(text) || typeof DOMParser === 'undefined') {
            return text ?? '';
        }
        return new DOMParser().parseFromString(text, 'text/html').body.textContent?.trim() ?? '';
    }

    function fontFamily(line: CardLine) {
        const code = line.ws?.code;
        if (!code) {
            return undefined;
        }
        const styleName = line.kind === 'word' ? 'ui.list-item-title-' : 'ui.list-item-subtitle-';
        const family = $s?.[styleName + code]?.['font-family'] || line.ws?.fontFamily;
        return family && family !== 'system' ? `${family}, system-ui, sans-serif` : undefined;
    }

    /** Glosses are smaller when more languages are shown, so that they fit on the card */
    const glossSize = $derived.by(() => {
        const count = usesLanguageGlosses ? selectedCodes.length : 1;
        return count <= 1 ? '2.125rem' : count === 2 ? '1.75rem' : '1.5rem';
    });

    const isDark = $derived(themeIsDark($theme));
    const textColor = $derived($themeColors['TextColor'] ?? '#000000');

    /**
     * When glosses are shown in more than one language, the first is in the text color and the others
     * are in different colors, so the languages are easy to tell apart
     */
    function lineColor(line: CardLine) {
        const index = line.kind === 'gloss' && line.ws ? selectedCodes.indexOf(line.ws.code) : -1;
        if (index > 0) {
            const colors = isDark ? GLOSS_COLORS_DARK : GLOSS_COLORS_LIGHT;
            return colors[(index - 1) % colors.length];
        }
        return undefined;
    }

    // The card is a very light tint of the color theme's main color, so it stands out from the background.
    // The back is slightly stronger than the front so the user can tell them apart. On a dark background
    // the card is a tint of the text color, since the main color of a dark theme can be almost the same
    // as the background.
    const tintColor = $derived(
        isDark ? textColor : ($s?.['ui.bar.action']?.['background-color'] ?? textColor)
    );
    const cardStyle = $derived(
        [
            `--fc-text: ${textColor}`,
            `--fc-bg: ${$backgroundColor}`,
            `--fc-front: color-mix(in srgb, ${tintColor} ${isDark ? 10 : 8}%, ${$backgroundColor})`,
            `--fc-back: color-mix(in srgb, ${tintColor} ${isDark ? 18 : 16}%, ${$backgroundColor})`,
            `--fc-border: color-mix(in srgb, ${tintColor} 35%, ${$backgroundColor})`,
            `--fc-flip-ms: ${duration(FLIP_DURATION_MS)}ms`
        ].join(';')
    );
</script>

<svelte:window onkeydown={onWindowKeyDown} />

{#snippet face(content: Face | null, side: 'front' | 'back', message?: string)}
    <div class="face {side}" aria-hidden={(side === 'front') !== showingFront}>
        <div class="lines" class:has-pos={!!content?.partOfSpeech}>
            {#if content}
                {#each content.lines as line}
                    <div
                        class="line {line.kind}"
                        dir={isRtl(line.ws) ? 'rtl' : 'ltr'}
                        lang={line.ws?.code}
                        style:font-family={fontFamily(line)}
                        style:font-size={line.kind === 'gloss' ? glossSize : undefined}
                        style:color={lineColor(line)}
                    >
                        {line.text}
                    </div>
                {/each}
            {:else if message}
                <div class="line message">{message}</div>
            {/if}
        </div>
        {#if content?.partOfSpeech}
            <div
                class="line pos"
                dir={isRtl(partOfSpeechWs) ? 'rtl' : 'ltr'}
                lang={partOfSpeechWs?.code}
                style:font-family={fontFamily({ text: '', kind: 'pos', ws: partOfSpeechWs })}
            >
                {content.partOfSpeech}
            </div>
        {/if}
    </div>
{/snippet}

<Navbar backNavigation={() => goto(resolve('/lexicon'))}>
    {#snippet start()}
        <div
            class="dy-btn dy-btn-ghost normal-case text-xl font-bold pl-1"
            style:color={$actionBarColor}
        >
            {$t['Menu_Flashcards']}
        </div>
    {/snippet}
    {#snippet end()}
        <div class="flex flex-nowrap">
            <button
                class="dy-btn dy-btn-ghost dy-btn-circle"
                title={$t['Flashcards_Swap_Sides']}
                aria-label={$t['Flashcards_Swap_Sides']}
                onclick={swapSides}
            >
                <SwapSidesIcon color={$actionBarColor} />
            </button>
            {#if glossLanguages.length > 1}
                <button
                    class="dy-btn dy-btn-ghost dy-btn-circle"
                    title={$t['Flashcards_Languages']}
                    aria-label={$t['Flashcards_Languages']}
                    onclick={showLanguageChooser}
                >
                    <LanguageIcon color={$actionBarColor} />
                </button>
            {/if}
        </div>
    {/snippet}
</Navbar>

<div class="flashcards" style={cardStyle}>
    <div
        bind:this={slot}
        class="card-slot"
        class:dragging
        style:transform={dragX ? dragTransform(dragX, slot?.offsetWidth ?? 1) : undefined}
        role="button"
        tabindex={card ? 0 : -1}
        aria-disabled={!card}
        aria-describedby={card ? 'flashcard-hint' : undefined}
        onpointerdown={onPointerDown}
        onpointermove={onPointerMove}
        onpointerup={onPointerUp}
        onpointercancel={onPointerCancel}
        onkeydown={onCardKeyDown}
    >
        <div
            bind:this={cardElement}
            class="card"
            class:turned={!showingFront}
            class:instant={instantFlip}
        >
            {#key card?.id}
                {@render face(
                    card?.front ?? null,
                    'front',
                    card ? undefined : $t['Flashcards_None']
                )}
                {@render face(card?.back ?? null, 'back')}
            {/key}
        </div>
    </div>

    <div id="flashcard-hint" class="hint" class:invisible={!card}>
        {$t['Flashcards_Tap_To_Turn']}
    </div>

    <div class="buttons">
        <button class="action" disabled={!card} onclick={previous}>
            <ChevronIcon color={textColor} size={21} deg={wordIsRtl ? 0 : 180} />
            <span>{$t['Flashcards_Previous']}</span>
        </button>
        <button class="action" disabled={!card} onclick={shuffle}>
            <ShuffleIcon color={textColor} size={21} />
            <span>{$t['Flashcards_Shuffle']}</span>
        </button>
        <button class="action primary" disabled={!card} onclick={next}>
            <span>{$t['Flashcards_Next']}</span>
            <ChevronIcon color={textColor} size={21} deg={wordIsRtl ? 180 : 0} />
        </button>
    </div>
</div>

<Modal id="flashcard-languages" bind:dialog={languageDialog}>
    <div class="cursor-default" style:color={textColor}>
        <h2 class="text-xl font-bold mb-1.5">{$t['Flashcards_Languages']}</h2>
        <p class="mb-3.5 opacity-75">{$t['Flashcards_Languages_Intro']}</p>
        <div class="flex flex-col gap-2" role="group">
            {#each glossLanguages as ws (ws.code)}
                <label class="language" class:checked={checkedCodes.includes(ws.code)}>
                    <input
                        type="checkbox"
                        class="dy-checkbox"
                        value={ws.code}
                        bind:group={checkedCodes}
                    />
                    <span
                        dir={isRtl(ws) ? 'rtl' : 'ltr'}
                        style:font-family={fontFamily({ text: '', kind: 'gloss', ws })}
                    >
                        {displayName(ws)}
                    </span>
                </label>
            {/each}
        </div>
        <div class="flex justify-end gap-2.5 pt-7">
            <button class="action">{$t['Button_Cancel']}</button>
            <button
                class="action primary"
                disabled={checkedCodes.length === 0}
                onclick={() => chooseLanguages(checkedCodes)}
            >
                {$t['Button_OK']}
            </button>
        </div>
    </div>
</Modal>

<style>
    .flashcards {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        width: 100%;
        max-width: 40rem;
        margin: 0 auto;
        padding: 1rem;
        color: var(--fc-text);
        overflow: hidden;
    }

    .card-slot {
        position: relative;
        flex: 1;
        min-height: 8rem;
        perspective: 1200px;
        cursor: pointer;
        touch-action: pan-y;
        user-select: none;
        -webkit-user-select: none;
        -webkit-tap-highlight-color: transparent;
        outline: none;
    }
    .card-slot[aria-disabled='true'] {
        cursor: default;
    }
    .card-slot:focus-visible .face {
        outline: 2px solid var(--fc-border);
        outline-offset: 3px;
    }

    .card {
        position: absolute;
        inset: 0.5rem;
        transform-style: preserve-3d;
        transition: transform var(--fc-flip-ms) ease-in-out;
    }
    .card.turned {
        transform: rotateY(180deg);
    }
    .card.instant {
        transition: none;
    }

    .face {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        padding: 1.5rem;
        border: 1px solid var(--fc-border);
        border-radius: 16px;
        background: var(--fc-front);
        box-shadow:
            0 4px 12px rgb(0 0 0 / 0.12),
            0 1px 3px rgb(0 0 0 / 0.08);
        backface-visibility: hidden;
        -webkit-backface-visibility: hidden;
        overflow: hidden;
    }
    .face.back {
        background: var(--fc-back);
        transform: rotateY(180deg);
    }

    .lines {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        /* touch-action is only checked up to the nearest scroll container, so this must be
           repeated here, or the browser takes horizontal swipes that start on the text */
        touch-action: pan-y;
        overflow-y: auto;
    }
    /* Auto margins center short content but never push long content above the scroll origin,
       as justify-content: center would, so the start of a long meaning can still be scrolled to */
    .lines > .line:first-child {
        margin-top: auto;
    }
    .lines > .line:last-child {
        margin-bottom: auto;
    }
    .lines.has-pos {
        padding-bottom: 0.5rem;
    }

    .line {
        text-align: center;
        line-height: 1.25;
        overflow-wrap: anywhere;
    }
    .line.word {
        font-size: 2.25rem;
        font-weight: bold;
    }
    .line.message {
        font-size: 1.5rem;
    }
    .line.pos {
        font-size: 1.125rem;
        font-style: italic;
        opacity: 0.69;
        padding-top: 0.5rem;
    }

    .hint {
        margin-top: 0.5rem;
        text-align: center;
        font-size: 0.875rem;
        opacity: 0.63;
    }

    .buttons {
        display: flex;
        gap: 0.5rem;
        margin-top: 0.75rem;
    }
    .buttons .action {
        flex: 1;
        min-width: 0;
    }

    .action {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.4rem;
        min-width: 5.5rem;
        min-height: 42px;
        padding: 9px 14px;
        border-radius: 7px;
        color: inherit;
        background: color-mix(in srgb, currentColor 8%, transparent);
        cursor: pointer;
    }
    .action span {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .action.primary {
        font-weight: bold;
        background: color-mix(in srgb, currentColor 18%, transparent);
    }
    .action:hover:not(:disabled) {
        background: color-mix(in srgb, currentColor 14%, transparent);
    }
    .action.primary:hover:not(:disabled) {
        background: color-mix(in srgb, currentColor 24%, transparent);
    }
    .action:disabled {
        opacity: 0.4;
        cursor: default;
    }

    .language {
        display: flex;
        align-items: center;
        gap: 0.875rem;
        min-height: 52px;
        padding: 10px 14px;
        border: 1px solid rgb(128 128 128 / 0.3);
        border-radius: 10px;
        cursor: pointer;
        font-size: 1.15em;
    }
    .language.checked {
        background: rgb(128 128 128 / 0.1);
    }
</style>

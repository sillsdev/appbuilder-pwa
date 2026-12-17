<!--
@component
Renders the current chapter alongside its previous/next neighbors as three
side-by-side, absolutely-positioned panels and drives swiping/dragging
between them (with momentum) plus pinch-to-zoom font sizing and the desktop
prev/next chevron buttons. The caller only supplies the current chapter's
view settings and a `panel` snippet that knows how to render one panel given
its settings (the panel content format - Scripture, HTML book, etc. - is a
concern of the caller, not the pager).
-->

<script lang="ts" module>
    export type PanelProps = {
        isActivePanel?: boolean;
    };
</script>

<script lang="ts" generics="P extends Record<string, unknown> & PanelProps">
    import config from '$assets/config';
    import type { BookmarkItem } from '$lib/data/bookmarks';
    import type { HighlightItem } from '$lib/data/highlights';
    import type { NoteItem } from '$lib/data/notes';
    import { bodyFontSize, direction, refs } from '$lib/data/stores';
    import { ChevronIcon } from '$lib/icons';
    import { navigateToTextChapterInDirection } from '$lib/navigate';
    import { tick, untrack } from 'svelte';
    import type { Snippet } from 'svelte';
    import { pinch, swipe, type PinchPointerEventDetail } from 'svelte-gestures';
    import { Tween } from 'svelte/motion';

    interface Props {
        viewSettings: P;
        panel: Snippet<[P]>;
        /** Bindable, read-only: the panel element currently in the center (visible) position */
        activePanel?: HTMLElement;
        setSideSettings: (viewSettings: P, side: 'next' | 'prev') => P;
        setMainSettings?: (viewSettings: P) => P;
        highlights: Promise<HighlightItem[]>;
        bookmarks: Promise<BookmarkItem[]>;
        notes: Promise<NoteItem[]>;
        setAnnotations: (
            viewSettings: P,
            annotations: {
                highlights?: Promise<HighlightItem[]>;
                bookmarks?: Promise<BookmarkItem[]>;
                notes?: Promise<NoteItem[]>;
            }
        ) => void;
        triggerReset: (previous: P, current: P) => boolean;
    }

    let {
        viewSettings,
        panel,
        activePanel = $bindable(),
        setSideSettings,
        setMainSettings = (newSettings) => newSettings,
        highlights,
        bookmarks,
        notes,
        setAnnotations,
        triggerReset
    }: Props = $props();

    const swipeBetweenBooks = config.mainFeatures['book-swipe-between-books'];
    const navigateBetweenBooksPrev = $derived(swipeBetweenBooks || $refs.prev.book === $refs.book);
    const navigateBetweenBooksNext = $derived(swipeBetweenBooks || $refs.next.book === $refs.book);
    const hasPrev = $derived($refs.prev.chapter !== null);
    const hasNext = $derived($refs.next.chapter !== null);

    let innerHeight = $state(0);
    let x = new Tween(0);
    let startX = 0;
    let isDragging = $state(false);
    let draggableWidth = $state(0);
    let panels_X = $state([-1, 0, 1]);
    let minSlideDistance = () => draggableWidth / 2; // use to determine how far a user has to slide to move to the next chapter
    let minSlideMomentum = 1; // measured in pixels per millisecond
    let lastX = 0;
    let lastTime = 0;
    let momentum = 0;
    let maxMomentum = 0;
    let transitionDone = true;
    let panelElements: HTMLElement[] = $state([]);

    // The center panel is the one positioned at x = 0; it moves between the three
    // panel slots as they rotate during prev/next navigation.
    $effect(() => {
        activePanel = panelElements[panels_X.indexOf(0)];
    });

    // Settings for the [left, center, right] panels, built from the current viewSettings.
    function initSettingsCache(): P[] {
        return [
            { ...setSideSettings(viewSettings, 'prev'), isActivePanel: false },
            { ...setMainSettings(viewSettings), isActivePanel: true },
            { ...setSideSettings(viewSettings, 'next'), isActivePanel: false }
        ];
    }

    let settingsCache: P[] = $state(initSettingsCache());

    let previousSettings = {
        // svelte-ignore state_referenced_locally
        ...viewSettings
    };

    // Update the panels for any updates from different format changes
    $effect(() => {
        if (triggerReset(previousSettings, viewSettings)) {
            setupSettingsCache();
            previousSettings = { ...viewSettings };
        }
    });

    // Exposed via bind:this so callers can force a full re-init of the three panels
    // (e.g. after an explicit book/chapter pick, which isn't a prev/next swipe and so
    // can't be handled by adjustSettingsCache's rotation logic).
    export async function setupSettingsCache() {
        settingsCache = initSettingsCache();

        if (Math.sign(panels_X[0]) > -1) {
            panels_X[0] = -draggableWidth;
            panels_X[1] = 0;
            panels_X[2] = draggableWidth;
        }
    }

    async function adjustSettingsCache(direction: number) {
        let idx;
        adjustPanelX(0, direction);
        adjustPanelX(1, direction);
        adjustPanelX(2, direction);
        if (direction === -1) {
            panels_X = [panels_X[1], panels_X[2], panels_X[0]];
            if (hasPrev) {
                idx = panels_X.indexOf(Math.min(...panels_X));
                settingsCache[idx] = {
                    // load in the page before
                    ...setSideSettings(viewSettings, 'prev')
                };
            }
        } else if (direction === 1) {
            panels_X = [panels_X[2], panels_X[0], panels_X[1]];
            if (hasNext) {
                idx = panels_X.indexOf(Math.max(...panels_X));
                settingsCache[idx] = {
                    // load in the next page
                    ...setSideSettings(viewSettings, 'next')
                };
            }
        }

        // The panel just left still has the settings it had while active. If it shows a
        // different book, rebuild it so that book-specific state (e.g. the selected book
        // tab) matches what navigating back to it will produce.
        if (direction === 1 && hasPrev && $refs.prev.book !== $refs.book) {
            idx = panels_X.indexOf(Math.min(...panels_X));
            settingsCache[idx] = { ...setSideSettings(viewSettings, 'prev') };
        } else if (direction === -1 && hasNext && $refs.next.book !== $refs.book) {
            idx = panels_X.indexOf(Math.max(...panels_X));
            settingsCache[idx] = { ...setSideSettings(viewSettings, 'next') };
        }

        settingsCache.forEach((p) => {
            p.isActivePanel = false;
        });

        idx = panels_X.indexOf(0);

        setAnnotations(settingsCache[idx], { highlights, bookmarks, notes });
        settingsCache[idx].isActivePanel = true;
    }

    $effect(() => {
        // eslint-disable-next-line @typescript-eslint/no-unused-expressions
        highlights;
        // untrack prevents these reads from becoming dependencies
        untrack(() => {
            if (x.current === 0 && transitionDone) {
                const idx = panels_X.indexOf(0);
                setAnnotations(settingsCache[idx], { highlights });
            }
        });
    });

    $effect(() => {
        // eslint-disable-next-line @typescript-eslint/no-unused-expressions
        bookmarks;
        // untrack prevents these reads from becoming dependencies
        untrack(() => {
            if (x.current === 0 && transitionDone) {
                const idx = panels_X.indexOf(0);
                setAnnotations(settingsCache[idx], { bookmarks });
            }
        });
    });

    $effect(() => {
        // eslint-disable-next-line @typescript-eslint/no-unused-expressions
        notes;
        // untrack prevents these reads from becoming dependencies
        untrack(() => {
            if (x.current === 0 && transitionDone) {
                const idx = panels_X.indexOf(0);
                setAnnotations(settingsCache[idx], { notes });
            }
        });
    });

    async function adjustPanelX(panelX: number, direction: number) {
        if (Math.abs(panels_X[panelX]) > draggableWidth) {
            // this panel needs to be rotated to the other side and reloaded with a new page content
            if (direction === -1) {
                panels_X[panelX] = draggableWidth;
            } else {
                panels_X[panelX] = -draggableWidth;
            }
        }
    }

    // Duration (ms) to finish carrying a committed swipe the rest of the way to the
    // edge, based on the velocity the user released at. This keeps the release feeling
    // like a continuation of the finger's motion (momentum) instead of a separate,
    // fixed-speed animation tacked on afterwards.
    function slideFinishDuration(remainingDistance: number, velocity: number) {
        const speed = Math.max(Math.abs(velocity), 0.5); // px/ms floor avoids overlong tweens
        return Math.min(300, Math.max(60, remainingDistance / speed));
    }

    async function handlePointerCancel(_e: PointerEvent) {
        isDragging = false;
        momentum = 0;
        maxMomentum = 0;
        await x.set(0, { duration: Math.abs(x.current) });
    }

    async function handleMouseUp(_event: PointerEvent) {
        if (!isDragging) {
            return;
        }
        isDragging = false;
        const releaseX = x.current;
        const releaseMomentum = momentum;
        momentum = 0;
        maxMomentum = 0;

        const distancePassed = Math.abs(releaseX) >= minSlideDistance();
        // Only let momentum substitute for distance when it agrees with the direction
        // the user actually ended up dragging toward.
        const momentumPassed =
            Math.sign(releaseMomentum) === Math.sign(releaseX) &&
            Math.abs(releaseMomentum) >= minSlideMomentum;
        const committing =
            draggableWidth > 0 && releaseX !== 0 && (distancePassed || momentumPassed);

        if (committing && releaseX < 0 && hasNext && navigateBetweenBooksNext) {
            // Finish sliding the next chapter fully into view first (using the release
            // velocity so it reads as a continuation of the swipe), then swap the
            // underlying chapter data while the view is already settled off-screen.
            const duration = slideFinishDuration(draggableWidth + releaseX, releaseMomentum);
            await x.set(-draggableWidth, { duration });
            await navigateToTextChapterInDirection(1);
            await adjustSettingsCache(1);
            await x.set(0, { duration: 0 });
            await tick();
        } else if (committing && releaseX > 0 && hasPrev && navigateBetweenBooksPrev) {
            const duration = slideFinishDuration(draggableWidth - releaseX, releaseMomentum);
            await x.set(draggableWidth, { duration });
            await navigateToTextChapterInDirection(-1);
            await adjustSettingsCache(-1);
            await x.set(0, { duration: 0 });
            await tick();
        } else {
            await x.set(0, { duration: Math.abs(releaseX) });
        }
    }

    function handleMouseDown(event: PointerEvent) {
        if (navigateBetweenBooksPrev || navigateBetweenBooksNext) {
            isDragging = true;
            startX = event.clientX - x.current;
            lastX = x.current;
            lastTime = performance.now();
            momentum = 0;
            maxMomentum = 0;
        }
    }

    function handleMouseMove(event: PointerEvent) {
        if (isDragging) {
            let delta = event.clientX - startX;
            x.set(delta, { duration: 0 });
            if (x.current > 0 && !(hasPrev && navigateBetweenBooksPrev)) {
                x.set(0, { duration: 0 });
                return;
            } else if (x.current < 0 && !(hasNext && navigateBetweenBooksNext)) {
                x.set(0, { duration: 0 });
                return;
            } else if (x.current > draggableWidth) {
                x.set(draggableWidth, { duration: 0 });
            } else if (x.current < -draggableWidth) {
                x.set(-draggableWidth, { duration: 0 });
            }
            const currentTime = performance.now();

            const deltaX = x.current - lastX;
            const deltaT = currentTime - lastTime;

            momentum = deltaX / deltaT;
            maxMomentum = Math.max(momentum, maxMomentum);

            lastTime = currentTime;
            lastX = x.current;
        }
    }

    function measure(node: Element) {
        const observer = new ResizeObserver(([entry]) => {
            draggableWidth = entry.contentRect.width;
            panels_X = panels_X.map((x) => {
                return draggableWidth * Math.sign(x);
            });
        });

        observer.observe(node);

        return {
            destroy() {
                observer.disconnect();
            }
        };
    }

    async function prevChapter() {
        transitionDone = false;
        await navigateToTextChapterInDirection(-1);
        await adjustSettingsCache(-1);
        await x.set(-draggableWidth, { duration: 0 });
        await tick();
        await x.set(0);
        transitionDone = true;
    }
    async function nextChapter() {
        transitionDone = false;
        await navigateToTextChapterInDirection(1);
        await adjustSettingsCache(1);
        await x.set(draggableWidth, { duration: 0 });
        await tick();
        await x.set(0);
        transitionDone = true;
    }

    const minFontSize = config.mainFeatures['text-size-min'] as number;
    const maxFontSize = config.mainFeatures['text-size-max'] as number;
    let lastPinch = 1.0;
    function doPinch(event: CustomEvent<PinchPointerEventDetail>) {
        const currPinch = event.detail.scale;
        bodyFontSize.update((fontSize) => {
            if (Math.abs(currPinch - lastPinch) > 0.1) {
                const newFontSize = currPinch > lastPinch ? fontSize + 1.0 : fontSize - 1.0;
                lastPinch = currPinch;
                const clampedFontSize = Math.max(minFontSize, Math.min(maxFontSize, newFontSize));
                return clampedFontSize;
            } else {
                return fontSize;
            }
        });
    }
</script>

<svelte:window
    bind:innerHeight
    onpointermove={handleMouseMove}
    onpointerup={handleMouseUp}
    onpointercancel={handlePointerCancel}
/>

<!-- flex causes the imported html to display outside of the view port. Use md: -->
<div class="md:flex md:flex-row mx-auto justify-center" style:direction={$direction}>
    <div class="hidden md:flex basis-1/12 justify-center">
        <button
            onclick={prevChapter}
            class="fixed top-1/2 dy-btn dy-btn-circle dy-btn-ghost {hasPrev &&
            navigateBetweenBooksPrev
                ? 'visible'
                : 'invisible'}"
        >
            <ChevronIcon size={36} color="gray" deg={$direction === 'ltr' ? 180 : 0} />
        </button>
    </div>
    <div
        class="basis-5/6 max-w-screen-md"
        style="position: relative; left: {x.current}px; height: {innerHeight}px"
        use:measure
    >
        {#each [0, 1, 2] as i (i)}
            <div
                bind:this={panelElements[i]}
                class="p-2 w-full overflow-y-hidden"
                style="position: absolute; left: {panels_X[i]}px; display: {Math.abs(
                    panels_X[i] + x.current
                ) === draggableWidth
                    ? 'none'
                    : 'block'}; clip-path: inset(0 {1 * panels_X[i] + x.current}px 0 {-1 *
                    panels_X[i] -
                    x.current}px);"
            >
                <main>
                    <div
                        aria-hidden={!settingsCache[i].isActivePanel}
                        class="max-w-screen-md mx-auto"
                        onpointerdown={handleMouseDown}
                        use:pinch
                        onpinch={doPinch}
                        use:swipe={{
                            timeframe: 300,
                            minSwipeDistance: 60,
                            touchAction: 'pan-y'
                        }}
                    >
                        {@render panel(settingsCache[i])}
                    </div>
                </main>
            </div>
        {/each}
    </div>
    <div class="hidden basis-1/12 md:flex justify-center">
        <button
            onclick={nextChapter}
            class="fixed mx-auto top-1/2 dy-btn dy-btn-circle dy-btn-ghost {hasNext &&
            navigateBetweenBooksNext
                ? 'visible'
                : 'invisible'}"
        >
            <ChevronIcon size={36} color="gray" deg={$direction === 'ltr' ? 0 : 180} />
        </button>
    </div>
</div>

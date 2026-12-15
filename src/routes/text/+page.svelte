<script lang="ts">
    import { goto } from '$app/navigation';
    import config, { scriptureConfig } from '$assets/config';
    import contents from '$assets/contents';
    import AudioBar from '$lib/components/AudioBar.svelte';
    import BookSelector from '$lib/components/BookSelector.svelte';
    import BookTabs from '$lib/components/BookTabs.svelte';
    import BottomNavigationBar from '$lib/components/BottomNavigationBar.svelte';
    import ChapterSelector from '$lib/components/ChapterSelector.svelte';
    import HtmlBookView, {
        type Props as HtmlBookViewProps
    } from '$lib/components/HtmlBookView.svelte';
    import Navbar from '$lib/components/Navbar.svelte';
    import ScripturePager, { type PanelProps } from '$lib/components/ScripturePager.svelte';
    import ScriptureViewProskomma, {
        type Props as ScriptureViewProskommaProps
    } from '$lib/components/ScriptureViewProskomma.svelte';
    import StackView from '$lib/components/StackView.svelte';
    import { showTextAppearance } from '$lib/components/TextAppearanceSelector.svelte';
    import TextSelectionToolbar from '$lib/components/TextSelectionToolbar.svelte';
    import {
        checkAudioAvailability,
        playStop,
        seekToVerse,
        updateAudioPlayer
    } from '$lib/data/audio';
    import {
        addSongFavorites,
        isSongFavorite,
        removeSongFavorite,
        songFavoritesLastUpdated
    } from '$lib/data/songFavorites';
    import { getSongTitle } from '$lib/data/songTitles';
    import {
        actionBarColor,
        analytics,
        audioActive,
        audioHighlightElements,
        audioPlayer,
        bodyFontSize,
        bodyLineHeight,
        bookmarks,
        contentsStack,
        convertStyle,
        currentFont,
        direction,
        fontChoices,
        getSettingBoolean,
        getSettingString,
        glossary,
        highlights,
        isFirstLaunch,
        layoutSelected,
        modal,
        ModalType,
        moreThanOneCollection,
        NAVBAR_HEIGHT,
        notes,
        refs,
        s,
        selectedVerses,
        showCollection,
        showDesktopSidebar,
        t,
        themeColors,
        userSettings,
        userSettingsOrDefault
    } from '$lib/data/stores';
    import type { Reference, ReferenceStore } from '$lib/data/stores/reference';
    import {
        AudioIcon,
        BibleIcon,
        FavoriteIcon,
        SearchIcon,
        TextAppearanceIcon,
        TriangleLeftIcon,
        TriangleRightIcon
    } from '$lib/icons';
    import { navigateToText } from '$lib/navigate';
    import { getFeatureValueBoolean, getFeatureValueString } from '$lib/scripts/configUtils';
    import { resolve } from '$lib/utils/paths';
    import { onDestroy, onMount } from 'svelte';
    import type { PageData } from './$types';

    const illustrationURLs = import.meta.glob('./*', {
        eager: true,
        import: 'default',
        query: '?url',
        base: '/src/gen-assets/illustrations'
    }) as Record<string, string>;

    const borders = import.meta.glob('./*', {
        import: 'default',
        eager: true,
        query: '?url',
        base: '/src/gen-assets/borders'
    }) as Record<string, string>;

    interface Props {
        data: PageData;
    }

    let { data }: Props = $props();

    let scrollingUp = $state(true);
    let savedScrollPosition = 0;
    let lastChangeTime = 0;
    function saveScrollPosition() {
        if (scrollingDiv) {
            const now = Date.now();
            const oldSavedScroll = savedScrollPosition;
            savedScrollPosition = scrollingDiv.scrollTop;
            const newScrollingUp = oldSavedScroll - savedScrollPosition > 0;
            if (newScrollingUp != scrollingUp) {
                if (now - lastChangeTime > 500) {
                    // The timing thing fixes a problem with occasional vibrating
                    // when you hit the bottom of the screen
                    scrollingUp = newScrollingUp;
                    lastChangeTime = now;
                }
            }
        }
    }
    $effect(() => {
        if (scrollingDiv) {
            scrollingDiv.scrollTop = savedScrollPosition;
        }
    });
    refs.subscribe((value) => {
        savedScrollPosition = 0;
    });

    let pager: ScripturePager<typeof viewSettings>;
    let activePanel: HTMLElement | undefined = $state();

    const book = $derived(
        scriptureConfig?.bookCollections
            ?.find((x) => x.id === $refs.collection)
            ?.books.find((x) => x.id === $refs.book)
    );
    const bookTabs = $derived(book?.bookTabs); //This should hopefully be reactive and find the book tabs if the current book has them.
    const bookType = $derived(book?.type);
    $effect(() => {
        if (bookType === 'quiz') {
            goto(resolve(`/quiz/${$refs.collection}/${book?.id}`), { replaceState: true });
        }
    });

    const bottomNavBarEnabled = config?.bottomNavBarItems && config?.bottomNavBarItems.length > 0;
    const barType = 'book';

    function getAudioPhraseEndChars(collection: string, book: string, tab: number) {
        return getFeatureValueString(
            scriptureConfig,
            'audio-phrase-end-chars',
            collection,
            book,
            tab > 0 ? tab - 1 : null
        );
    }

    const showSearch = !!config.mainFeatures['search'];
    const showFavorite = $derived(bookType === 'songs');
    let isFavorite = $state(false);
    let songLoading = $state(false);
    let curSong = $state({ collection: '', book: '', id: '', title: '' });
    const showAudio = !!config.mainFeatures['audio-allow-turn-on-off'];

    const viewSettings: (
        | ({ type: 'html' } & HtmlBookViewProps)
        | ({
              type: 'rich';
              references: Pick<ReferenceStore, 'next' | 'prev'>;
          } & ScriptureViewProskommaProps)
        | { type: 'none' }
    ) &
        PanelProps = $derived(
        book?.format === 'html'
            ? {
                  type: 'html',
                  references: $refs,
                  bodyFontSize: $bodyFontSize,
                  bodyLineHeight: $bodyLineHeight,
                  fetch: data.fetch
              }
            : book?.testament !== 'quiz'
              ? {
                    type: 'rich',
                    audioPhraseEndChars: getAudioPhraseEndChars(
                        $refs.collection,
                        $refs.book,
                        $refs.bookTab
                    ),
                    bodyFontSize: $bodyFontSize,
                    bodyLineHeight: $bodyLineHeight,
                    bookmarks: $bookmarks,
                    notes: $notes,
                    highlights: $highlights,
                    maxSelections: config.mainFeatures['annotation-max-select'] as number,
                    redLetters: getSettingBoolean($userSettingsOrDefault, 'red-letters'),
                    references: $refs,
                    glossary: $glossary,
                    themeColors: $themeColors,
                    verseLayout: getSettingString($userSettingsOrDefault, 'verse-layout'),
                    userSettings: $userSettingsOrDefault,
                    font: $currentFont!,
                    proskomma: data?.proskomma,
                    setReference: (ref: Reference) =>
                        navigateToText(ref, { replaceState: true }).then(() =>
                            pager?.setupSettingsCache()
                        ),
                    setBookTab: refs.setBookTab,
                    selectedVerses
                }
              : { type: 'none' }
    );

    type ViewSettings = typeof viewSettings;

    /**
     * Return true if key properties (i.e. those that could be changed by TextAppearanceSelector.svelte) have changed and therefore a full re-render is needed
     *
     * @param prev cached view settings
     * @param curr current view settings
     */
    function triggerPagerReset(prev: ViewSettings, curr: ViewSettings) {
        if (prev.type !== curr.type) {
            return true;
        }
        let ret = false;
        if (prev.type !== 'none' && curr.type !== 'none') {
            // properties rich and html have in common
            ret = prev.bodyFontSize !== curr.bodyFontSize;
            ret ||= prev.bodyLineHeight !== curr.bodyLineHeight;
            // properties unique to rich
            if (prev.type === 'rich' && curr.type === 'rich') {
                ret ||= prev.font !== curr.font;
                ret ||= prev.themeColors !== curr.themeColors;
            }
            // there are no key properties unique to html
        }
        return ret;
    }

    const stackSettings = $derived({
        bodyFontSize: $bodyFontSize,
        bodyLineHeight: $bodyLineHeight,
        font: $currentFont
    });

    const extraIconsExist = $derived(showSearch || showCollection.navbar || showFavorite); //Note: was trying document.getElementById('extraButtons').childElementCount; but that caused it to hang forever.
    let scrollingDiv: HTMLDivElement | undefined = $state();

    let showOverlowMenu = $state(false); //Controls the visibility of the extraButtons div on mobile
    function handleMenuClick() {
        showOverlowMenu = false;
    }

    /**scrolls element with id into view*/
    const scrollTo = (id: string) => {
        let verseId = id === 'start-none' ? '1-a' : id;
        if (!verseId) {
            return;
        }
        let el = findVerseElement(verseId);
        makeElementVisible(el);
    };
    function delayedScroll(id: string) {
        let updateTimer;
        clearTimeout(updateTimer);
        updateTimer = setTimeout(() => {
            scrollTo(id);
        }, 100);
    }
    function delayedSeek(id: string) {
        let updateTimer;
        clearTimeout(updateTimer);
        updateTimer = setTimeout(() => {
            seekToVerse(id);
        }, 1000);
    }
    /**Scroll to start of chapter when reference changes*/
    const newRefScroll = (() => {
        let updateTimer: NodeJS.Timeout;
        return (_: unknown) => {
            clearTimeout(updateTimer);
            updateTimer = setTimeout(() => {
                let verse = $refs.verse;
                if (verse === '' || verse === '1') {
                    delayedScroll('start-none');
                } else {
                    let verseID = verse + '-a';
                    let audioID = verse + 'a';
                    delayedScroll(verseID);
                    updateAudioPlayer($refs);
                    delayedSeek(audioID);
                }
            }, 50);
        };
    })();

    async function saveFavorite() {
        try {
            if (isFavorite) {
                await removeSongFavorite(curSong);
            } else if (curSong.id) {
                await addSongFavorites({
                    collection: curSong.collection,
                    book: curSong.book,
                    id: curSong.id,
                    title: curSong.title || curSong.id
                });
            }
        } catch (error) {
            console.error('Failed to save song favorite', error);
        }
    }

    function makeElementVisible(el?: Element | null) {
        if (el) {
            if (el.classList.contains('scroll-item')) {
                const rect = el.getBoundingClientRect();
                const win = activePanel
                    ?.getElementsByClassName('container')[0]
                    ?.getBoundingClientRect();
                if (scrollingDiv && win) {
                    const scrollTop = scrollingDiv.scrollTop;
                    const scrollHeight = scrollingDiv.clientHeight;
                    const isVisible =
                        rect.top - win.top - 30 >= scrollTop &&
                        rect.bottom - win.top + 30 <= scrollHeight + scrollTop;
                    if (!isVisible) {
                        let newTop = rect.top - win.top - 30;
                        scrollingDiv.scrollTo({ top: newTop, behavior: 'smooth' });
                        if (newTop > 0) {
                            savedScrollPosition = newTop;
                        }
                    }
                }
            }
        }
    }
    function findVerseElement(verseId: string) {
        const [verseNumStr, phrase] = verseId.split('-');
        const verseNum = Number(verseNumStr);

        // Try direct match first
        let el = activePanel?.querySelector(
            `div[data-verse="${verseNumStr}"][data-phrase="${phrase}"]`
        );
        if (el) {
            return el;
        }
        // Fall back: look for ranges
        const candidates = activePanel?.querySelectorAll(`div[data-phrase="${phrase}"]`) ?? [];

        for (const candidate of candidates) {
            const verseAttr = candidate.getAttribute('data-verse');
            if (!verseAttr) {
                continue;
            }

            if (/^\d+-\d+$/.test(verseAttr)) {
                const [start, end] = verseAttr.split('-').map(Number);
                if (verseNum >= start && verseNum <= end) {
                    return candidate;
                }
            }
        }

        return null;
    }
    const highlightColor = $derived($themeColors['TextHighlightColor']);
    let currentVerse = '';
    /**updates highlight*/
    const updateHighlight = (elementIds: string[], color: string) => {
        let container = activePanel?.getElementsByClassName('container')[0];
        // Remove highlighting for currently highlighted verses
        const elements = container?.getElementsByClassName('highlighting');
        for (let i = 0; i < (elements?.length ?? 0); i++) {
            const element = elements![i];
            const node = element.getAttributeNode('style');
            if (node) {
                element.removeAttributeNode(node);
            }
            element.classList.remove('highlighting');
        }

        for (const elementId of elementIds) {
            let containsAlpha = /[a-z]/.test(elementId);
            const adjustedId = containsAlpha ? elementId : elementId + 'a';
            const element = activePanel?.querySelector(`[id="${adjustedId}"]`);
            if (!element) {
                break;
            }
            element.setAttribute('style', 'background-color: ' + color + ';');
            element.classList.add('highlighting');
            const verseSegment = `${element?.getAttribute('data-verse')}-${element?.getAttribute(
                'data-phrase'
            )}`;
            if (verseSegment !== currentVerse) {
                currentVerse = verseSegment;
                makeElementVisible(element);
            }
        }
    };

    $effect(() => {
        if (bookType !== 'songs') {
            isFavorite = false; // If it is not a song book
        } else {
            void $songFavoritesLastUpdated;
            const collection = $refs.collection;
            const bookId = $refs.book;
            const number = $refs.chapter ?? '';
            let stale = false;
            songLoading = true;
            curSong = { collection, book: bookId, id: number, title: '' };

            getSongTitle(collection, bookId, number)
                .then(async (title) => {
                    if (stale) {
                        return;
                    }

                    const song = { collection, book: bookId, id: number, title: title ?? '' };
                    curSong = song;
                    const value = await isSongFavorite(song);
                    if (!stale) {
                        isFavorite = value;
                    }
                })
                .catch((error) => {
                    console.error('Failed to load song favorite state', error);
                })
                .finally(() => {
                    if (!stale) {
                        songLoading = false;
                    }
                });

            return () => {
                stale = true;
            };
        }
    });
    $effect(() => {
        updateHighlight($audioHighlightElements, highlightColor);
    });
    $effect(() => {
        updateAudioPlayer($refs);
    });
    $effect(() => {
        newRefScroll($refs);
    });
    const navBarHeight = $derived(bookTabs ? 'calc(' + NAVBAR_HEIGHT + ' + 2rem)' : NAVBAR_HEIGHT);
    onMount(() => {
        if ($isFirstLaunch) {
            analytics.log('ab_first_run');
            if (showCollection.onFirstLaunch && moreThanOneCollection && !$layoutSelected) {
                goto(resolve(`/layout`));
            }
        }
    });

    let textCopied = $state(false);
    function onTextCopy() {
        textCopied = true;
        setTimeout(() => {
            textCopied = false;
        }, 3000);
    }

    const showContentsBack = $derived(
        contents?.features?.['navigation-type'] === 'up' && $contentsStack.length > 0
    );
    function backNavigation() {
        if (showContentsBack) {
            const menuId = contentsStack.popItem();
            goto(resolve(`/contents/${menuId}`));
        } else if (bookType === 'songs') {
            // Songs are chosen from the song list, so back returns there
            goto(resolve(`/songs/${$refs.collection}/${$refs.book}`), { replaceState: true });
        }
    }
    const showBackButton = $derived(showContentsBack || bookType === 'songs');

    onDestroy(() => {
        // stop audio when changing routes
        playStop();
    });
</script>

<div class="grid grid-rows-[auto_1fr_auto]" style="height:100vh;height:100dvh;">
    <div class="navbar">
        <Navbar {backNavigation} {showBackButton}>
            {#snippet start()}
                <div class={showOverlowMenu ? 'hidden md:flex flex-nowrap' : 'flex flex-nowrap'}>
                    <BookSelector onBookSelection={() => pager?.setupSettingsCache()} />
                    <ChapterSelector onChapterSelection={() => pager?.setupSettingsCache()} />
                </div>
            {/snippet}

            <!-- svelte-ignore a11y_click_events_have_key_events -->
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            {#snippet end()}
                <div
                    class="flex flex-nowrap"
                    onclick={showOverlowMenu ? handleMenuClick : () => ({})}
                >
                    <!-- (mobile) handleMenuClick() is called to collapse the extraButtons menu when any button inside right-buttons is clicked. -->
                    <div class="flex">
                        {#if $refs.hasAudio && showAudio}
                            <!-- Mute/Volume Button -->
                            <button
                                class="dy-btn dy-btn-ghost dy-btn-circle"
                                onclick={() => {
                                    if (!$audioActive) {
                                        checkAudioAvailability();
                                    }
                                    $audioActive = !$audioActive;
                                }}
                            >
                                {#if $audioActive}
                                    <AudioIcon.Volume color={$actionBarColor} />
                                {:else}
                                    <AudioIcon.Mute color={$actionBarColor} />
                                {/if}
                            </button>
                        {/if}
                    </div>
                    <div id="extraButtons" class={showOverlowMenu ? 'flex' : 'hidden md:flex'}>
                        <!-- An overflow menu containing the other right-buttons. On mobile it expands when overflowMenuButton is clicked and collpases when handleMenuClick() is called, on larger screens these buttons are always visible. -->

                        <!-- Song Favorite Icon -->
                        {#if showFavorite}
                            <button
                                class="dy-btn dy-btn-ghost dy-btn-circle"
                                disabled={songLoading}
                                onclick={() => saveFavorite()}
                            >
                                {#if isFavorite}
                                    <FavoriteIcon.FavoriteTrue color={$actionBarColor} />
                                {:else}
                                    <FavoriteIcon.FavoriteFalse color={$actionBarColor} />
                                {/if}
                            </button>
                        {/if}

                        <!-- Search Button -->
                        {#if showSearch}
                            <button
                                class="dy-btn dy-btn-ghost dy-btn-circle"
                                onclick={() => goto(resolve(`/search/${$refs.collection}`))}
                            >
                                <SearchIcon color={$actionBarColor} />
                            </button>
                        {/if}

                        <!-- Text Appearance Selector Button -->
                        {#if showTextAppearance($fontChoices)}
                            <button
                                class="dy-btn dy-btn-ghost dy-btn-circle"
                                onclick={() => modal.open(ModalType.TextAppearance)}
                            >
                                <TextAppearanceIcon color={$actionBarColor} />
                            </button>
                        {/if}

                        <!-- Collection Selector Button -->
                        {#if showCollection.navbar && moreThanOneCollection}
                            <button
                                class="dy-btn dy-btn-ghost dy-btn-circle"
                                onclick={() => goto(resolve(`/layout`))}
                            >
                                <BibleIcon color={$actionBarColor} />
                            </button>
                        {/if}
                    </div>
                    {#if extraIconsExist}
                        <!-- overflowMenuButton (on mobile this toggles the visibility of the extraButtons div) -->
                        <button
                            class="md:hidden dy-btn dy-btn-ghost dy-btn-circle"
                            onclick={(event) => {
                                showOverlowMenu = !showOverlowMenu;
                                event.stopPropagation();
                            }}
                        >
                            <!-- tricky logic: this causes the direction of the arrows to switch when rtl -->
                            {#if showOverlowMenu === ($direction === 'ltr')}
                                <TriangleRightIcon color={$actionBarColor} scale={1.25} />
                            {:else}
                                <TriangleLeftIcon color={$actionBarColor} scale={1.25} />
                            {/if}
                        </button>
                    {/if}
                </div>
            {/snippet}
        </Navbar>
        {#if bookTabs}
            <BookTabs onChangeTab={() => pager?.setupSettingsCache()} />
        {/if}
    </div>

    <div class="flex flex-col overflow-y-auto">
        <div
            class="overflow-y-auto grow overflow-x-hidden"
            bind:this={scrollingDiv}
            onscroll={saveScrollPosition}
        >
            <ScripturePager
                bind:this={pager}
                bind:activePanel
                {viewSettings}
                setSideSettings={(viewSettings, side) => {
                    let ref: ReferenceStore['next'] = { book: null, chapter: null };
                    let bookTab = 0;
                    if (viewSettings.type === 'rich') {
                        if (side === 'next') {
                            ref = viewSettings.references.next;
                        } else {
                            ref = viewSettings.references.prev;
                        }

                        // navigating to a different book resets the tab
                        bookTab =
                            (ref.book ?? viewSettings.references.book) ===
                            viewSettings.references.book
                                ? viewSettings.references.bookTab
                                : 0;
                    }

                    return {
                        ...viewSettings,
                        ...(viewSettings.type === 'rich'
                            ? {
                                  highlights: Promise.resolve([]),
                                  bookmarks: Promise.resolve([]),
                                  notes: Promise.resolve([]),
                                  references: {
                                      ...viewSettings.references,
                                      book: ref.book || viewSettings.references.book,
                                      chapter: ref.chapter || '1',
                                      bookTab
                                  },
                                  audioPhraseEndChars: getAudioPhraseEndChars(
                                      viewSettings.references!.collection,
                                      ref.book || viewSettings.references.book,
                                      bookTab
                                  ),
                                  setBookTab: () => {}
                              }
                            : {})
                    };
                }}
                bookmarks={$bookmarks}
                notes={$notes}
                highlights={$highlights}
                setAnnotations={(viewSettings, annotations) => {
                    if (viewSettings.type === 'rich') {
                        if (annotations.bookmarks) {
                            viewSettings.bookmarks = annotations.bookmarks;
                        }
                        if (annotations.notes) {
                            viewSettings.notes = annotations.notes;
                        }
                        if (annotations.highlights) {
                            viewSettings.highlights = annotations.highlights;
                        }
                    }
                }}
                triggerReset={triggerPagerReset}
            >
                {#snippet panel(settings)}
                    {@const panelBook =
                        settings.type === 'none'
                            ? null
                            : scriptureConfig.bookCollections
                                  ?.find((x) => x.id === settings.references.collection)
                                  ?.books.find((x) => x.id === settings.references.book)}
                    {@const showBorder =
                        settings.type !== 'none' &&
                        !!(
                            scriptureConfig.traits?.['has-borders'] &&
                            (($userSettings['show-border'] ??
                            (settings.type === 'rich' && settings.references.chapter === 'i'))
                                ? getFeatureValueBoolean(
                                      scriptureConfig,
                                      'show-border-intro',
                                      settings.references.collection,
                                      settings.references.book,
                                      settings.type === 'rich' && settings.references.bookTab > 0
                                          ? settings.references.bookTab - 1
                                          : null
                                  )
                                : getFeatureValueBoolean(
                                      scriptureConfig,
                                      'show-border',
                                      settings.references.collection,
                                      settings.references.book,
                                      settings.type === 'rich' && settings.references.bookTab > 0
                                          ? settings.references.bookTab - 1
                                          : null
                                  ))
                        )}
                    {#if panelBook?.type === 'story' && settings.type === 'rich'}
                        {@const illustrationFile =
                            illustrationURLs[
                                `./${
                                    panelBook?.pageIllustrations?.find(
                                        (x) => x.num === Number(settings.references.chapter)
                                    )?.filename
                                }`
                            ]}
                        {#if illustrationFile}
                            <!-- svelte-ignore a11y_missing_attribute -->
                            <img
                                draggable="false"
                                src={illustrationFile}
                                class="w-screen md:max-w-2xl mx-auto object-cover"
                            />
                        {/if}
                    {/if}
                    <div
                        style="--borderImageSource: url({borders['./border.png']});"
                        class:borderimg={showBorder}
                    >
                        {#if panelBook?.format === 'html'}
                            <HtmlBookView {...settings as HtmlBookViewProps} />
                        {:else if settings.type === 'rich' && panelBook?.testament !== 'quiz'}
                            <ScriptureViewProskomma {...settings as ScriptureViewProskommaProps} />
                        {/if}
                    </div>
                {/snippet}
            </ScripturePager>
        </div>
        <!-- Display pop-ups for cross-references, footnotes, etc. -->
        <StackView {...stackSettings} onNavigate={() => pager?.setupSettingsCache()} />
        <!-- TODO: CHECK THAT THIS IS CORRECT, CHANGED FROM INSIDE ABOVE DIV-->
    </div>

    {#if showCollection.viewer && moreThanOneCollection}
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
            class="absolute dy-badge dy-badge-outline dy-badge-md rounded-xs p-1 inset-e-3 m-1"
            style:top={navBarHeight}
            style={convertStyle($s?.['ui.pane1.name'])}
            onclick={() => goto(resolve(`/layout`))}
        >
            {scriptureConfig.bookCollections?.find((x) => x.id === $refs.collection)
                ?.collectionAbbreviation}
        </div>
    {/if}
    {#if textCopied}
        <div
            class="flex h-12 p-2 bg-black text-white items-center justify-center text-center text-sm"
        >
            {$t['Text_Copied']}
        </div>
    {:else if $selectedVerses.length > 0 && !$audioPlayer.playing}
        <div class="text-selection">
            <TextSelectionToolbar oncopy={onTextCopy} />
        </div>
    {:else if $refs.hasAudio && $audioActive}
        <!-- Upgrading to DaisyUI 3, bottom-0 became bottom=-(height of bar) -->
        <div class="audio-bar p-0" class:audio-bar-desktop={$showDesktopSidebar}>
            <div>
                <AudioBar {checkAudioAvailability} />
            </div>
        </div>
    {/if}
    {#if scrollingUp && bottomNavBarEnabled && !$selectedVerses.length}
        <BottomNavigationBar {barType} />
    {/if}
</div>

<style>
    @media (min-width: 1024px) {
        .audio-bar-desktop {
            left: 320px;
        }
    }

    .borderimg {
        border: 30px solid transparent;
        border-image-source: var(--borderImageSource);
        border-image-slice: 100;
    }
</style>

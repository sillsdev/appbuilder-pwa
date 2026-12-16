<script lang="ts">
    import { goto } from '$app/navigation';
    import { resolve } from '$app/paths';
    import { page } from '$app/state';
    import config, { scriptureConfig } from '$assets/config';
    import BookSelector from '$lib/components/BookSelector.svelte';
    import ChapterSelector from '$lib/components/ChapterSelector.svelte';
    import Navbar from '$lib/components/Navbar.svelte';
    import { docSetFromCollections } from '$lib/data/navigation.js';
    import { bodyFontSize, convertStyle, nextRef, refs, s, songListTab, t } from '$lib/data/stores';
    import { SearchIcon } from '$lib/icons';
    import { navigateToText, navigateToUrl } from '$lib/navigate';
    import * as numerals from '$lib/scripts/numeralSystem';
    import { onMount } from 'svelte';
    import type { PageData } from './$types.js';

    interface Props {
        data: PageData;
    }
    let { data }: Props = $props();

    onMount(() => {
        const docSet = docSetFromCollections(
            scriptureConfig.bookCollections,
            page.params.collection!
        );
        if (
            docSet &&
            ($refs.collection !== page.params.collection || $refs.book !== page.params.id)
        ) {
            refs.set({ docSet, book: page.params.id!, chapter: $refs.chapter });
        }
    });

    const showSearch = !!config.mainFeatures['search'];
    const numeralSystem = $derived(
        numerals.systemForBook(scriptureConfig.bookCollections, $refs.collection, $refs.book)
    );
    let tabs = $derived([
        $t['Song_List_By_Number'],
        $t['Song_List_By_Title'],
        $t['Song_List_Favorites']
    ]);
    // Kept in a store so the tab is still selected after viewing a song and coming back
    const curTab = $derived($songListTab >= 0 && $songListTab < tabs.length ? $songListTab : 0);
    function changeTab(newTab: number) {
        $songListTab = newTab;
    }
    let actionBarColor = $derived($s?.['ui.bar.action']['background-color']);
    let tabUnderlineColor = $derived($s?.['ui.song.tabs']['color']);
    let borderColor = $derived($s?.['ui.song.border']['background-color']);
    const songArray = $derived(
        curTab === 0 ? data.songsByNumber : curTab === 1 ? data.songsByTitle : data.songsByFavorite
    );

    async function completeNavigation(songNumber: string) {
        nextRef.reset();
        await navigateToText(
            {
                docSet: $refs.docSet,
                collection: $refs.collection,
                book: $refs.book,
                chapter: songNumber,
                verse: $nextRef.verse
            },
            { replaceState: true }
        );
    }
</script>

<div class="grid grid-rows-[auto_1fr] h-screen overflow-y-auto" style:font-size="{$bodyFontSize}px">
    <div class="navbar">
        <Navbar>
            {#snippet start()}
                <BookSelector />
                <ChapterSelector />
            {/snippet}
            {#snippet end()}
                <div class="flex items-center">
                    {#if showSearch}
                        <button
                            class="dy-btn dy-btn-ghost dy-btn-circle"
                            onclick={() => goto(resolve(`/search/${$refs.collection}`))}
                        >
                            <SearchIcon color="white" />
                        </button>
                    {/if}
                </div>
            {/snippet}
        </Navbar>
    </div>
    <div class="min-h-0">
        <div
            class="border-t border-base-content/10 dy-tabs dy-tabs-border w-full justify-start"
            style:background-color={actionBarColor}
        >
            {#each tabs as songTab, i}
                <button
                    class="dy-tab {curTab === i ? 'dy-tab-active' : ''} "
                    onclick={() => changeTab(i)}
                    style={convertStyle($s?.['ui.song.tabs'])}
                    style:border-color={curTab === i ? tabUnderlineColor : ''}
                >
                    {songTab}
                </button>
            {/each}
        </div>
        {#each songArray as song}
            <button
                class="w-full block justify-start text-start ps-10 border"
                style:border-color={borderColor}
                onclick={() => completeNavigation(song.number)}
            >
                <span style={convertStyle($s?.['ui.song.number'])}
                    >{numerals.formatNumber(numeralSystem, song.number)}</span
                >
                <span class="ps-2" style={convertStyle($s?.['ui.song.title'])}>{song.title}</span>
            </button>
        {/each}
    </div>
</div>

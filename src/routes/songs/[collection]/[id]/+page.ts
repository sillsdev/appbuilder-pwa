import { getSongFavoritesByBook } from '$lib/data/songFavorites';
import { referenceStore } from '$lib/data/stores/reference';
import type { PageLoad } from './$types';

const songs: Record<string, string> = import.meta.glob('./*.txt', {
    import: 'default',
    eager: true,
    base: '/src/gen-assets/songs',
    query: '?url'
});

export const load: PageLoad = async ({ params, fetch, depends }) => {
    depends('note:songFavorites');
    const id = params.id;
    const collection = params.collection;
    const refs = referenceStore();

    let titleData = '';
    let numberData = '';
    let favoriteData;

    try {
        const titleKey = `./${collection}-${id}-songs-by-title.txt`;
        const titleUrl = songs[titleKey];
        if (!titleUrl) {
            console.error(`Song text asset not found for key ${titleKey}`);
        } else {
            titleData = await fetch(titleUrl).then((r) => r.text());
        }
    } catch (error) {
        console.error('Error fetching song title text file:', error);
    }

    try {
        const numberKey = `./${collection}-${id}-songs-by-number.txt`;
        const numberUrl = songs[numberKey];
        if (!numberUrl) {
            console.error(`Song text asset not found for key ${numberKey}`);
        } else {
            numberData = await fetch(numberUrl).then((r) => r.text());
        }
    } catch (error) {
        console.error('Error fetching song number text file:', error);
    }

    try {
        favoriteData = (await getSongFavoritesByBook({ collection: collection, book: id })).map(
            (favorite) => ({ number: favorite.id, title: favorite.title })
        );
    } catch (error) {
        console.error('Failed to open Favorite Songs Database Error: ' + error);
    }

    return {
        songsByTitle: titleData
            .split(/\r?\n/)
            .map((line) => line.split('\t'))
            .filter((parts) => parts.length === 2)
            .map((parts) => ({ number: parts[0], title: parts[1] })),
        songsByNumber: numberData
            .split(/\r?\n/)
            .map((line) => line.split('\t'))
            .filter((parts) => parts.length === 2)
            .map((parts) => ({ number: parts[0], title: parts[1] })),
        songsByFavorite: favoriteData
    };
};

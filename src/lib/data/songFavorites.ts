import { invalidate } from '$app/navigation';
import { openDB, type DBSchema } from 'idb';
import { writable } from 'svelte/store';

export interface SongFavoriteItem {
    date: number;
    docSet: string;
    collection: string;
    book: string;
    song: string;
    bookIndex: number;
}

interface SongFavorites extends DBSchema {
    songFavorites: {
        key: number;
        value: SongFavoriteItem;
        indexes: {
            'collection, book, song': string[];
        };
    };
}

let songFavoritesDB: Awaited<ReturnType<typeof openDB<SongFavorites>>> | null = null;

async function openSongFavorites() {
    if (!songFavoritesDB) {
        songFavoritesDB = await openDB<SongFavorites>('songFavorites', 1, {
            upgrade(db) {
                const favoriteStore = db.createObjectStore('songFavorites', { keyPath: 'date' });

                favoriteStore.createIndex('collection, book, song', ['collection', 'book', 'song']);
            }
        });
    }

    return songFavoritesDB;
}

export async function addSongFavorites(collection: string, book: string, song: string) {
    const songFavorites = await openSongFavorites();

    const date = new Date()[Symbol.toPrimitive]('number');
    const item = { date, collection, book, song };
    //await songFavorites.add('songFavorites', item);
    //notifyUpdated();
}

export async function removeSongFavorite(date: number) {
    const songFavorite = await openSongFavorites();
    await songFavorite.delete('songFavorites', date);
    notifyUpdated();
}

export async function getSongFavoritesByBook(item: {
    collection: string;
    book: string;
}): Promise<SongFavoriteItem[]> {
    const favorites = await openSongFavorites();
    const tx = favorites.transaction('songFavorites', 'readonly');
    const index = tx.store.index('collection, book, song');
    const result = await index.getAll([item.collection, item.book]);
    await tx.done;
    return result;
}

export async function getSongFavoritesByCollection(item: {
    collection: string;
}): Promise<SongFavoriteItem[]> {
    const favorites = await openSongFavorites();
    const tx = favorites.transaction('songFavorites', 'readonly');
    const index = tx.store.index('collection, book, song');
    const result = await index.getAll([item.collection]);
    await tx.done;
    return result;
}

export async function isSongFavorite(item: {
    collection: string;
    book: string;
    song: string;
}): Promise<boolean> {
    const favorites = await openSongFavorites();
    const tx = favorites.transaction('songFavorites', 'readonly');
    const index = tx.store.index('collection, book, song');
    const result = await index.get([item.collection, item.book, item.song]);
    await tx.done;

    return result === undefined ? false : result.song === undefined;
}

function test() {
    //addSongFavorites( )
}

function notifyUpdated() {
    songFavoritesLastUpdated.set(Date.now());
    invalidate('note:songFavorites');
}

export const songFavoritesLastUpdated = writable(Date.now());

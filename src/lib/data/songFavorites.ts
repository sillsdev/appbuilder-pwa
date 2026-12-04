import { invalidate } from '$app/navigation';
import { openDB, type DBSchema } from 'idb';
import { writable } from 'svelte/store';

export interface SongFavoriteItem {
    collection: string;
    book: string;
    song: string;
}

interface SongFavorites extends DBSchema {
    songFavorites: {
        key: [string, string, string];
        value: SongFavoriteItem;
    };
}

let songFavoritesDB: Awaited<ReturnType<typeof openDB<SongFavorites>>> | null = null;

async function openSongFavorites() {
    if (!songFavoritesDB) {
        songFavoritesDB = await openDB<SongFavorites>('songFavorites', 2, {
            upgrade(db) {
                if (db.objectStoreNames.contains('songFavorites')) {
                    db.deleteObjectStore('songFavorites');
                }
                db.createObjectStore('songFavorites', {
                    keyPath: ['collection', 'book', 'song']
                });
            }
        });
    }

    return songFavoritesDB;
}

export async function addSongFavorites(collection: string, book: string, song: string) {
    const songFavorites = await openSongFavorites();
    await songFavorites.put('songFavorites', { collection, book, song });
    notifyUpdated();
}

export async function removeSongFavorite(item: SongFavoriteItem) {
    const songFavorites = await openSongFavorites();
    await songFavorites.delete('songFavorites', [item.collection, item.book, item.song]);
    notifyUpdated();
}

export async function getSongFavoritesByBook(item: {
    collection: string;
    book: string;
}): Promise<SongFavoriteItem[]> {
    const songFavorites = await openSongFavorites();
    const range = IDBKeyRange.bound(
        [item.collection, item.book, ''],
        [item.collection, item.book, '￿']
    );
    return songFavorites.getAll('songFavorites', range);
}

export async function getSongFavoritesByCollection(item: {
    collection: string;
}): Promise<SongFavoriteItem[]> {
    const songFavorites = await openSongFavorites();
    const range = IDBKeyRange.bound(
        [item.collection, '', ''],
        [item.collection, '￿', '￿']
    );
    return songFavorites.getAll('songFavorites', range);
}

export async function isSongFavorite(item: {
    collection: string;
    book: string;
    song: string;
}): Promise<boolean> {
    const songFavorites = await openSongFavorites();
    const result = await songFavorites.get('songFavorites', [
        item.collection,
        item.book,
        item.song
    ]);
    return result !== undefined;
}

function notifyUpdated() {
    songFavoritesLastUpdated.set(Date.now());
    invalidate('note:songFavorites');
}

export const songFavoritesLastUpdated = writable(Date.now());

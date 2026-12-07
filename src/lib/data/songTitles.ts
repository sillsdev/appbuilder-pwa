const songNumberFiles: Record<string, string> = import.meta.glob('./*-songs-by-number.txt', {
    import: 'default',
    eager: true,
    base: '/src/gen-assets/songs',
    query: '?url'
});

export async function getSongTitle(
    collection: string,
    book: string,
    number: string
): Promise<string | undefined> {
    const url = songNumberFiles[`./${collection}-${book}-songs-by-number.txt`];
    if (!url) {
        return undefined;
    }
    const text = await fetch(url).then((r) => r.text());
    const line = text
        .split(/\r?\n/)
        .map((row) => row.split('\t'))
        .find((parts) => parts.length === 2 && parts[0] === number);
    return line?.[1];
}

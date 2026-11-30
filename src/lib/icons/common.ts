import { themeColors } from '$lib/data/stores';
import { derived } from 'svelte/store';

export interface IconProps {
    color?: string;
    size?: number | string;
}

export const iconDefaults = derived(
    themeColors,
    ($themeColors) =>
        ({
            color: $themeColors['_iconColor'],
            size: 24
        }) as const satisfies IconProps
);

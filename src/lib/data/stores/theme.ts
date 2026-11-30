import config from '$assets/config';
import { derived } from 'svelte/store';
import { persistedLocal } from './storage';

//** themes */
// rough port of AppConfig.java:getColorThemeDisplayOrder
const themeOrder: string[] = ['Normal', 'Sage', 'Rose', 'Sepia', 'Charcoal', 'Dark'] as const;
function orderThemes(theme: string) {
    const i = themeOrder.indexOf(theme);
    return i < 0 ? 100 : i;
}

export const themes =
    config.themes
        ?.filter((x) => x.enabled)
        ?.map((theme) => theme.name)
        .sort((a, b) => orderThemes(a) - orderThemes(b)) ?? [];
export const themeDefault = config.defaultTheme ?? '';
export const theme = persistedLocal('theme', themeDefault);

export const themeColors = derived(theme, ($theme) => {
    const theme = config.themes?.find((x) => x.name == $theme);
    const colorSet = theme?.colorSets.find((x) => x.type === 'main');
    return {
        ...(colorSet?.colors ?? {}),
        _iconColor: themeIsDark($theme) ? 'white' : 'black',
        _buttonBorderColor: themeIsDark($theme) ? 'white' : '#888888',
        _bookmarkColor: '#b10000'
    } as Record<string, string>;
});

export const themeBookColors = derived(theme, ($theme) => {
    const theme = config.themes?.find((x) => x.name == $theme);
    const colorSet = theme?.colorSets.find((x) => x.type === 'books');
    return colorSet?.colors ?? {};
});

/**
 * treat Dark and Charcoal as dark themes
 */
export function themeIsDark(theme: string) {
    return theme === 'Dark' || theme === 'Charcoal';
}

const resolveColor = (colorValue: string, colors: Record<string, string>) => {
    if (colorValue.startsWith('#')) {
        return colorValue;
    } else if (colors[colorValue]) {
        return colors[colorValue];
    }

    // color not in colors map (e.g. 'white' )
    return colorValue;
};

// Convert style to string format for inline styling
export const convertStyle = (style?: Record<string, string>) => {
    let result = '';
    if (style) {
        for (const x in style) {
            result += `${x}:${style[x]};`;
        }
    }
    return result;
};

export const s = derived(themeColors, ($themeColors) => {
    return config.styles?.reduce(
        (styleProperties, style) => {
            const properties = style.properties;
            const newProperties = { ...properties };
            Object.keys(newProperties).forEach((prop) => {
                if (prop.endsWith('color')) {
                    newProperties[prop] = resolveColor(newProperties[prop], $themeColors);
                }
            });
            styleProperties[style.name] = newProperties;
            return styleProperties;
        },
        {} as Record<string, Record<string, string>>
    );
});

export const actionBarColor = derived(s, ($s) => $s?.['ui.bar.action']?.['color'] ?? 'inherit');

export const backgroundColor = derived(
    [s, themeColors],
    ([$s, $themeColors]) =>
        $s?.['ui.background']?.['background-color'] ?? $themeColors['BackgroundColor']
);

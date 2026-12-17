import type {
    AppConfig,
    BookCollectionConfig,
    BookConfig,
    DictionaryConfig,
    FeatureConfig,
    FeatureValue,
    ScriptureConfig,
    StyleConfig
} from '$config';

/**
 * @param featureTree list of feature records, from highest to lowest precedence
 * @param key
 * @param altKey
 */
function resolveFeature(featureTree: (FeatureConfig | undefined)[], key: string, altKey?: string) {
    let value: FeatureValue = 'inherit';
    let i = 0;
    while (value === 'inherit' && i < featureTree.length) {
        const config = featureTree[i];
        if (config) {
            let feature = config[key];
            if (altKey && (feature === 'inherit' || feature == null)) {
                feature = config[altKey];
            }

            if (feature != null) {
                value = feature;
            }
        }
        i++;
    }

    if (value === 'inherit') {
        console.error(`Failed to resolve feature ${key}${altKey ? ` (alt: ${altKey})` : ''}!`);
        return undefined;
    }

    return value;
}

export function getFeatureValueBoolean(
    config: ScriptureConfig,
    feature: string,
    collectionId: string,
    bookId: string,
    bookTabIdx: number | null
): boolean {
    let returnValue = false;

    const collection = config.bookCollections?.find((x) => x.id === collectionId);
    const book = collection?.books.find((x) => x.id === bookId);
    const bookTab = bookTabIdx !== null ? book?.bookTabs?.tabs[bookTabIdx] : undefined;

    const value = resolveFeature(
        [bookTab?.features, book?.features, collection?.features, config.mainFeatures],
        feature,
        feature === 'show-border-intro' ? 'show-border' : undefined
    );

    if (value === true || value === 'yes' || value === 'true') {
        returnValue = true;
    }
    // console.log('getFeatureValueBoolean %o %o %o', feature, value, returnValue);

    return returnValue;
}
export function getFeatureValueString(
    config: ScriptureConfig,
    feature: string,
    collectionId: string,
    bookId: string,
    bookTabIdx: number | null
): string {
    const collection = config.bookCollections?.find((x) => x.id === collectionId);
    const book = collection?.books.find((x) => x.id === bookId);
    const bookTab = bookTabIdx !== null ? book?.bookTabs?.tabs[bookTabIdx] : undefined;

    const value = resolveFeature(
        [bookTab?.features, book?.features, collection?.features, config.mainFeatures],
        feature,
        feature === 'show-border-intro' ? 'show-border' : undefined
    ) as string;
    // console.log('getFeatureValueString %o %o', feature, value);
    return value ?? '';
}
export function checkFeatureValueIs(
    config: ScriptureConfig,
    feature: string,
    expectedValue: FeatureValue,
    bc: string,
    book: string,
    bookTab: number | null
) {
    expectedValue = expectedValue.toString();
    if (['true', 'false'].includes(expectedValue)) {
        return (
            getFeatureValueBoolean(config, feature, bc, book, bookTab).toString() === expectedValue
        );
    } else {
        return getFeatureValueString(config, feature, bc, book, bookTab) === expectedValue;
    }
}
export function hasFeature(config: AppConfig, feature: string) {
    return config.mainFeatures[feature] != null;
}

// Make config a parameter for testing.
export function getStyle(
    bookCollections:
        | (Pick<BookCollectionConfig, 'id'> & {
              style?: Partial<StyleConfig>;
              books: (Pick<BookConfig, 'id'> & { style?: Partial<StyleConfig> })[];
          })[]
        | undefined,
    option: keyof StyleConfig,
    bc: string,
    book: string
): string | number {
    const bcData = bookCollections?.find((x) => x.id === bc);
    const bookData = bcData?.books.find((x) => x.id === book);
    // Use the style of the book, if defined.
    if (bookData?.style?.[option] && bookData.style[option] !== 'inherit') {
        return bookData.style[option];
    }
    // Otherwise, fall back on the collection style
    if (bcData?.style?.[option]) {
        return bcData.style[option];
    }
    // No style was found.
    return '';
}

export function isSAB(data: Pick<AppConfig, 'programType'>): data is ScriptureConfig {
    return data.programType === 'SAB';
}

export function isDAB(data: Pick<AppConfig, 'programType'>): data is DictionaryConfig {
    return data.programType === 'DAB';
}

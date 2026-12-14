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

function resolveFeature<F extends FeatureValue>(
    init: F,
    config: FeatureConfig | undefined,
    key: string,
    mainFeatures: FeatureConfig
): F {
    if (config) {
        const feature = config[key];
        if (
            key === 'show-border-intro' &&
            feature === 'inherit' &&
            mainFeatures['show-border'] != null
        ) {
            return mainFeatures['show-border'] as F;
        } else if (feature != null && feature !== 'inherit') {
            return config[key] as F;
        }
    }
    return init;
}

export function getFeatureValueBoolean(
    config: ScriptureConfig,
    feature: string,
    collectionId: string,
    bookId: string,
    bookTab: number | null
): boolean {
    let returnValue = false;
    let value = config.mainFeatures[feature];

    const collection = config.bookCollections?.find((x) => x.id === collectionId);
    value = resolveFeature(value, collection?.features, feature, config.mainFeatures);

    const book = collection?.books.find((x) => x.id === bookId);
    value = resolveFeature(value, book?.features, feature, config.mainFeatures);
    if (bookTab !== null) {
        value = resolveFeature(
            value,
            book?.bookTabs?.tabs[bookTab]?.features,
            feature,
            config.mainFeatures
        );
    }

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
    bookTab: number | null
): string {
    let value = config.mainFeatures[feature] as string;

    const collection = config.bookCollections?.find((x) => x.id === collectionId);
    value = resolveFeature(value, collection?.features, feature, config.mainFeatures);

    const book = collection?.books.find((x) => x.id === bookId);
    value = resolveFeature(value, book?.features, feature, config.mainFeatures);
    if (bookTab !== null) {
        value = resolveFeature(
            value,
            book?.bookTabs?.tabs[bookTab]?.features,
            feature,
            config.mainFeatures
        );
    }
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

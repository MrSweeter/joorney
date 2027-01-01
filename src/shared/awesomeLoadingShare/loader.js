import { Runtime } from '../../utils/browser.js';

export const JOORNEY_LOADER = 'joorney://loader';

// The settings store these keys instead of an extension URL: the URL embeds the extension id, which differs per browser.
// name: a brand, the same in every language
const BUILT_IN_LOADERS = {
    [JOORNEY_LOADER]: { file: 'images/loading/joorney.svg', name: 'Joorney' },
    'joorney://loader-moon': { file: 'images/loading/moon.svg', nameKey: 'optionsAwl_loaderMoon' },
    'joorney://loader-signal': { file: 'images/loading/signal.svg', nameKey: 'optionsAwl_loaderSignal' },
};

export const isBuiltInLoader = (image) => Object.hasOwn(BUILT_IN_LOADERS, image);

/** @param {(key: string) => string} t - given by the caller: the content script uses this file without the translations */
export function builtInLoaderName(image, t) {
    const { name, nameKey } = BUILT_IN_LOADERS[image];
    return name ?? t(nameKey);
}

export function resolveLoaderImage(image) {
    return isBuiltInLoader(image) ? Runtime.getURL(BUILT_IN_LOADERS[image].file) : image;
}

// Built-in and always first, even for profiles whose stored list predates them.
export function withBuiltInLoaders(images) {
    return [...Object.keys(BUILT_IN_LOADERS), ...(images || []).filter((img) => !isBuiltInLoader(img))];
}

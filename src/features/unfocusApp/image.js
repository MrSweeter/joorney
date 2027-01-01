import { Runtime } from '../../utils/browser.js';

// Stored in settings instead of an extension URL, which embeds the extension id (same as JOORNEY_LOADER in
// src/shared/awesomeLoadingShare/loader.js)
const BUILT_IN_IMAGES = {
    'joorney://superfocus-light': 'images/superfocus/light.svg',
    'joorney://superfocus-dark': 'images/superfocus/dark.svg',
};

export function resolveSuperfocusImage(image) {
    return Object.hasOwn(BUILT_IN_IMAGES, image) ? Runtime.getURL(BUILT_IN_IMAGES[image]) : image;
}

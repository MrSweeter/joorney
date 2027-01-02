import ContentFeature from '../../generic/content.js';
import { isOdooWebsite } from '../../utils/authorize.js';
import { resolveLoaderImage } from './loader.js';

export default class AwesomeLoadingShareContentFeature extends ContentFeature {
    constructor(configuration) {
        super(configuration);
        this.loadingID = null;
    }

    async loadFeature(url) {
        const exist = document.getElementsByName(this.loadingID);
        if (exist.length > 0) return;
        if (!isOdooWebsite(url)) return;

        await this.loadSettings();
        const image = await this.getLoadingImage();
        if (image) {
            this.appendLoadingToDOM(resolveLoaderImage(image));
        }
    }

    // What getInnerStyle needs besides the image
    async loadSettings() {}

    getInnerStyle(_image) {
        return '';
    }

    async getLoadingImage() {
        return '';
    }

    appendLoadingToDOM(image) {
        const styleTemplate = document.createElement('template');
        styleTemplate.innerHTML = this.getInnerStyle(image);
        document.documentElement.appendChild(styleTemplate.content.firstChild);
    }

    async onPopupMessage(msg) {
        const img = this.getImageFromNavigationMessage(msg);
        if (img || img === false) {
            // Before the old loader is removed: two messages in a row keep their order, and never leave two loaders
            await this.loadSettings();
            const exist = Array.from(document.getElementsByName(this.loadingID));
            for (const e of exist) e.remove();
            if (img && isOdooWebsite(msg.url)) this.appendLoadingToDOM(resolveLoaderImage(img));
        }
    }

    getImageFromNavigationMessage(_msg) {
        return '';
    }
}

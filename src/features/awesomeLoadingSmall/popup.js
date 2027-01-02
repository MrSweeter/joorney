import AwesomeLoadingSharePopupFeature from '../../shared/awesomeLoadingShare/popup.js';
import { StorageSync } from '../../utils/browser.js';
import configuration from './configuration.js';

export default class AwesomeLoadingSmallPopupFeature extends AwesomeLoadingSharePopupFeature {
    constructor() {
        super(configuration, 'awesomeLoadingSmallImage');
    }

    async render(active) {
        await super.render(active);
        const { awesomeLoadingSmallPillEnabled } = await StorageSync.get({
            awesomeLoadingSmallPillEnabled: configuration.defaultSettings.awesomeLoadingSmallPillEnabled,
        });
        this.container
            .querySelector('[data-role="preview"]')
            .classList.toggle('has-pill', awesomeLoadingSmallPillEnabled);
    }
}

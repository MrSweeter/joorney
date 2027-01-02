import AwesomeLoadingShareContentFeature from '../../shared/awesomeLoadingShare/content.js';
import { StorageSync } from '../../utils/browser.js';
import configuration from './configuration.js';

// [ODOO] saas-19.1+ The indicator is in a pill, made of Bootstrap classes with !important. Without it, the image is at
// the place it has in the older versions, which have no o_loading_indicator_wrap
const NO_PILL_STYLE = `
                /* Two classes: one is not enough against .p-2, when Odoo's styles come after this one */
                .o_loading_indicator_wrap.fixed-bottom {
                    padding: 0 !important;
                }

                .o_loading_indicator_wrap > .o_loading_indicator {
                    /* No space of the text line under the image */
                    vertical-align: bottom;
                    padding: 4px !important;
                    background: none !important;
                    border: 0 !important;
                    border-radius: 0 !important;
                    box-shadow: none !important;
                }
`.trim();

export default class AwesomeLoadingSmallContentFeature extends AwesomeLoadingShareContentFeature {
    constructor() {
        super(configuration);
        this.loadingID = 'joorney-awesome-loading-small';
        this.hasPill = configuration.defaultSettings.awesomeLoadingSmallPillEnabled;
    }

    async loadSettings() {
        const { awesomeLoadingSmallPillEnabled } = await StorageSync.get({
            awesomeLoadingSmallPillEnabled: configuration.defaultSettings.awesomeLoadingSmallPillEnabled,
        });
        this.hasPill = awesomeLoadingSmallPillEnabled;
    }

    getInnerStyle(image) {
        return `
            <style name="${this.loadingID}" type="text/css">

                .o_loading_indicator {

                    content: url("${CSS.escape(image)}");
                    background-color: unset;

                    /* Resize the image automatically */
                    max-height: 46px;
                }
                ${this.hasPill ? '' : NO_PILL_STYLE}
            </style>
        `.trim();
    }

    async getLoadingImage() {
        const { awesomeLoadingSmallImage } = await StorageSync.get({
            awesomeLoadingSmallImage: false,
        });
        return awesomeLoadingSmallImage;
    }

    getImageFromNavigationMessage(msg) {
        return msg.awesomeLoadingSmallImage;
    }
}

import ContentFeature from '../../generic/content.js';
import configuration from './configuration.js';

export default class FEATURE_CLASS_NAMEContentFeature extends ContentFeature {
    constructor() {
        super(configuration);
    }

    async loadFeature(_url) {
        // TODO: what the feature does on the page, what it adds is removed in unload()
    }
    //#if onDocumentDOMChange

    async onDocumentDOMChange(_mutations) {
        // TODO: called very often, filter the mutations first
    }
    //#endif
    //#if onRequestCompleted

    async onRequestCompleted(_msg) {
        // TODO: called for the requests of every feature (trigger.onrequest), not only the ones of this feature
    }
    //#endif
    //#if onPopupMessage

    async onPopupMessage(_msg) {
        // TODO: follow the popup without a reload, the message comes from getNotificationMessage() of popup.js
    }
    //#endif
}

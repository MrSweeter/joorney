import BackgroundFeature from '../../generic/background.js';
import configuration from './configuration.js';

export default class FEATURE_CLASS_NAMEBackgroundFeature extends BackgroundFeature {
    constructor() {
        super(configuration);
    }

    async loadFeature(_tab, _url, _args) {
        // TODO: what the feature does, 'args' comes from getArgs() of background_trigger.js
    }
}

import OptionCustomizationFeature from '../../generic/option_customization.js';
import configuration from './configuration.js';

// The switches (options/pages/feature/settings.js) are wired by OptionCustomizationFeature
export default class ChatterLayoutOptionCustomizationFeature extends OptionCustomizationFeature {
    constructor() {
        super(configuration);
    }
}

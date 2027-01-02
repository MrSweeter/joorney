import OptionCustomizationFeature, { settingSwitchesHTML } from '../../generic/option_customization.js';
import configuration from './configuration.js';

export default class FEATURE_CLASS_NAMEOptionCustomizationFeature extends OptionCustomizationFeature {
    constructor() {
        super(configuration);
    }

    // Settings tab of the feature page; '<button role="switch" data-setting>' switches are wired
    blockHTML() {
        // TODO: one row per setting, { setting, icon, labelKey, helpKey }, share them with popup.js (setting_rows.js)
        return settingSwitchesHTML([]);
    }
}

import OptionCustomizationFeature, { noteHTML, settingSwitchesHTML } from '../../generic/option_customization.js';
import { t } from '../../utils/i18n.js';
import configuration from './configuration.js';
import { SETTING_ROWS } from './setting_rows.js';

export default class PinMessageOptionCustomizationFeature extends OptionCustomizationFeature {
    constructor() {
        super(configuration);
    }

    blockHTML() {
        return `${settingSwitchesHTML(SETTING_ROWS)}${noteHTML(t('optionsFeature_behaviourHelp'))}`;
    }
}

import { PopupCustomizableFeature, settingSwitchesHTML } from '../../generic/popup.js';
import configuration from './configuration.js';
import { SETTING_ROWS } from './setting_rows.js';

export default class ChatterLayoutPopupFeature extends PopupCustomizableFeature {
    constructor() {
        super(configuration);
    }

    blockHTML() {
        return settingSwitchesHTML(SETTING_ROWS);
    }
}

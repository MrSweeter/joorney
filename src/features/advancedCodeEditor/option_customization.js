import OptionCustomizationFeature from '../../generic/option_customization.js';
import { StorageSync } from '../../utils/browser.js';
import configuration from './configuration.js';

const SELECTS = [
    { id: 'joorney_advanced_code_editor_theme', key: 'advancedCodeEditorTheme', parse: String },
    { id: 'joorney_advanced_code_editor_font_size', key: 'advancedCodeEditorFontSize', parse: Number },
];

export default class AdvancedCodeEditorOptionCustomizationFeature extends OptionCustomizationFeature {
    constructor() {
        super(configuration);
    }

    async load() {
        await super.load();
        const settings = await StorageSync.get(this.defaultSettings);
        for (const { id, key, parse } of SELECTS) {
            const select = document.getElementById(id);
            select.value = String(settings[key]);
            select.onchange = () => StorageSync.set({ [key]: parse(select.value) });
        }
    }
}

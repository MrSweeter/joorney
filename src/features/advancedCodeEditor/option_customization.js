import OptionCustomizationFeature from '../../generic/option_customization.js';
import { StorageSync, sendRuntimeMessage } from '../../utils/browser.js';
import { MESSAGE_ACTION } from '../../utils/messaging.js';
import configuration from './configuration.js';
import { drawSample, ODOO_THEME_STYLES } from './option_sample.js';
import { isDownloadedTheme } from './themes.js';
import { THEME, TOOL } from './tools.js';

const THEME_KEY = 'advancedCodeEditorTheme';
const SELECTS = [
    { id: 'joorney_advanced_code_editor_theme', key: THEME_KEY, parse: String },
    { id: 'joorney_advanced_code_editor_font_size', key: 'advancedCodeEditorFontSize', parse: Number },
];
const DEFAULT_SCENE = TOOL.SUGGESTIONS;

export default class AdvancedCodeEditorOptionCustomizationFeature extends OptionCustomizationFeature {
    constructor() {
        super(configuration);
        this.settings = { ...this.defaultSettings };
        this.scene = DEFAULT_SCENE;
        this.themeStyle = ODOO_THEME_STYLES[THEME.ODOO];
    }

    async load() {
        await super.load();
        this.settings = await StorageSync.get(this.defaultSettings);
        this.sample = document.getElementById('joorney_advanced_code_editor_sample');
        // The page was left meanwhile
        if (!this.sample) return;
        this.setupSelects();
        this.setupScenes();
        this.updateShortHelp();
        this.showTheme();
    }

    // Also called by super.load(), before anything is set up
    unload() {
        super.unload();
        this.resizeObserver?.disconnect();
        if (this.followSelects) StorageSync.onChanged?.removeListener(this.followSelects);
        this.followSelects = null;
    }

    setupSelects() {
        const selects = SELECTS.map((select) => ({ ...select, element: document.getElementById(select.id) }));
        const change = (key, value) => {
            this.settings[key] = value;
            if (key === THEME_KEY) this.showTheme();
            else this.draw();
        };
        for (const { element, key, parse } of selects) {
            element.value = String(this.settings[key]);
            element.onchange = () => {
                change(key, parse(element.value));
                StorageSync.set({ [key]: this.settings[key] });
            };
        }

        // The Tools menu above an editor, or another options tab
        this.followSelects = (changes) => {
            for (const { element, key } of selects) {
                if (!changes[key]) continue;
                const value = changes[key].newValue ?? this.defaultSettings[key];
                if (value === this.settings[key]) continue;
                element.value = String(value);
                change(key, value);
            }
        };
        StorageSync.onChanged?.addListener(this.followSelects);
    }

    // Pointing at a tool, or moving to it with the keyboard, shows it in the sample
    setupScenes() {
        const container = this.sample.closest('[data-feature-customization]');
        const show = (target) => {
            const scene = target?.closest('[data-scene]')?.dataset.scene ?? DEFAULT_SCENE;
            if (scene === this.scene) return;
            this.scene = scene;
            this.draw();
        };
        container.addEventListener('pointerover', (event) => show(event.target));
        container.addEventListener('pointerleave', () => show());
        container.addEventListener('focusin', (event) => show(event.target));
        container.addEventListener('focusout', (event) => {
            if (!container.contains(event.relatedTarget)) show();
        });

        // What is over the code is placed from the position of a word
        let width;
        this.resizeObserver = new ResizeObserver(([{ contentRect }]) => {
            if (contentRect.width === width) return;
            width = contentRect.width;
            this.draw();
        });
        this.resizeObserver.observe(this.sample);
    }

    async onSettingSwitch(key, value) {
        this.settings[key] = value;
        this.updateShortHelp();
        this.draw();
    }

    updateShortHelp() {
        const shortHelp = document.querySelector('[role="switch"][data-setting="advancedCodeEditorShortHelp"]');
        if (shortHelp) shortHelp.disabled = !this.settings.advancedCodeEditorHover;
    }

    /**
     * Same request as an editor. The sample keeps its colors until the answer, and takes the ones of Odoo without it.
     */
    async showTheme() {
        const theme = this.settings[THEME_KEY];
        const error = document.getElementById('joorney_advanced_code_editor_theme_error');
        error.hidden = true;
        let themeStyle = ODOO_THEME_STYLES[theme];
        if (isDownloadedTheme(theme)) {
            themeStyle = await sendRuntimeMessage(MESSAGE_ACTION.TO_BACKGROUND.GET_EDITOR_THEME, { theme });
            // Another theme was chosen, or the page was left meanwhile
            if (theme !== this.settings[THEME_KEY] || !this.sample.isConnected) return;
            error.hidden = Boolean(themeStyle);
        }
        this.themeStyle = themeStyle ?? ODOO_THEME_STYLES[THEME.ODOO];
        // In the block: it leaves with the page
        document.getElementById('joorney_advanced_code_editor_theme_style').textContent = this.themeStyle.cssText ?? '';
        this.draw();
    }

    draw() {
        if (this.sample?.isConnected) drawSample(this.sample, this.settings, this.scene, this.themeStyle);
    }
}

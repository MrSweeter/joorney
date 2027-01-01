import OptionCustomizationFeature from '../../generic/option_customization.js';
import { Console, StorageSync, SYNC_ITEM_BYTES, syncItemBytes } from '../../utils/browser.js';
import { getLocaleTag, t } from '../../utils/i18n.js';
import configuration from './configuration.js';

const formatNumber = (number) => number.toLocaleString(getLocaleTag());

export default class AwesomeStyleOptionCustomizationFeature extends OptionCustomizationFeature {
    constructor() {
        super(configuration);
        this.saveAwesomeStyle = this.saveAwesomeStyle.bind(this);
        this.savedCSS = '';
    }

    async load() {
        await super.load();
        document.getElementById('joorney_awe_style_save').onclick = this.saveAwesomeStyle;

        const configuration = await StorageSync.get(this.configuration.defaultSettings);
        this.savedCSS = configuration.awesomeStyleCSS;

        const textareaInput = document.getElementById('joorney_awe_style_css');
        textareaInput.value = this.savedCSS;
        const linesCount = this.savedCSS.split(/\r\n|\r|\n/).length;
        textareaInput.setAttribute('rows', Math.max(linesCount + 2, 10));

        textareaInput.oninput = () => this.renderState();
        textareaInput.onkeydown = (e) => {
            if (e.ctrlKey && e.key === 's') {
                e.preventDefault();
                this.saveAwesomeStyle();
            }
        };
        this.renderState();
        // Nothing to apply yet
        if (!this.savedCSS) document.getElementById('joorney_awe_style_state').textContent = '';
    }

    async saveAwesomeStyle() {
        const textareaInput = document.getElementById('joorney_awe_style_css');
        const css = textareaInput.value;

        // Refused by the sync quota anyway: renderState already says it, with the size to cut
        if (syncItemBytes('awesomeStyleCSS', css) > SYNC_ITEM_BYTES) {
            textareaInput.focus();
            return;
        }

        // Not disabled: the field would lose the focus of a Ctrl+S
        textareaInput.readOnly = true;
        try {
            await StorageSync.set({ awesomeStyleCSS: css });
            this.savedCSS = css;
            this.renderState();
        } catch (error) {
            Console.error(error);
            this.showError(t('optionsPreferences_error_save', error?.message ?? String(error)));
        } finally {
            textareaInput.readOnly = false;
        }
    }

    renderState() {
        const css = document.getElementById('joorney_awe_style_css').value;
        document.getElementById('joorney_awe_style_state').textContent =
            css === this.savedCSS ? t('optionsAwesomeStyle_saved') : t('optionsAwesomeStyle_unsaved');

        const bytes = syncItemBytes('awesomeStyleCSS', css);
        const excess = bytes - SYNC_ITEM_BYTES;
        document.getElementById('joorney_awe_style_size').textContent = t(
            'optionsAwesomeStyle_size',
            formatNumber(bytes),
            formatNumber(SYNC_ITEM_BYTES)
        );
        this.showError(excess > 0 ? t('optionsAwesomeStyle_tooLarge', formatNumber(excess)) : '');
    }

    showError(message) {
        const errorElement = document.getElementById('joorney_awe_style_error');
        errorElement.querySelector('span').textContent = message;
        errorElement.hidden = !message;
    }
}

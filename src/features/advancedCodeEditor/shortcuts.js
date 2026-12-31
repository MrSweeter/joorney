import { t } from '../../utils/i18n.js';

// The keys of tools.js that have another name in another language
const KEY_LABELS = {
    Space: () => t('optionsAdvancedCodeEditor_keySpace'),
    Esc: () => t('optionsAdvancedCodeEditor_keyEscape'),
    click: () => t('optionsAdvancedCodeEditor_keyClick'),
};

/**
 * @param {{shortcuts?: string[][]}} tool
 * @returns {string[]} e.g. "Ctrl+Space"
 */
export const getShortcutLabels = ({ shortcuts = [] }) =>
    shortcuts.map((keys) => keys.map((key) => KEY_LABELS[key]?.() ?? key).join('+'));

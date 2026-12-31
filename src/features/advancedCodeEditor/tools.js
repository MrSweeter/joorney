// Shared by the options page, the content script and the page script

const LANGUAGE_TOOLS = 'lib/ace/ext-language_tools.js';

export const TOOL = {
    SUGGESTIONS: 'suggestions',
    SNIPPETS: 'snippets',
    SEARCH: 'search',
    PALETTE: 'palette',
};

/**
 * Each tool has its switch in the options page. `files` are the Ace extensions it needs, loaded only when it is on.
 * `odooVersion` is the first one shipping the tool itself: Joorney leaves it to Odoo from there.
 */
export const TOOLS = [
    {
        id: TOOL.SUGGESTIONS,
        setting: 'advancedCodeEditorSuggestions',
        files: [LANGUAGE_TOOLS],
        icon: 'auto_awesome',
        labelKey: 'optionsAdvancedCodeEditor_suggestions',
        helpKey: 'optionsAdvancedCodeEditor_suggestionsHelp',
    },
    {
        id: TOOL.SNIPPETS,
        setting: 'advancedCodeEditorSnippets',
        files: [LANGUAGE_TOOLS],
        icon: 'code_blocks',
        labelKey: 'optionsAdvancedCodeEditor_snippets',
        helpKey: 'optionsAdvancedCodeEditor_snippetsHelp',
    },
    {
        // [ODOO] < 19.4: remove the tool, its file, setting and texts once these versions are dropped
        id: TOOL.SEARCH,
        odooVersion: 19.4,
        setting: 'advancedCodeEditorSearch',
        files: ['lib/ace/ext-searchbox.js'],
        icon: 'search',
        labelKey: 'optionsAdvancedCodeEditor_search',
        helpKey: 'optionsAdvancedCodeEditor_searchHelp',
    },
    {
        id: TOOL.PALETTE,
        setting: 'advancedCodeEditorPalette',
        files: ['lib/ace/ext-prompt.js'],
        icon: 'terminal',
        labelKey: 'optionsAdvancedCodeEditor_palette',
        helpKey: 'optionsAdvancedCodeEditor_paletteHelp',
    },
];

export const isToolNeeded = ({ odooVersion }, version) => !odooVersion || Number.parseFloat(version) < odooVersion;

export const THEME = {
    ODOO: 'odoo',
    MONOKAI: 'monokai',
};
export const FONT_SIZES = [10, 12, 13, 14, 16, 18, 20, 24];

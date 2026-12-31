// Shared by the options page, the content script and the page script

const LANGUAGE_TOOLS = 'lib/ace/ext-language_tools.js';

export const TOOL = {
    SUGGESTIONS: 'suggestions',
    SNIPPETS: 'snippets',
};

/**
 * Each tool has its switch in the options page. `files` are the Ace extensions it needs, loaded only when it is on.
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
];

export const THEME = {
    ODOO: 'odoo',
    MONOKAI: 'monokai',
};
export const FONT_SIZES = [10, 12, 13, 14, 16, 18, 20, 24];

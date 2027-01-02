// Shared by the options page, the content script and the page script

// Of lib/ace, and of the themes downloaded by themes.js
export const ACE_VERSION = '1.43.3';
const LANGUAGE_TOOLS = 'lib/ace/ext-language_tools.js';

export const TOOL = {
    SUGGESTIONS: 'suggestions',
    SNIPPETS: 'snippets',
    SEARCH: 'search',
    PALETTE: 'palette',
    STATUS_BAR: 'statusBar',
    LINKS: 'links',
    HOVER: 'hover',
    FULL_SCREEN: 'fullScreen',
};

/**
 * Each tool has its switch in the options page. `files` are the Ace extensions it needs, loaded only when it is on.
 * `odooVersion` is the first one shipping the tool itself: Joorney leaves it to Odoo from there.
 * The Tools menu follows this order, the options page the one of TOOL_GROUPS.
 */
export const TOOLS = [
    {
        id: TOOL.SUGGESTIONS,
        setting: 'advancedCodeEditorSuggestions',
        files: [LANGUAGE_TOOLS],
        icon: 'auto_awesome',
        labelKey: 'optionsAdvancedCodeEditor_suggestions',
        helpKey: 'optionsAdvancedCodeEditor_suggestionsHelp',
        shortcuts: [['Ctrl', 'Space']],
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
        shortcuts: [
            ['Ctrl', 'F'],
            ['Ctrl', 'H'],
        ],
    },
    {
        id: TOOL.PALETTE,
        setting: 'advancedCodeEditorPalette',
        files: ['lib/ace/ext-prompt.js'],
        icon: 'terminal',
        labelKey: 'optionsAdvancedCodeEditor_palette',
        helpKey: 'optionsAdvancedCodeEditor_paletteHelp',
        shortcuts: [['F1'], ['Ctrl', 'L']],
    },
    {
        id: TOOL.STATUS_BAR,
        setting: 'advancedCodeEditorStatusBar',
        files: [],
        icon: 'info',
        labelKey: 'optionsAdvancedCodeEditor_statusBar',
        helpKey: 'optionsAdvancedCodeEditor_statusBarHelp',
    },
    {
        id: TOOL.LINKS,
        setting: 'advancedCodeEditorLinks',
        files: ['lib/ace/ext-linking.js'],
        icon: 'open_in_new',
        labelKey: 'optionsAdvancedCodeEditor_links',
        helpKey: 'optionsAdvancedCodeEditor_linksHelp',
        shortcuts: [['Ctrl', 'click']],
    },
    {
        id: TOOL.HOVER,
        setting: 'advancedCodeEditorHover',
        files: [],
        icon: 'help',
        labelKey: 'optionsAdvancedCodeEditor_hover',
        helpKey: 'optionsAdvancedCodeEditor_hoverHelp',
    },
    {
        id: TOOL.FULL_SCREEN,
        setting: 'advancedCodeEditorFullScreen',
        files: [],
        icon: 'web_asset',
        labelKey: 'optionsAdvancedCodeEditor_fullScreen',
        helpKey: 'optionsAdvancedCodeEditor_fullScreenHelp',
        shortcuts: [['Esc']],
    },
];

export const TOOL_GROUPS = [
    { labelKey: 'optionsAdvancedCodeEditor_groupWrite', tools: [TOOL.SUGGESTIONS, TOOL.SNIPPETS] },
    { labelKey: 'optionsAdvancedCodeEditor_groupUnderstand', tools: [TOOL.HOVER, TOOL.LINKS] },
    {
        labelKey: 'optionsAdvancedCodeEditor_groupMove',
        tools: [TOOL.SEARCH, TOOL.PALETTE, TOOL.STATUS_BAR, TOOL.FULL_SCREEN],
    },
];

export const isToolNeeded = ({ odooVersion }, version) => !odooVersion || Number.parseFloat(version) < odooVersion;

export const THEME = {
    ODOO: 'odoo',
    MONOKAI: 'monokai',
};
export const FONT_SIZES = [10, 12, 13, 14, 16, 18, 20, 24];

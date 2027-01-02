export default {
    id: 'advancedCodeEditor',
    display_name: 'Ace of Code',
    icon: 'keyboard',
    category: 'technical',
    tags: ['debug'],
    video: '',
    trigger: {
        load: true,
        navigate: true,
        ondom: true,
    },
    customization: {
        popup: false,
        option: true,
    },
    defaultSettings: {
        advancedCodeEditorEnabled: false,
        advancedCodeEditorWhitelistMode: false,
        // Joorney mode without the click on the line above the editor
        advancedCodeEditorAutoStart: false,
        // One per tool, see tools.js
        advancedCodeEditorSuggestions: true,
        advancedCodeEditorSnippets: true,
        advancedCodeEditorSearch: true,
        advancedCodeEditorPalette: true,
        advancedCodeEditorStatusBar: true,
        advancedCodeEditorLinks: true,
        advancedCodeEditorHover: true,
        advancedCodeEditorFullScreen: true,
        advancedCodeEditorTheme: 'odoo',
        // 0: the size of Odoo
        advancedCodeEditorFontSize: 0,
        advancedCodeEditorWrap: false,
        // Help on hover: without the flags of a field that have their usual value
        advancedCodeEditorShortHelp: true,
    },
    // The bundled language_tools (lib/ace) crashes on the Ace 1.3.1 of Odoo 17.0
    supported_version: ['18+'],
};

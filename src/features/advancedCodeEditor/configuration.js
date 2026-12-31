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
        option: false,
    },
    defaultSettings: {
        advancedCodeEditorEnabled: false,
        advancedCodeEditorWhitelistMode: false,
    },
    // The bundled language_tools (lib/ace) crashes on the Ace 1.3.1 of Odoo 17.0
    supported_version: ['18+'],
};

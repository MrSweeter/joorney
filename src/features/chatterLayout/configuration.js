export default {
    id: 'chatterLayout',
    display_name: 'Chatter Layout',
    icon: 'right_panel_open',
    category: 'ui',
    tags: ['chatter'],
    video: '',
    trigger: {
        background: false,
        load: true,
        // Not on navigate: unloaded on each record, Odoo's own layout would show for a moment
        navigate: false,
        context: false,
        onrequest: [],
        ondom: true,
    },
    customization: {
        option: true,
        popup: true,
    },
    defaultSettings: {
        chatterLayoutEnabled: false,
        chatterLayoutWhitelistMode: false,
        chatterLayoutResizeEnabled: true,
        chatterLayoutHideEnabled: true,
        chatterLayoutFocusEnabled: true,
    },
    supported_version: ['17+'],
};

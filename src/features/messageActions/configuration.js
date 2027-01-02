export default {
    id: 'messageActions',
    display_name: 'Message Actions',
    icon: 'quickreply',
    category: 'productivity',
    tags: ['chatter'],
    video: '',
    trigger: {
        background: false,
        load: true,
        // Not on navigate: the page stays loaded, its DOM changes are enough
        navigate: false,
        context: false,
        onrequest: [],
        ondom: true,
    },
    customization: {
        option: true,
        popup: false,
    },
    defaultSettings: {
        messageActionsEnabled: false,
        messageActionsWhitelistMode: false,
        // Ids of actions.js
        messageActionsVisible: ['reply-to', 'edit'],
    },
    supported_version: ['17+'],
};

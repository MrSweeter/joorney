export default {
    id: 'ambient',
    display_name: 'Ambient',
    icon: 'landscape',
    category: 'ui',
    tags: ['fun', 'seasonal', 'homeMenu'],
    video: '',
    trigger: {
        background: false,
        load: true,
        navigate: false,
    },
    customization: {
        option: false,
        popup: false,
    },
    defaultSettings: {
        ambientEnabled: false,
        ambientWhitelistMode: false,
        ambientStatus: {}, // By ambient id. Festive ones: a mode (AMBIENT_MODES in ambient.js) or false, seasons: true or false
        ambientHemisphere: 'north', // 'north', 'south': months of the seasons
        ambientSnowEnabled: true,
        ambientSnow: 'globe', // 'globe', 'ball', 'cap', 'frost'
    },
    supported_version: ['17+'],
};

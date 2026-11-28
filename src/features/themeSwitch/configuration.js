export default {
    id: 'themeSwitch',
    display_name: 'Theme Switch',
    icon: 'light_mode',
    category: 'ui',
    tags: ['theme'],
    video: '',
    trigger: {
        background: true,
        load: false,
        navigate: false,
    },
    customization: {
        popup: true,
        option: true,
    },
    __comment__: "themeSwitchMode: 'system', 'autoDark', 'autoLight', 'dynamicLocation', 'dynamicTime'",
    defaultSettings: {
        themeSwitchEnabled: false,
        themeSwitchWhitelistMode: false,
        themeSwitchMode: 'system',
        // Royal Observatory of Belgium (the Belgian Greenwich)
        themeSwitchLocationLatitude: 50.798,
        themeSwitchLocationLongitude: 4.358,
        // Label of the office or search result picked, '' for coordinates typed or from the location button
        themeSwitchLocationName: '',
        themeSwitchDarkStartTime: '20:30',
        themeSwitchDarkStopTime: '07:30',
    },
    supported_version: ['16:19'],
};

export default {
    id: 'awesomeLoadingSmall',
    display_name: 'Awesome Loading Small',
    icon: 'progress_activity',
    category: 'ui',
    tags: ['loading', 'fun'],
    video: '',
    trigger: {
        load: true,
        navigate: true,
    },
    customization: {
        popup: true,
        option: true,
    },
    __comment__:
        'awesomeLoadingImages is shared with awesomeLoadingLarge: only the images of the user, loader.js adds the included ones',
    defaultSettings: {
        awesomeLoadingSmallEnabled: false,
        awesomeLoadingSmallWhitelistMode: false,
        awesomeLoadingSmallImage: 'joorney://loader',
        awesomeLoadingSmallPillEnabled: true,
        awesomeLoadingImages: [],
    },
    supported_version: ['16+'],
};

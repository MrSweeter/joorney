export default {
    id: 'awesomeLoadingLarge',
    display_name: 'Awesome Loading Large',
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
        'awesomeLoadingImages is shared with awesomeLoadingSmall: only the images of the user, loader.js adds the included ones',
    defaultSettings: {
        awesomeLoadingLargeEnabled: false,
        awesomeLoadingLargeWhitelistMode: false,
        awesomeLoadingLargeImage: 'joorney://loader',
        awesomeLoadingImages: [],
    },
    supported_version: ['16:17'],
};

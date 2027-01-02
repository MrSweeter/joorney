// v2 -> v3: leftovers removed, Theme Switch coordinates as numbers, the new superfocus images, the old loader
// images, and Ambient modes.
// Leftovers: until the options fix of 2026-10-28, migrations marked obsolete keys undefined, which storage.sync
// set() ignores, so the v0/v1 keys stayed in sync next to the choices made since. Nothing reads them: they are
// removed, never applied, so no feature changes its state, mode or hosts here. The pre-upgrade backup keeps them.
// Coordinates: strings when typed or left at their default, numbers from the location button. A string that is
// not a coordinate is removed (the default applies, the pre-upgrade backup keeps it).
// Superfocus images: an install stores the defaults, so the old ones are replaced here. An image of the user is kept.
// Loader images: the old defaults leave the list of Awesome Loading, except the one shown by the small loader, which
// becomes an image of the user. The large loader is off (Odoo 16 only): its image does not keep a link in the list.
// Ambient modes: the festive ambients were on or off, they now have a display mode, false when disabled. Two of them are gone.

const LEFTOVER_KEYS = ['originsFilterIsBlacklist', 'starringTaskEffectEnabled', 'starringTaskEffectWhitelistMode'];
const LEFTOVER_HOST_KEYS = ['starringTaskEffect'];

const COORDINATES = { themeSwitchLocationLatitude: 90, themeSwitchLocationLongitude: 180 };

const OLD_DEFAULT_IMAGES = {
    unfocusAppLightImageURL: { from: 'https://i.imgur.com/AkTvOga.png', to: 'joorney://superfocus-light' },
    unfocusAppDarkImageURL: { from: 'https://i.imgur.com/YzShNtH.png', to: 'joorney://superfocus-dark' },
};

const JOORNEY_LOADER = 'joorney://loader';
const OLD_DEFAULT_LOADERS = [
    'https://github.githubassets.com/images/mona-loading-dark.gif',
    'https://media.tenor.com/nBt6RZkFJh8AAAAi/never-gonna.gif',
    'https://static.wikia.nocookie.net/fbbc7304-c0ac-44dc-9ccd-a839ee627a9a/scale-to-width/370',
];

const FESTIVE_AMBIENTS = [
    'odoo-experience-oxp-cpt',
    'future-odoo-experience-cpt',
    'odoo-birthday-evt',
    'new-year-evt',
    'new-year-yly',
    'aprilfool-yly',
    'halloween-yly',
    'new-year-eve-yly',
];
const REMOVED_AMBIENTS = ['valentine-yly', 'patrick-yly'];

// Same rule as the Theme Switch option page, copied: a migrator must not change when the feature does
function parseCoordinate(text, limit) {
    const normalized = text.trim().replace(',', '.');
    if (!normalized) return undefined;
    const value = Number(normalized);
    return Number.isFinite(value) && Math.abs(value) <= limit ? value : undefined;
}

export default function run(configuration) {
    if (!configuration) return {};
    const result = configuration;

    for (const key of LEFTOVER_KEYS) delete result[key];
    for (const origin of Object.values(result.originsFilterOrigins ?? {})) {
        if (!origin || typeof origin !== 'object') continue;
        for (const key of LEFTOVER_HOST_KEYS) delete origin[key];
    }

    for (const [key, limit] of Object.entries(COORDINATES)) {
        if (typeof result[key] !== 'string') continue;
        const value = parseCoordinate(result[key], limit);
        if (value === undefined) delete result[key];
        else result[key] = value;
    }

    for (const [key, { from, to }] of Object.entries(OLD_DEFAULT_IMAGES)) {
        if (result[key] === from) result[key] = to;
    }

    const isUnusedLoader = (image) => OLD_DEFAULT_LOADERS.includes(image) && image !== result.awesomeLoadingSmallImage;
    if (Array.isArray(result.awesomeLoadingImages)) {
        result.awesomeLoadingImages = result.awesomeLoadingImages.filter((image) => !isUnusedLoader(image));
    }
    if (isUnusedLoader(result.awesomeLoadingLargeImage)) result.awesomeLoadingLargeImage = JOORNEY_LOADER;

    const status = result.ambientStatus;
    if (status && typeof status === 'object') {
        for (const id of REMOVED_AMBIENTS) delete status[id];
        for (const id of FESTIVE_AMBIENTS) {
            if (status[id] === true) status[id] = 'once';
        }
    }

    return result;
}

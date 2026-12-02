// v2 -> v3: leftovers removed, and Theme Switch coordinates as numbers.
// Leftovers: until the options fix of 2026-10-28, migrations marked obsolete keys undefined, which storage.sync
// set() ignores, so the v0/v1 keys stayed in sync next to the choices made since. Nothing reads them: they are
// removed, never applied, so no feature changes its state, mode or hosts here. The pre-upgrade backup keeps them.
// Coordinates: strings when typed or left at their default, numbers from the location button. A string that is
// not a coordinate is removed (the default applies, the pre-upgrade backup keeps it).

const LEFTOVER_KEYS = ['originsFilterIsBlacklist', 'starringTaskEffectEnabled', 'starringTaskEffectWhitelistMode'];
const LEFTOVER_HOST_KEYS = ['starringTaskEffect'];

const COORDINATES = { themeSwitchLocationLatitude: 90, themeSwitchLocationLongitude: 180 };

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

    return result;
}

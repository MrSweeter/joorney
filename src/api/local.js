import { hasChanged } from '../migration/compare.js';
import { Console, StorageLocal } from '../utils/browser';
import { hasUnknownKey } from '../utils/util';

// Private
const LOCAL_DEFAULT = {
    journey_announces: {},
    offs: [], // Sites where Joorney is disabled: the key predates the wording, renaming it would need a migration
    ambient_dates: {},
    ambient_shows: {}, // Day of the last show of each festive ambient ('once a day' mode)
    ambient_stamps: [], // Odoo Experience on Tour: src/features/ambient/festive/stamps.js
    joorney_sunrise: 0,
    joorney_sunset: 23 * 60 + 59,
    joorney_date: '',
    joorney_latitude: null,
    joorney_longitude: null,
    joorney_timezone: '',
    joorneyLocalCacheCall: {},
    odooLanguages: {},
    unfocusAppNames: {},
    // Sync settings saved by the user, or before an automatic upgrade, an import or a restore, newest first
    settingsBackups: [],
    lastSettingsUpgrade: null, // { from, to, at, ok, error, backupId, dismissed } (src/migration/upgrade.js)
    // Not in sync storage: it would be part of the settings the backups hold and compare
    foldIdenticalBackups: false,
};

// Runbot builds each have their own origin: keep only the most recent ones
const MAX_ODOO_LANGUAGES = 50;
// Settings backups kept for each reason. Each one is a full copy of the sync settings (100 KB at most): a few fit
// easily in the local quota. Per reason, so a series of imports or restores never drops the backup made before an
// automatic upgrade
export const SETTINGS_BACKUP_LIMITS = { manual: 5, migration: 2, import: 2, restore: 2 };

async function setLocal(obj) {
    if (hasUnknownKey(obj, LOCAL_DEFAULT)) {
        Console.warn(`Unknown local key in: ${JSON.stringify(obj)}`);
    }
    await StorageLocal.set(obj);
}

// Developer
export async function getStorageUsage(...keysArg) {
    const keys = Array.from(keysArg);
    const usage = await StorageLocal.getBytesInUse(keys && keys.length > 0 ? keys : undefined);
    return usage;
}
export async function getLocal() {
    return await StorageLocal.get(LOCAL_DEFAULT);
}

// Announce
export async function getAnnounceCloseStatus(hash) {
    const { journey_announces } = await StorageLocal.get({ journey_announces: LOCAL_DEFAULT.journey_announces });
    return journey_announces[hash] ?? false;
}

export async function closeAnnounce(announce) {
    const { journey_announces } = await StorageLocal.get({ journey_announces: LOCAL_DEFAULT.journey_announces });
    journey_announces[announce.hash] = true;
    await StorageLocal.set({ journey_announces });
}

// Un-close: the hash is removed (not set to false), so the storage stays as if it was never closed
export async function reopenAnnounce(announce) {
    const { journey_announces } = await StorageLocal.get({ journey_announces: LOCAL_DEFAULT.journey_announces });
    delete journey_announces[announce.hash];
    await StorageLocal.set({ journey_announces });
}

// Sites where Joorney is disabled from the toolbar popup: no feature runs there (src/utils/authorize.js)
export async function getDisabledWebsites() {
    const { offs } = await StorageLocal.get({ offs: LOCAL_DEFAULT.offs });
    return new Set(offs);
}

export async function isWebsiteDisabled(origin) {
    return (await getDisabledWebsites()).has(origin);
}

export async function setWebsiteDisabled(origin, disabled) {
    const offs = await getDisabledWebsites();
    if (disabled) offs.add(origin);
    else offs.delete(origin);
    await StorageLocal.set({ offs: Array.from(offs) });
}

// Odoo user language, per origin (i18n 'odoo' mode outside Odoo pages)
export async function getOdooLanguage(origin) {
    const { odooLanguages } = await StorageLocal.get({ odooLanguages: LOCAL_DEFAULT.odooLanguages });
    return odooLanguages[origin];
}

export async function setOdooLanguage(origin, lang) {
    const { odooLanguages } = await StorageLocal.get({ odooLanguages: LOCAL_DEFAULT.odooLanguages });
    // Key order is the recency order: nothing to write only when the origin is already the last one
    if (odooLanguages[origin] === lang && Object.keys(odooLanguages).at(-1) === origin) return;
    delete odooLanguages[origin];
    odooLanguages[origin] = lang;
    const origins = Object.keys(odooLanguages);
    for (const old of origins.slice(0, Math.max(0, origins.length - MAX_ODOO_LANGUAGES))) delete odooLanguages[old];
    await setLocal({ odooLanguages });
}

// Unfocus App: app names seen on the Odoo home menus, by menu xmlid. The remembered apps (sync storage)
// only keep the xmlid; local, as the names only label the options page and would eat the sync quota
export async function getUnfocusAppNames() {
    const { unfocusAppNames } = await StorageLocal.get({ unfocusAppNames: LOCAL_DEFAULT.unfocusAppNames });
    return unfocusAppNames;
}

export async function addUnfocusAppNames(names) {
    const unfocusAppNames = await getUnfocusAppNames();
    const changed = Object.entries(names).filter(([xmlid, name]) => name && unfocusAppNames[xmlid] !== name);
    if (!changed.length) return;
    for (const [xmlid, name] of changed) unfocusAppNames[xmlid] = name;
    await setLocal({ unfocusAppNames });
}

// Cache
export async function getLocalCache() {
    const { joorneyLocalCacheCall } = await StorageLocal.get({
        joorneyLocalCacheCall: LOCAL_DEFAULT.joorneyLocalCacheCall,
    });
    return joorneyLocalCacheCall;
}
export async function setLocalCache(cacheData) {
    await setLocal({ joorneyLocalCacheCall: cacheData });
}

// Ambient
export async function getAmbientDates() {
    const { ambient_dates } = await StorageLocal.get({ ambient_dates: LOCAL_DEFAULT.ambient_dates });
    return ambient_dates;
}
export async function setAmbientDates(datesData) {
    await setLocal({ ambient_dates: datesData });
}
export async function getAmbientShowDay(id) {
    const { ambient_shows } = await StorageLocal.get({ ambient_shows: LOCAL_DEFAULT.ambient_shows });
    return ambient_shows[id];
}
export async function setAmbientShowDay(id, day) {
    const { ambient_shows } = await StorageLocal.get({ ambient_shows: LOCAL_DEFAULT.ambient_shows });
    if (ambient_shows[id] !== day) await setLocal({ ambient_shows: { ...ambient_shows, [id]: day } });
}
export async function getAmbientStamps() {
    const { ambient_stamps } = await StorageLocal.get({ ambient_stamps: LOCAL_DEFAULT.ambient_stamps });
    return ambient_stamps;
}
export async function setAmbientStamps(stamps) {
    await setLocal({ ambient_stamps: stamps });
}

// ThemeSwitch
export async function getSunSchedule() {
    const cached = await StorageLocal.get({
        joorney_sunrise: LOCAL_DEFAULT.joorney_sunrise,
        joorney_sunset: LOCAL_DEFAULT.joorney_sunset,
        joorney_date: LOCAL_DEFAULT.joorney_date,
        joorney_latitude: LOCAL_DEFAULT.joorney_latitude,
        joorney_longitude: LOCAL_DEFAULT.joorney_longitude,
        joorney_timezone: LOCAL_DEFAULT.joorney_timezone,
    });
    return cached;
}

export async function setSunSchedule(scheduleData) {
    await setLocal(scheduleData);
}

// Settings backups
export async function getSettingsBackups() {
    const { settingsBackups } = await StorageLocal.get({ settingsBackups: LOCAL_DEFAULT.settingsBackups });
    return settingsBackups;
}

/**
 * A backup identical to one of the same reason refreshes that one (date, first place) instead of adding a copy: the
 * copy would use one of the reason's slots, and push out an older backup that differs. Each reason keeps its own copy,
 * so deleting or trimming a backup of another reason never loses these settings.
 * @returns {Promise<{ id: string, refreshed: boolean }>} refreshed: an existing backup, its id kept
 */
export async function pushSettingsBackup(reason, settings, configurationVersion, note = '') {
    const stored = await getSettingsBackups();
    const same = stored.find(
        (b) =>
            b.reason === reason && b.configurationVersion === configurationVersion && !hasChanged(b.settings, settings)
    );
    if (same) {
        const refreshed = { ...same, at: Date.now() };
        await setLocal({ settingsBackups: [refreshed, ...stored.filter((b) => b !== same)] });
        return { id: same.id, refreshed: true };
    }
    const backup = {
        id: crypto.randomUUID(),
        reason, // A key of SETTINGS_BACKUP_LIMITS
        at: Date.now(),
        configurationVersion,
        settings,
    };
    if (note.trim()) backup.note = note.trim();
    // Newest first: a backup is dropped once its reason has as many newer ones as its limit
    const kept = {};
    const settingsBackups = [backup, ...stored].filter((b) => {
        // Unknown reason: the import limit, as the list shows it with the import label
        const limit = SETTINGS_BACKUP_LIMITS[b.reason] ?? SETTINGS_BACKUP_LIMITS.import;
        kept[b.reason] = (kept[b.reason] ?? 0) + 1;
        return kept[b.reason] <= limit;
    });
    await setLocal({ settingsBackups });
    return { id: backup.id, refreshed: false };
}

export async function removeSettingsBackup(id) {
    const settingsBackups = (await getSettingsBackups()).filter((backup) => backup.id !== id);
    await setLocal({ settingsBackups });
}

export async function getLastSettingsUpgrade() {
    const { lastSettingsUpgrade } = await StorageLocal.get({ lastSettingsUpgrade: LOCAL_DEFAULT.lastSettingsUpgrade });
    return lastSettingsUpgrade;
}

export async function setLastSettingsUpgrade(lastSettingsUpgrade) {
    await setLocal({ lastSettingsUpgrade });
}

export async function getFoldIdenticalBackups() {
    const { foldIdenticalBackups } = await StorageLocal.get({
        foldIdenticalBackups: LOCAL_DEFAULT.foldIdenticalBackups,
    });
    return foldIdenticalBackups;
}

export async function setFoldIdenticalBackups(foldIdenticalBackups) {
    await setLocal({ foldIdenticalBackups });
}

export async function dismissSettingsUpgrade() {
    const lastSettingsUpgrade = await getLastSettingsUpgrade();
    if (!lastSettingsUpgrade || lastSettingsUpgrade.dismissed) return;
    await setLocal({ lastSettingsUpgrade: { ...lastSettingsUpgrade, dismissed: true } });
}

import { baseSettings } from '../configuration.js';
import {
    getLastSettingsUpgrade,
    getSettingsBackups,
    pushSettingsBackup,
    removeSettingsBackup,
} from '../src/api/local.js';
import { escapeHTML } from '../src/html_generator.js';
import {
    CONFIGURATION_VERSION,
    detectVersion,
    hasChanged,
    migrateSettings,
    migrationSteps,
    SETTINGS_META_KEY,
} from '../src/migration/index.js';
import { withSettingsLock } from '../src/migration/upgrade.js';
import { Console, Runtime, StorageSync } from '../src/utils/browser.js';
import { t } from '../src/utils/i18n.js';
import { toOdooBackendDate } from '../src/utils/util.js';
import { setMenuBadge } from './src/layout.js';

/**
 * Settings file helpers (More > Import & export, options/pages/importexport and migration).
 */

// Ids here, not in the pages: they link to each other and a page module must not import another one
export const IMPORT_EXPORT_PAGE_ID = 'page-importexport';
export const MIGRATION_PAGE_ID = 'page-migration';

// Format of the exported file itself, not of the settings (configurationVersion)
const SETTINGS_FILE_FORMAT = 1;

// i18n keys of the errors (the *Key names let scripts/i18n_check.js see them)
const FILE_ERRORS = {
    readKey: 'optionsImportExport_error_read',
    jsonKey: 'optionsImportExport_error_json',
    notSettingsKey: 'optionsImportExport_error_notSettings',
    versionKey: 'optionsImportExport_error_version',
    shapeKey: 'optionsImportExport_error_shape',
    formatKey: 'optionsImportExport_error_format',
};

// Settings read as { key: { ... } } by the extension (src/utils/authorize.js, technical page): any other value
// there would throw on every Odoo page once imported
const NESTED_OBJECT_KEYS = ['originsFilterOrigins', 'windowActionFallbacks'];

const isPlainObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const isSettings = (object) => Object.keys(object).some((key) => key in baseSettings || key.endsWith('Enabled'));

export class SettingsFileError extends Error {
    constructor(messageKey, cause = undefined) {
        super(messageKey, { cause });
        this.name = 'SettingsFileError';
        this.messageKey = messageKey;
    }
}

//#region Export
// A YYYY-MM-DD local date: toLocaleDateString() gives slashes in some languages, not valid in a file name
export function getExportFileName(date = new Date(), suffix = '') {
    const version = Runtime.getManifest().version.replaceAll('.', '-');
    return `joorney_settings_${version}${suffix}_${toOdooBackendDate(date)}.json`;
}

// What is stored, without the defaults: keys of features missing from this build are kept, and a default
// changed in a later version still applies after an import
export async function getStoredSettings() {
    const settings = await StorageSync.get(null);
    delete settings[SETTINGS_META_KEY];
    return settings;
}

// Flat, the metadata under one key: an older Joorney imports this file as is (one unused key), it would write
// the two keys of a { meta, settings } wrapper instead of the settings
export function toSettingsFile(settings, date = new Date()) {
    const { [SETTINGS_META_KEY]: _meta, ...rest } = settings;
    return {
        [SETTINGS_META_KEY]: {
            format: SETTINGS_FILE_FORMAT,
            extensionVersion: Runtime.getManifest().version,
            exportedAt: date.toISOString(),
        },
        ...rest,
    };
}

export async function exportOptions() {
    downloadSettings(await getStoredSettings());
}

export function downloadSettings(settings, fileName = getExportFileName()) {
    const content = JSON.stringify(toSettingsFile(settings));
    const dataStr = `data:text/json;charset=utf-8,${encodeURIComponent(content)}`;
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute('href', dataStr);
    downloadAnchorNode.setAttribute('download', fileName);
    document.body.appendChild(downloadAnchorNode); // required for firefox
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
}
//#endregion

//#region Read
/**
 * @returns {Promise<{ settings: object, meta: object|undefined }>} settings without the file metadata
 */
export async function readSettingsFile(file) {
    let content;
    try {
        content = await file.text();
    } catch (ex) {
        throw new SettingsFileError(FILE_ERRORS.readKey, ex);
    }
    let parsed;
    try {
        parsed = JSON.parse(content);
    } catch (ex) {
        throw new SettingsFileError(FILE_ERRORS.jsonKey, ex);
    }
    if (!isPlainObject(parsed)) throw new SettingsFileError(FILE_ERRORS.notSettingsKey);
    const { [SETTINGS_META_KEY]: meta, ...settings } = parsed;
    // No metadata: exported before it existed
    if (meta !== undefined && !(isPlainObject(meta) && meta.format === SETTINGS_FILE_FORMAT))
        throw new SettingsFileError(FILE_ERRORS.formatKey);
    if (!isSettings(settings)) throw new SettingsFileError(FILE_ERRORS.notSettingsKey);
    // Missing means version 0, but anything else than a whole number would be read as up to date or newer
    const version = settings.configurationVersion;
    if (version !== undefined && !(Number.isInteger(version) && version >= 0))
        throw new SettingsFileError(FILE_ERRORS.versionKey);
    // Same shape in every configuration version (src/migration)
    for (const key of NESTED_OBJECT_KEYS) {
        const value = settings[key];
        if (value === undefined) continue;
        if (!isPlainObject(value) || !Object.values(value).every(isPlainObject))
            throw new SettingsFileError(FILE_ERRORS.shapeKey);
    }
    return { settings, meta };
}

export function summarizeSettings(settings) {
    const configurationVersion = detectVersion(settings) ?? CONFIGURATION_VERSION;
    return {
        configurationVersion,
        features: Object.keys(settings).filter((k) => k.endsWith('Enabled')).length,
        hosts: Object.keys(settings.originsFilterOrigins ?? {}).length,
        outdated: configurationVersion < CONFIGURATION_VERSION,
        newer: configurationVersion > CONFIGURATION_VERSION,
    };
}

export function getDefaultSettings(features) {
    return Object.assign({}, baseSettings, ...features.map((f) => f.defaultSettings));
}

const valueType = (value) => (Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value);

/**
 * Settings ready to be written: migrated to the current version, without the known keys whose value has not
 * the type of their default (they would break the page reading them). Unknown keys are kept: a feature
 * missing from this build, or removed since.
 * @returns {Promise<{ settings: object, from: number, steps: object[], droppedKeys: string[] }>}
 */
export async function prepareImport(settings, features) {
    const from = detectVersion(settings) ?? CONFIGURATION_VERSION;
    const migration = await migrateSettings(settings, from);
    const defaults = getDefaultSettings(features);
    const droppedKeys = [];
    for (const [key, value] of Object.entries(migration.settings)) {
        if (!(key in defaults) || defaults[key] === null || defaults[key] === undefined) continue;
        if (valueType(value) === valueType(defaults[key])) continue;
        droppedKeys.push(key);
        delete migration.settings[key];
    }
    return { settings: migration.settings, from, steps: migration.steps, droppedKeys };
}
//#endregion

//#region Handover
// A file migrated on the migration page, handed to Import once (in memory: a reload starts empty)
let pendingImportFile;

export function setPendingImportFile(file) {
    pendingImportFile = file;
}

export function takePendingImportFile() {
    const file = pendingImportFile;
    pendingImportFile = undefined;
    return file;
}
//#endregion

//#region Render helpers
export function summaryChipsHTML(summary, droppedKeys = []) {
    const chips = [
        t('optionsImportExport_summaryVersion', summary.configurationVersion),
        t('optionsImportExport_summaryFeatures', summary.features),
        t('optionsImportExport_summaryHosts', summary.hosts),
    ].map((text) => `<span class="joorney-chip">${escapeHTML(text)}</span>`);
    if (droppedKeys.length > 0) {
        chips.push(
            `<span class="joorney-chip is-warning" title="${escapeHTML(droppedKeys.join(', '))}">${escapeHTML(
                t('optionsImportExport_summaryDropped', droppedKeys.length)
            )}</span>`
        );
    }
    return chips.join('');
}

export function renderMigrationSteps(chain, list, from, to = CONFIGURATION_VERSION) {
    // An attribute set through the DOM, not markup: no escaping needed
    chain.setAttribute('aria-label', t('migration_chainLabel', from, to));
    const nodes = [];
    for (let v = from; v <= to; v++) {
        const className = v === to ? ' is-target' : v === from ? ' is-from' : '';
        nodes.push(
            `<span class="joorney-migration-version${className}">${escapeHTML(t('migration_version', v))}</span>`
        );
        if (v < to) nodes.push('<i class="joorney-icon" data-icon="arrow_right_alt" aria-hidden="true"></i>');
    }
    chain.innerHTML = nodes.join('');

    list.innerHTML = migrationSteps(from, to)
        .map(
            (step) => `<li><span class="joorney-chip is-version">${escapeHTML(
                t('migration_stepLabel', step.from, step.to)
            )}</span>
            <span>${step.descriptionKey ? escapeHTML(t(step.descriptionKey)) : ''}</span></li>`
        )
        .join('');
}
//#endregion

//#region Write
/**
 * Replaces the sync settings (a restore, not a merge): keys missing from 'settings' are removed. The current
 * settings are backed up in local storage first. Nothing is written nor backed up when they already match.
 * @param {object} settings from prepareImport
 * @param {'import'|'restore'} reason
 * @returns {Promise<{ unchanged: boolean }>}
 */
export async function importOptions(settings, reason = 'import') {
    return withSettingsLock(async () => {
        const current = await StorageSync.get(null);
        // Checked again under the lock: another page may have changed them since matchesStoredSettings
        if (isSameSettings(current, settings)) return { unchanged: true };
        const currentVersion = detectVersion(current);
        const backup = currentVersion === null ? undefined : await pushSettingsBackup(reason, current, currentVersion);
        try {
            await StorageSync.set(settings);
        } catch (ex) {
            // e.g. sync quota: nothing was written, a new backup is only a copy of the settings still in place. A
            // refreshed one existed before: kept, only its date moved
            if (backup && !backup.refreshed) await removeSettingsBackup(backup.id);
            throw ex;
        }
        // After 'set', not 'clear' first: an interruption leaves extra keys, never empty settings
        const obsoleteKeys = Object.keys(current).filter((key) => !(key in settings));
        // The file is written: keys left over are unused, not worth failing the import for
        if (obsoleteKeys.length > 0) await StorageSync.remove(obsoleteKeys).catch((e) => Console.warn(e));
        return { unchanged: false };
    });
}

// Writing 'settings' over 'current' would change nothing: importOptions also removes the keys 'settings' lacks,
// so every key of both is compared
function isSameSettings(current, settings) {
    return detectVersion(current) === detectVersion(settings) && !hasChanged(current, settings);
}

/**
 * Tells before asking for a confirmation that an import or a restore would change nothing.
 * @param {object} settings from prepareImport
 */
export async function matchesStoredSettings(settings) {
    return isSameSettings(await StorageSync.get(null), settings);
}

/**
 * The backups identical to the stored settings, compared as saved: no migration, so a backup of an older
 * configuration version never matches.
 * @returns {Promise<Set<string>>} their ids
 */
export async function backupsMatchingStored(backups) {
    const current = await StorageSync.get(null);
    return new Set(backups.filter((backup) => isSameSettings(current, backup.settings)).map((backup) => backup.id));
}

/**
 * The backups identical to each other in one group. The head names the group: the user's own backup when there is
 * one, else the newest. Groups are ordered by their head's date, the one the row shows: a newer identical backup (e.g.
 * made before a restore) joins the group without moving it above backups shown with a later date.
 * @returns {{ head: object, others: object[] }[]} newest head first, others: newest first
 */
export function groupIdenticalBackups(backups) {
    const groups = [];
    for (const backup of backups) {
        const group = groups.find((members) => isSameSettings(members[0].settings, backup.settings));
        if (group) group.push(backup);
        else groups.push([backup]);
    }
    return groups
        .map((members) => {
            const head = members.find((backup) => backup.reason === 'manual') ?? members[0];
            return { head, others: members.filter((backup) => backup !== head) };
        })
        .sort((a, b) => b.head.at - a.head.at);
}

/**
 * Manual backup of the sync settings in local storage, under the lock: an upgrade or an import does not change
 * them halfway. Not made when one of the user's backups already holds these settings.
 * @param {string} note shown in the list, optional
 * @returns {Promise<{ backupId?: string, duplicateOf?: object }>}
 */
export async function backupSettingsNow(note = '') {
    return withSettingsLock(async () => {
        const current = await StorageSync.get(null);
        const version = detectVersion(current);
        if (version === null) throw new Error('No configuration version: nothing to back up');
        // Any of the user's backups, not only the last one: refused rather than refreshed, its note and date are theirs
        const saved = (await getSettingsBackups()).find(
            (backup) => backup.reason === 'manual' && isSameSettings(backup.settings, current)
        );
        if (saved) return { duplicateOf: saved };
        return { backupId: (await pushSettingsBackup('manual', current, version, note)).id };
    });
}

/**
 * @returns {Promise<{ stored: number, expected: number, outdated: boolean, newer: boolean }>}
 */
export async function checkConfigurationVersion() {
    const expected = CONFIGURATION_VERSION;
    // Nothing stored yet reads as current: the background stamps it on its next start
    const stored = detectVersion(await StorageSync.get(null)) ?? expected;
    return { stored, expected, outdated: stored < expected, newer: stored > expected };
}
//#endregion

export async function refreshMigrationBadge() {
    const [{ outdated }, upgrade] = await Promise.all([checkConfigurationVersion(), getLastSettingsUpgrade()]);
    const upgradeUnseen = Boolean(upgrade?.ok && !upgrade.dismissed);
    const label = outdated ? t('options_migrateNeeded') : t('options_settingsUpgraded');
    setMenuBadge(IMPORT_EXPORT_PAGE_ID, outdated || upgradeUnseen, label);
}

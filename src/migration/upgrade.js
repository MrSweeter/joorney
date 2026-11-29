import { pushSettingsBackup, setLastSettingsUpgrade } from '../api/local.js';
import { Console, StorageSync } from '../utils/browser.js';
import { CONFIGURATION_VERSION, detectVersion, migrateSettings, missingMigrations } from './index.js';

/**
 * Brings the sync settings up to CONFIGURATION_VERSION, without the user: run by the background on install, update
 * and every start (settings synced from a device on an older build), and by the options page (retry).
 * Known limitation, accepted: on a new device, Chrome sync can deliver older settings after the install already
 * wrote the current version and the defaults. They then read as current and are not migrated.
 */

const SETTINGS_LOCK = 'joorney-settings';

// One writer of the whole sync settings at a time, across the service worker and the options pages: the
// onInstalled and startup upgrades, a retry, an import
export function withSettingsLock(callback) {
    if (!navigator.locks) {
        Console.warn('Web Locks API unavailable: settings written without a lock');
        return callback();
    }
    return navigator.locks.request(SETTINGS_LOCK, callback);
}

/**
 * @returns {Promise<{ upgraded: boolean, from?: number|null, to?: number, newer?: boolean, failed?: boolean }>}
 */
export async function upgradeStoredSettings() {
    // Fast path, run on every service worker start: one key read, no lock
    const { configurationVersion } = await StorageSync.get('configurationVersion');
    if (configurationVersion === CONFIGURATION_VERSION) return { upgraded: false };

    return withSettingsLock(async () => {
        const raw = await StorageSync.get(null);
        const from = detectVersion(raw);
        const to = CONFIGURATION_VERSION;
        if (from === null) {
            await StorageSync.set({ configurationVersion: to });
            return { upgraded: false, from, to };
        }
        if (from === to) return { upgraded: false, from, to };
        if (from > to) {
            // A device on a newer build, or a downgraded unpacked build: these settings are not ours to rewrite
            Console.warn(`Stored configuration version ${from} is newer than ${to}: settings left untouched`);
            return { upgraded: false, from, to, newer: true };
        }

        const at = Date.now();
        let backupId;
        let removedKeys;
        try {
            const missing = missingMigrations();
            if (missing.length > 0) throw new Error(`No migration from configuration version ${missing.join(', ')}`);
            const migration = await migrateSettings(raw, from);
            // Only the version moves (e.g. a cleanup step with nothing to clean): no backup, nothing to tell
            if (!migration.changed) {
                await StorageSync.set({ configurationVersion: to });
                Console.info(`Configuration version ${from} -> ${to}: nothing to migrate`);
                return { upgraded: false, from, to };
            }
            // No backup, no upgrade: the old keys removed below would be lost for good
            ({ id: backupId } = await pushSettingsBackup('migration', raw, from));
            removedKeys = migration.removedKeys;
            await StorageSync.set(migration.settings);
        } catch (error) {
            // Sync storage is untouched: 'set' is all or nothing, and nothing is written before it
            Console.error(error);
            await recordUpgrade({ from, to, at, ok: false, error: String(error?.message ?? error) });
            return { upgraded: false, from, to, failed: true };
        }
        // Set before remove: if the worker stops in between, the stale keys left are harmless, the reverse would
        // lose them before their new key is written
        if (removedKeys.length > 0) await StorageSync.remove(removedKeys).catch((e) => Console.warn(e));
        await recordUpgrade({ from, to, at, ok: true, backupId, dismissed: false });
        Console.info(`Settings upgraded from configuration version ${from} to ${to}`);
        return { upgraded: true, from, to };
    });
}

// Only what the options page shows: never fails the upgrade
async function recordUpgrade(lastSettingsUpgrade) {
    try {
        await setLastSettingsUpgrade(lastSettingsUpgrade);
    } catch (e) {
        Console.error(e);
    }
}

/**
 * Settings migrations: pure functions over a settings object (sync storage or a file), used by the background
 * (automatic upgrade, src/migration/upgrade.js) and the options pages (import, file migration).
 * No browser API here, so the migrators can also be checked with plain node.
 */

import { hasChanged } from './compare.js';

// Bumping it requires a migrate_<previous>.js registered in MIGRATIONS below, and an example of the new version in
// assets/examples (npm run examples-check)
export const CONFIGURATION_VERSION = 3;

// Pure comparison, in its own module for src/api/local.js (bundled in the content scripts, without the migrators)
export { hasChanged } from './compare.js';

// Metadata of an exported file (options/import_export.js), never written to sync storage
export const SETTINGS_META_KEY = '__joorney';

// Keyed by the version migrated from. Static imports, no template-literal import() in the build
// (see scripts/rollup/feature_registry.js).
const MIGRATIONS = {
    0: { load: () => import('./migrate_0.js'), descriptionKey: 'migration_step_0' },
    1: { load: () => import('./migrate_1.js'), descriptionKey: 'migration_step_1' },
    2: { load: () => import('./migrate_2.js'), descriptionKey: 'migration_step_2' },
};

export function missingMigrations() {
    const missing = [];
    for (let version = 0; version < CONFIGURATION_VERSION; version++) if (!MIGRATIONS[version]) missing.push(version);
    return missing;
}

// null: nothing stored yet. Settings saved before configurationVersion existed have none: version 0.
export function detectVersion(settings) {
    const keys = Object.keys(settings ?? {}).filter((k) => k !== SETTINGS_META_KEY);
    if (keys.length === 0) return null;
    return settings.configurationVersion ?? 0;
}

export function migrationSteps(from, to = CONFIGURATION_VERSION) {
    const steps = [];
    for (let version = from; version < to; version++) {
        steps.push({ from: version, to: version + 1, descriptionKey: MIGRATIONS[version]?.descriptionKey });
    }
    return steps;
}

/**
 * @returns {{ settings: object, removedKeys: string[], steps: object[], changed: boolean }} removedKeys: top-level
 * keys of the input the migrators deleted, to remove from the storage ('set' only adds and replaces). changed:
 * anything else than the version differs.
 */
export async function migrateSettings(source, from) {
    if (from > CONFIGURATION_VERSION) {
        throw new Error(`Configuration version ${from} is newer than ${CONFIGURATION_VERSION}`);
    }
    // A copy: a failed run must not leave a half-migrated object behind
    let settings = structuredClone(source);
    for (let version = from; version < CONFIGURATION_VERSION; version++) {
        const migration = MIGRATIONS[version];
        if (!migration) throw new Error(`No migration from configuration version ${version}`);
        settings = (await migration.load()).default(settings);
        settings.configurationVersion = version + 1;
    }
    // e.g. a renamed key whose old one was never set: storage drops undefined values anyway
    for (const [key, value] of Object.entries(settings)) if (value === undefined) delete settings[key];
    const removedKeys = Object.keys(source).filter((key) => !(key in settings));
    return { settings, removedKeys, steps: migrationSteps(from), changed: hasChanged(source, settings) };
}

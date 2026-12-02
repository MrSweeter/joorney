// Check assets/examples/joorney_settings_v<N>.json, one per configuration version, against the migrations:
// - migrating version N with its migrator only (src/migration/migrate_<N>.js) gives exactly the N+1 file
// - migrating any version to the current one (migrateSettings) gives exactly the current file
// - each file is readable by Import (options/import_export.js readSettingsFile rules), fits the sync storage
//   quotas, and the current one sets every default key with the type of its default (the prepareImport rule)
// The '__joorney' file metadata is left out of the comparisons. Exit code 1 on error.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIGURATION_VERSION, detectVersion, migrateSettings, SETTINGS_META_KEY } from '../src/migration/index.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXAMPLES = path.join(root, 'assets', 'examples');
// chrome.storage.sync QUOTA_BYTES_PER_ITEM and QUOTA_BYTES
const SYNC_ITEM_BYTES = 8192;
const SYNC_BYTES = 102400;
const NESTED_OBJECT_KEYS = ['originsFilterOrigins', 'windowActionFallbacks'];

const isPlainObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
// Same rule as prepareImport (options/import_export.js): a key of another type is left out on import
const valueType = (value) => (Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value);
const withoutMeta = ({ [SETTINGS_META_KEY]: _meta, ...settings }) => settings;

function readExample(version) {
    const file = path.join(EXAMPLES, `joorney_settings_v${version}.json`);
    return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// configuration.js imports the build's virtual modules: read the baseSettings object literal instead
function readBaseSettings() {
    const source = fs.readFileSync(path.join(root, 'configuration.js'), 'utf8');
    const start = source.indexOf('export const baseSettings = {');
    assert.ok(start >= 0, 'baseSettings not found in configuration.js');
    const literal = source.slice(source.indexOf('{', start));
    const body = literal.slice(0, literal.indexOf('\n};') + 2).replace('CONFIGURATION_VERSION', CONFIGURATION_VERSION);
    return Function(`return (${body});`)();
}

async function readDefaultSettings() {
    const defaults = readBaseSettings();
    for (const featureID of fs.readdirSync(path.join(root, 'src', 'features'))) {
        const file = path.join(root, 'src', 'features', featureID, 'configuration.js');
        Object.assign(defaults, (await import(file)).default.defaultSettings);
    }
    return defaults;
}

function checkFile(version, file) {
    const meta = file[SETTINGS_META_KEY];
    if (version === CONFIGURATION_VERSION) assert.equal(meta?.format, 1, `v${version}: '${SETTINGS_META_KEY}' format`);
    const settings = withoutMeta(file);
    assert.equal(detectVersion(settings), version, `v${version}: detected version`);
    for (const key of NESTED_OBJECT_KEYS) {
        const value = settings[key];
        assert.ok(isPlainObject(value) && Object.values(value).every(isPlainObject), `v${version}: ${key} shape`);
    }
    let total = 0;
    for (const [key, value] of Object.entries(settings)) {
        const bytes = new TextEncoder().encode(key + JSON.stringify(value)).length;
        assert.ok(bytes <= SYNC_ITEM_BYTES, `v${version}: '${key}' takes ${bytes} bytes of sync storage`);
        total += bytes;
    }
    assert.ok(total <= SYNC_BYTES, `v${version}: ${total} bytes of sync storage`);
}

async function main() {
    const versions = Array.from({ length: CONFIGURATION_VERSION + 1 }, (_, version) => version);
    const files = versions.map(readExample);
    for (const version of versions) checkFile(version, files[version]);

    const current = withoutMeta(files[CONFIGURATION_VERSION]);
    for (const version of versions.slice(0, -1)) {
        const migrate = (await import(`../src/migration/migrate_${version}.js`)).default;
        const next = migrate(structuredClone(withoutMeta(files[version])));
        next.configurationVersion = version + 1;
        assert.deepStrictEqual(
            next,
            withoutMeta(files[version + 1]),
            `migrate_${version}(v${version}) is not v${version + 1}`
        );

        const { settings } = await migrateSettings(withoutMeta(files[version]), version);
        assert.deepStrictEqual(settings, current, `v${version} migrated is not v${CONFIGURATION_VERSION}`);
    }

    const defaults = await readDefaultSettings();
    for (const [key, value] of Object.entries(defaults)) {
        assert.ok(key in current, `v${CONFIGURATION_VERSION}: default key '${key}' is missing`);
        if (value === null || value === undefined) continue;
        assert.equal(valueType(current[key]), valueType(value), `v${CONFIGURATION_VERSION}: '${key}' type`);
    }

    console.log(`${versions.length} examples (v0 to v${CONFIGURATION_VERSION}): migrations and files OK`);
}

main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
});

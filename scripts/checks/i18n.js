// Check _locales/<lang>/messages.json against the code of the extension, and gh-page/locales/<lang>.json against the
// website, which reads both catalogs (gh-page/src/i18n.js):
// - every key used (t(), translate(), data-i18n*, __MSG_*__, *Key: '...', feature names) exists in every language
// - every language defines the same keys
// - every $name$ in a message has its placeholder
// - the website's own keys start with 'site_', the extension defines and uses none of them
// - store/announce.json: a translated announcement is translated in every language, with the same items
// - Chrome message format: names [A-Za-z0-9_@], not starting with '@@', case-insensitive (no duplicates),
//   manifest name <= 75 and description <= 132 characters
// Warnings only: unused keys, default locale messages without description, placeholders without example,
//   French plain space around ! ? : ; « » (French typography uses a narrow no-break space, U+202F).
// https://developer.chrome.com/docs/extensions/mv3/i18n-messages
// Exit code 1 on error.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SKIP_FOLDERS = ['node_modules', 'bundle', 'docs', 'lib', '_locales', 'locales'];
const SITE_FOLDER = 'gh-page';
const SITE_PREFIX = 'site_';
const MANIFEST_LIMITS = { ext_name: 75, ext_description: 132 };
// Plain space before ! ? : ; » (group 1) or after « (group 2)
const FRENCH_PLAIN_SPACE = / ([!?:;»])|(«) /g;
const KEY_PATTERNS = [
    /\bt\(\s*'([\w@]+)'/g,
    /translate\([^',]+,\s*'([\w@]+)'/g,
    /data-i18n(?:-[\w-]+)?="([\w@]+)"/g,
    /__MSG_([\w@]+)__/g,
    // Keys stored in objects and translated later (labelKey, errorKey, descriptionKey...)
    /\w+Key:\s*'([\w@]+)'/g,
];

function read(file) {
    return fs.readFileSync(path.join(root, file), 'utf8');
}

function walk(folder) {
    return fs.readdirSync(path.join(root, folder), { withFileTypes: true }).flatMap((entry) => {
        const file = path.join(folder, entry.name);
        if (entry.isDirectory())
            return entry.name.startsWith('.') || SKIP_FOLDERS.includes(entry.name) ? [] : walk(file);
        return /\.(js|html|json)$/.test(entry.name) ? [file] : [];
    });
}

function readCatalogs(languages, getFile) {
    return Object.fromEntries(languages.map((lang) => [lang, JSON.parse(read(getFile(lang)))]));
}

// Keys written in the code, with the file using them
function findUsedKeys(files) {
    const used = new Map();
    for (const file of files) {
        const content = read(file);
        for (const pattern of KEY_PATTERNS) {
            for (const match of content.matchAll(pattern)) used.set(match[1], file);
        }
    }
    return used;
}

// Keys built from the ids of the features, their categories and their tags (src/utils/i18n.js)
function findFeatureKeys() {
    const used = new Map();
    for (const featureID of fs.readdirSync(path.join(root, 'src', 'features'))) {
        const folder = `src/features/${featureID}`;
        used.set(`feature_${featureID}_name`, folder);
        used.set(`feature_${featureID}_description`, folder);
        used.set(`feature_${featureID}_details`, folder);
        const configuration = read(`${folder}/configuration.js`);
        const category = configuration.match(/^\s*category:\s*'(\w+)'/m)?.[1];
        if (category) used.set(`category_${category}`, folder);
        const tags = configuration.match(/^\s*tags:\s*\[([^\]]*)\]/m)?.[1] ?? '';
        for (const tag of tags.matchAll(/'(\w+)'/g)) used.set(`tag_${tag[1]}`, folder);
    }
    return used;
}

function checkFrenchSpaces(lang, key, message, warnings) {
    if (!lang.toLowerCase().startsWith('fr')) return;
    for (const match of message.matchAll(FRENCH_PLAIN_SPACE)) {
        const sign = match[1] ?? match[2];
        warnings.push(`Plain space ${match[1] ? 'before' : 'after'} '${sign}' in ${lang}: ${key} (use U+202F)`);
    }
}

function checkMessages(catalogs, { errors, warnings }) {
    const defaultLanguage = JSON.parse(read('manifest.json')).default_locale;
    for (const [lang, catalog] of Object.entries(catalogs)) {
        const names = new Map();
        for (const [key, entry] of Object.entries(catalog)) {
            if (!/^[A-Za-z0-9_@]+$/.test(key) || key.startsWith('@@')) errors.push(`Invalid name '${key}' in ${lang}`);
            const lower = key.toLowerCase();
            if (names.has(lower))
                errors.push(`Duplicate name '${key}' / '${names.get(lower)}' in ${lang} (case-insensitive)`);
            names.set(lower, key);
            if (key in MANIFEST_LIMITS && entry.message.length > MANIFEST_LIMITS[key]) {
                errors.push(`'${key}' in ${lang} is longer than ${MANIFEST_LIMITS[key]} characters`);
            }
            if (lang === defaultLanguage && !entry.description) warnings.push(`No description for '${key}' (${lang})`);
            for (const [name, placeholder] of Object.entries(entry.placeholders ?? {})) {
                if (!placeholder.example) warnings.push(`No example for placeholder '${name}' of '${key}' (${lang})`);
            }
            checkFrenchSpaces(lang, key, entry.message, warnings);
            const placeholders = Object.keys(entry.placeholders ?? {}).map((name) => name.toLowerCase());
            for (const match of entry.message.matchAll(/\$(\w+)\$/g)) {
                if (!placeholders.includes(match[1].toLowerCase())) {
                    errors.push(`Undefined placeholder '$${match[1]}$' in ${lang}: ${key}`);
                }
            }
        }
    }
}

function checkUsedKeys(catalogs, used, { errors }) {
    for (const [key, file] of used) {
        for (const [lang, catalog] of Object.entries(catalogs)) {
            if (!catalog[key]) errors.push(`Missing '${key}' in ${lang} (used in ${file})`);
        }
    }
}

function checkDefinedKeys(catalogs, used, { errors, warnings }) {
    const defined = new Set(Object.values(catalogs).flatMap((catalog) => Object.keys(catalog)));
    for (const key of defined) {
        for (const [lang, catalog] of Object.entries(catalogs)) {
            if (!catalog[key]) errors.push(`Missing '${key}' in ${lang} (defined in another language)`);
        }
        if (!used.has(key)) warnings.push(`Unused key: ${key}`);
    }
    return defined;
}

// The entry itself is in the default language. Announcements older than the translations have none
function checkAnnounces(languages, { errors, warnings }) {
    const defaultLanguage = JSON.parse(read('manifest.json')).default_locale;
    const expected = languages.filter((lang) => lang !== defaultLanguage);
    for (const [version, { items = [], translations }] of Object.entries(JSON.parse(read('store/announce.json')))) {
        if (!translations) continue;
        const name = `announcement ${version}`;
        for (const lang of expected) {
            if (!translations[lang]) errors.push(`Missing ${lang} translation of ${name}`);
        }
        for (const [lang, translation] of Object.entries(translations)) {
            if (!expected.includes(lang)) errors.push(`Unexpected language '${lang}' in ${name}`);
            const translatedItems = translation.items ?? [];
            if (translatedItems.length !== items.length) {
                errors.push(`${translatedItems.length} item(s) in ${lang} for ${items.length} in ${name}`);
            }
            for (const [index, text] of [translation, ...translatedItems].entries()) {
                const place = index ? `${name}, item ${index}` : name;
                if (!text.title) errors.push(`Missing title in ${lang}: ${place}`);
                checkFrenchSpaces(lang, place, `${text.title ?? ''}\n${text.description ?? ''}`, warnings);
            }
        }
    }
}

function main() {
    const report = { errors: [], warnings: [] };
    const files = walk('.');
    const isSiteFile = (file) => file.startsWith(`${SITE_FOLDER}${path.sep}`);
    const isSiteKey = (key) => key.startsWith(SITE_PREFIX);

    const languages = fs.readdirSync(path.join(root, '_locales'));
    const catalogs = readCatalogs(languages, (lang) => path.join('_locales', lang, 'messages.json'));
    const used = new Map([...findUsedKeys(files.filter((file) => !isSiteFile(file))), ...findFeatureKeys()]);
    checkMessages(catalogs, report);
    checkUsedKeys(catalogs, used, report);
    const defined = checkDefinedKeys(catalogs, used, report);

    // Same languages as the extension: the website plays its popup
    const siteCatalogs = readCatalogs(languages, (lang) => path.join(SITE_FOLDER, 'locales', `${lang}.json`));
    const usedBySite = [...findUsedKeys(files.filter(isSiteFile))];
    const ownKeys = new Map(usedBySite.filter(([key]) => isSiteKey(key)));
    checkMessages(siteCatalogs, report);
    checkUsedKeys(siteCatalogs, ownKeys, report);
    checkUsedKeys(catalogs, new Map(usedBySite.filter(([key]) => !isSiteKey(key))), report);
    const siteDefined = checkDefinedKeys(siteCatalogs, ownKeys, report);
    for (const key of defined) {
        if (isSiteKey(key)) report.errors.push(`'${key}' belongs in ${SITE_FOLDER}/locales`);
    }
    for (const key of siteDefined) {
        if (!isSiteKey(key)) report.errors.push(`'${key}' in ${SITE_FOLDER}/locales must start with '${SITE_PREFIX}'`);
    }

    checkAnnounces(languages, report);

    for (const warning of report.warnings) console.warn(warning);
    for (const error of report.errors) console.error(error);
    console.info(
        `${languages.length} languages, ${defined.size} keys defined, ${used.size} used, ${siteDefined.size} website keys, ${report.errors.length} error(s), ${report.warnings.length} warning(s)`
    );
    process.exit(report.errors.length ? 1 : 0);
}

main();

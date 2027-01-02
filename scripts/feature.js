const doc = `
Usage:
	feature.js create <name> [<supported-version>... -b -l -n -c -d -r <pattern>... -o -p --category <id> --tag <id>... --icon <name> --overwrite]
	feature.js update <name> [-b -l -n -c -d -r <pattern>... -o -p]
	feature.js delete <name>

Options:
    name                                Feature name ([a-zA-Z_\\s]+)
    supported-version                   Supported versions for this feature: 17, 17+, 18- (before 18) or 16:19, all by default
    -b --with-trigger-background        Create background file to run the feature as a background script
    -l --with-trigger-load              Create content file to run the feature on page load
    -n --with-trigger-navigate          Create content file to run the feature on page navigation
    -c --with-trigger-context           Setup context menu values
    -d --with-trigger-dom               Call the content file on each change of the page, needs -l or -n
    -r --with-trigger-request <pattern> Call the content file after the requests to these URLs, needs -l or -n (repeatable)
                                        'https://*/mail/thread/messages', quoted: the shell would expand the *
    -o --with-customization-option      Create custom option file to allow customizable option in options page
    -p --with-customization-popup       Create custom popup file to allow customizable option in popup extension
    --category <id>                     Category of the feature, a category_<id> of _locales [default: productivity]
    --tag <id>                          Tag of the feature, a tag_<id> of _locales (repeatable)
    --icon <name>                       Material Symbols name [default: help]
    --overwrite                         Delete feature if already exist
    -h --help                           Show this help
`;

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { editConfiguration, formatJSON, formatList, quote } from './feature_edit.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const STATE_FILE = 'features_state.json';
const ICONS_FILE = 'scripts/icons.json';

const OPTIONS = {
    'with-trigger-background': { type: 'boolean', short: 'b' },
    'with-trigger-load': { type: 'boolean', short: 'l' },
    'with-trigger-navigate': { type: 'boolean', short: 'n' },
    'with-trigger-context': { type: 'boolean', short: 'c' },
    'with-trigger-dom': { type: 'boolean', short: 'd' },
    'with-trigger-request': { type: 'string', short: 'r', multiple: true },
    'with-customization-option': { type: 'boolean', short: 'o' },
    'with-customization-popup': { type: 'boolean', short: 'p' },
    category: { type: 'string' },
    tag: { type: 'string', multiple: true },
    icon: { type: 'string' },
    overwrite: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
};
const TRIGGERS = {
    background: 'with-trigger-background',
    load: 'with-trigger-load',
    navigate: 'with-trigger-navigate',
    context: 'with-trigger-context',
    ondom: 'with-trigger-dom',
};
const CUSTOMIZATIONS = { option: 'with-customization-option', popup: 'with-customization-popup' };

// Arguments accepted by each command, see the usage in 'doc'
const CREATE_ONLY = ['category', 'tag', 'icon', 'overwrite'];
const COMMANDS = {
    create: { run: createFeature, versions: true, options: Object.keys(OPTIONS) },
    update: {
        run: updateFeature,
        versions: false,
        options: Object.keys(OPTIONS).filter((o) => !CREATE_ONLY.includes(o)),
    },
    delete: { run: deleteFeature, versions: false, options: ['help'] },
};

// Methods of ContentFeature (src/generic/content.js) a trigger or a customization relies on, each between '//#if <name>'
// and '//#endif' in scripts/file_template/content.js
const CONTENT_HOOKS = {
    onDocumentDOMChange: ({ trigger }) => trigger.ondom,
    onRequestCompleted: ({ trigger }) => trigger.onrequest?.length > 0,
    onPopupMessage: ({ customization }) => customization.popup,
};

const hasContent = (trigger) => Boolean(trigger.load || trigger.navigate);

//#region Files, all written at the end: an error leaves the repository untouched
const pendingFiles = new Map();
let pendingRemoval;

const exists = (file) => fs.existsSync(path.join(root, file));
const read = (file) => pendingFiles.get(file) ?? fs.readFileSync(path.join(root, file), 'utf8');
const write = (file, content) => pendingFiles.set(file, content);
const readJSON = (file) => JSON.parse(read(file));
const writeJSON = (file, value) => write(file, formatJSON(value));

function writePendingFiles() {
    if (pendingRemoval) fs.rmSync(path.join(root, pendingRemoval), { recursive: true });
    for (const [file, content] of pendingFiles) {
        fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
        fs.writeFileSync(path.join(root, file), content, 'utf8');
    }
}
//#endregion

//#region Arguments
function parseOptions(args) {
    let parsed;
    try {
        parsed = parseArgs({ args: args, options: OPTIONS, allowPositionals: true, strict: true });
    } catch (e) {
        throw new Error(`${e.message}\n${doc}`);
    }
    const { values, positionals } = parsed;
    if (values.help) return { help: true };

    const [name, featureName, ...versions] = positionals;
    const command = Object.hasOwn(COMMANDS, name ?? '') ? COMMANDS[name] : undefined;
    if (!command) throw new Error(`Unknown command '${name ?? ''}'\n${doc}`);
    if (!featureName) throw new Error(`Missing feature name\n${doc}`);
    if (versions.length > 0 && !command.versions)
        throw new Error(`Unexpected arguments: ${versions.join(' ')}\n${doc}`);
    const refused = Object.keys(values).filter((o) => !command.options.includes(o));
    if (refused.length > 0) throw new Error(`Option not supported by '${name}': --${refused.join(', --')}\n${doc}`);

    checkValues(versions, values);
    return { command, feature: sanitizeName(featureName), versions, values };
}

function checkValues(versions, { category, tag = [], icon, 'with-trigger-request': requests = [] }) {
    checkVersions(versions);
    checkRequests(requests);
    if (category) checkTranslated('category', [category]);
    checkTranslated('tag', tag);
    if (icon && !/^\w+$/.test(icon)) throw new Error(`Invalid icon '${icon}', expected [a-z0-9_]+`);
}

// Syntax of includeVersion (src/utils/authorize.js)
function checkVersions(versions) {
    for (const version of versions) {
        const [, operator] = version.match(/^(?:saas[-~])?\d+(?:\.\d+)?([+-]|:\d+(?:\.\d+)?)?$/) ?? [null, null];
        if (operator === null) throw new Error(`Invalid version '${version}', expected 17, 17+, 18- or 16:19`);
        if (['+', '-'].includes(operator) && versions.length > 1)
            throw new Error(`Version '${version}' cannot be used with other versions, use a range (16:19)`);
    }
}

// https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Match_patterns
function checkRequests(patterns) {
    for (const pattern of patterns) {
        if (!/^(\*|https?):\/\/(\*|(\*\.)?[^/*\s'"\\[\]]+)\/[^\s'"\\[\]]*$/.test(pattern))
            throw new Error(`Invalid request pattern '${pattern}', expected <scheme>://<host>/<path>`);
    }
}

// On the whole configuration: 'update' can rely on a trigger the feature already has
function checkTriggers({ trigger }) {
    if ((trigger.ondom || trigger.onrequest?.length > 0) && !hasContent(trigger))
        throw new Error('The DOM and request triggers need a content file: add -l or -n');
}

// Ids of the category_<id> and tag_<id> keys
function checkTranslated(prefix, ids) {
    const messages = readJSON('_locales/en/messages.json');
    const known = Object.keys(messages)
        .filter((key) => key.startsWith(`${prefix}_`))
        .map((key) => key.slice(prefix.length + 1));
    for (const id of ids) {
        if (!known.includes(id))
            throw new Error(`Unknown ${prefix} '${id}', add '${prefix}_${id}' to _locales or use: ${known.join(', ')}`);
    }
}

function sanitizeName(name) {
    const regexName = /^[a-zA-Z_\s]+$/;
    if (!regexName.test(name)) throw new Error('Invalid name format, need to respect [a-zA-Z_\\s]+');

    const nameUnder = name
        .replaceAll(/([A-Z])/g, '_$1')
        .replaceAll('_', ' ')
        .replaceAll(/\s+/g, ' ');
    const namePart = nameUnder.toLowerCase().trim().split(/\s/);

    const nameDisplay = namePart.map(capitalize).join(' ');
    const namePascal = nameDisplay.replaceAll(/\s/g, '');

    return { display: nameDisplay, id: `${namePascal.charAt(0).toLowerCase()}${namePascal.slice(1)}` };
}

function capitalize(text) {
    return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}
//#endregion

//#region Commands
async function createFeature({ feature, versions, values }) {
    const flags = (names) => Object.fromEntries(Object.entries(names).map(([key, o]) => [key, values[o] ?? false]));
    const { ondom, ...triggers } = flags(TRIGGERS);
    const configuration = {
        id: feature.id,
        display_name: feature.display,
        icon: values.icon ?? 'help',
        category: values.category ?? 'productivity',
        tags: values.tag ?? [],
        video: '',
        trigger: { ...triggers, onrequest: values['with-trigger-request'] ?? [], ondom },
        customization: flags(CUSTOMIZATIONS),
        defaultSettings: {
            [`${feature.id}Enabled`]: false,
            [`${feature.id}WhitelistMode`]: false,
            ...(triggers.context && { [`${feature.id}ContextMenu`]: {} }),
        },
        // Empty supported_version means "all"
        supported_version: versions,
    };
    checkTriggers(configuration);

    const folder = getFeatureFolder(feature.id);
    if (exists(folder)) {
        if (!values.overwrite)
            throw new Error(
                'Feature already exist, use --overwrite to recreate or use update command to add new files'
            );
        pendingRemoval = folder;
        // The settings of the old feature, unless the new one has them too
        const old = await getOwnSettings(feature.id);
        removeExampleSettings(old.filter((key) => !(key in configuration.defaultSettings)));
    }

    write(`${folder}/configuration.js`, renderConfiguration(configuration));
    for (const file of getFeatureFiles(configuration)) write(`${folder}/${file}`, renderFile(file, configuration));

    addFeatureState(feature.id);
    addFeatureLocales(feature);
    addExampleSettings(configuration.defaultSettings);
    writePendingFiles();

    console.info(`Feature '${feature.id}' created in ${folder}`);
    console.info(`Translate 'feature_${feature.id}_{name,description,details}' in _locales/*/messages.json`);
    showIconReminder(values.icon);
    console.info(
        'Add a setting to defaultSettings later: add it to assets/examples/*.json too (npm run examples-check)'
    );
}

async function updateFeature({ feature, values }) {
    const configurationFile = `${getFeatureFolder(feature.id)}/configuration.js`;
    if (!exists(configurationFile)) throw new Error(`Feature '${feature.id}' does not exist, use create command`);
    const previous = await readConfiguration(feature.id);

    const missing = (names, current) => Object.keys(names).filter((key) => values[names[key]] && !current?.[key]);
    const changes = {
        trigger: missing(TRIGGERS, previous.trigger),
        customization: missing(CUSTOMIZATIONS, previous.customization),
        onrequest: (values['with-trigger-request'] ?? []).filter((p) => !previous.trigger.onrequest?.includes(p)),
    };
    const menuKey = `${feature.id}ContextMenu`;
    if (changes.trigger.includes('context') && !(menuKey in previous.defaultSettings)) changes.contextMenu = menuKey;
    if (!changes.trigger.length && !changes.customization.length && !changes.onrequest.length) {
        console.info(`Nothing to update, '${feature.id}' already has these options`);
        return;
    }

    const enable = (keys) => Object.fromEntries(keys.map((key) => [key, true]));
    const configuration = {
        ...previous,
        trigger: {
            ...previous.trigger,
            ...enable(changes.trigger),
            onrequest: [...(previous.trigger.onrequest ?? []), ...changes.onrequest],
        },
        customization: { ...previous.customization, ...enable(changes.customization) },
    };
    checkTriggers(configuration);

    write(configurationFile, editConfiguration(read(configurationFile), changes));
    const reminders = updateFeatureFiles(previous, configuration);
    if (changes.contextMenu) addExampleSettings({ [changes.contextMenu]: {} });
    const files = [...pendingFiles.keys()];
    writePendingFiles();

    console.info(`Feature '${feature.id}' updated: ${files.join(', ')}`);
    for (const reminder of reminders) console.warn(reminder);
}

async function deleteFeature({ feature }) {
    const folder = getFeatureFolder(feature.id);
    if (!exists(folder)) throw new Error(`Feature '${feature.id}' does not exist`);

    pendingRemoval = folder;
    removeExampleSettings(await getOwnSettings(feature.id));
    removeExampleHosts(feature.id);
    removeFeatureState(feature.id);
    removeFeatureLocales(feature.id);
    writePendingFiles();

    console.info(`Feature '${feature.id}' deleted`);
    const migrations = getMigrationsOf(feature.id);
    if (migrations.length)
        console.warn(
            `Its settings are still in ${migrations.join(', ')}: remove them there too, or npm run examples-check fails`
        );
    console.info(`Search '${feature.id}' in the repository: what was written by hand elsewhere is still there`);
}
//#endregion

//#region Feature folder
function getFeatureFolder(featureID) {
    return `src/features/${featureID}`;
}

async function readConfiguration(featureID) {
    return (await import(path.join(root, getFeatureFolder(featureID), 'configuration.js'))).default;
}

function getFeatureFiles({ trigger, customization }) {
    return [
        ...(trigger.background ? ['background_trigger.js', 'background.js'] : []),
        ...(hasContent(trigger) ? ['content.js'] : []),
        ...(customization.option ? ['option_customization.js'] : []),
        'popup.js',
    ];
}

function renderTemplate(template, values) {
    const content = fs.readFileSync(path.join(root, 'scripts', 'file_template', template), 'utf8');
    return Object.entries(values).reduce((text, [name, value]) => text.replaceAll(name, () => value), content);
}

function renderConfiguration({ trigger, customization, defaultSettings, ...configuration }) {
    const flags = (prefix, values) =>
        Object.fromEntries(Object.entries(values).map(([key, on]) => [`${prefix}_${key.toUpperCase()}`, `${on}`]));
    const { onrequest, ...triggers } = trigger;
    const settings = Object.entries(defaultSettings).map(([key, value]) => `${key}: ${JSON.stringify(value)},`);
    // Whole lines for the lists: their length decides the format
    return renderTemplate('configuration.js', {
        FEATURE_ID: configuration.id,
        FEATURE_DISPLAY_NAME: configuration.display_name,
        FEATURE_ICON: configuration.icon,
        FEATURE_CATEGORY: configuration.category,
        '    FEATURE_TAGS': formatList('    tags: [', configuration.tags.map(quote), '],'),
        ...flags('TRIGGER', triggers),
        '        TRIGGER_ONREQUEST': formatList('        onrequest: [', onrequest.map(quote), '],'),
        ...flags('CUSTOMIZATION', customization),
        DEFAULT_SETTINGS: settings.join('\n        '),
        '    FEATURE_VERSIONS': formatList(
            '    supported_version: [',
            configuration.supported_version.map(quote),
            '],'
        ),
    });
}

function getContentHooks(configuration) {
    return Object.keys(CONTENT_HOOKS).filter((hook) => CONTENT_HOOKS[hook](configuration));
}

function renderFile(file, configuration) {
    const template = file === 'popup.js' && configuration.customization.popup ? 'popup_customization.js' : file;
    const hooks = getContentHooks(configuration);
    return renderTemplate(template, { FEATURE_CLASS_NAME: capitalize(configuration.id) }).replaceAll(
        /^ *\/\/#if (\w+)\n([\s\S]*?)^ *\/\/#endif\n/gm,
        (_block, hook, code) => (hooks.includes(hook) ? code : '')
    );
}

/**
 * Create the missing files, and the existing ones again while nobody wrote in them.
 * @returns {string[]} what is left to do in the files already written
 */
function updateFeatureFiles(previous, configuration) {
    const reminders = [];
    for (const name of getFeatureFiles(configuration)) {
        const file = `${getFeatureFolder(configuration.id)}/${name}`;
        const before = renderFile(name, previous);
        const after = renderFile(name, configuration);
        if (!exists(file) || (before !== after && read(file) === before)) {
            write(file, after);
            continue;
        }
        if (before === after) continue;
        if (name === 'popup.js') {
            // The popup calls its methods as soon as the configuration says it has settings
            if (read(file).includes('PopupCustomizableFeature')) continue;
            throw new Error(
                `${file} is written by hand: make it extend PopupCustomizableFeature (src/generic/popup.js), then try again`
            );
        }
        const hooks = getContentHooks(configuration).filter((hook) => !read(file).includes(hook));
        if (hooks.length) reminders.push(`Add to ${file}, as in scripts/file_template/content.js: ${hooks.join(', ')}`);
    }
    return reminders;
}
//#endregion

//#region Files shared by the features
function addFeatureState(featureID) {
    const state = readJSON(STATE_FILE);
    if (featureID in state) {
        console.warn(`Feature '${featureID}' already added, current state: ${state[featureID]}`);
        return;
    }
    writeJSON(STATE_FILE, { ...state, [featureID]: true });
}

function removeFeatureState(featureID) {
    const { [featureID]: _removed, ...state } = readJSON(STATE_FILE);
    writeJSON(STATE_FILE, state);
}

// Feature keys (src/utils/i18n.js featureName/featureDescription/featureDetails), all required by
// scripts/checks/i18n.js for every src/features folder. English placeholder in every language.
const LOCALE_KEYS = {
    name: 'Feature name (popup, options, right-click menu)',
    description: 'Feature one-line description (options)',
    details: 'Feature details, a few sentences (options)',
};

function editLocales(edit) {
    for (const lang of fs.readdirSync(path.join(root, '_locales'))) {
        const file = `_locales/${lang}/messages.json`;
        if (!exists(file)) continue;
        const messages = readJSON(file);
        edit(messages, lang);
        writeJSON(file, messages);
    }
}

function addFeatureLocales(feature) {
    const { default_locale } = readJSON('manifest.json');
    editLocales((messages, lang) => {
        for (const [name, description] of Object.entries(LOCALE_KEYS)) {
            messages[`feature_${feature.id}_${name}`] ??= {
                message: feature.display,
                ...(lang === default_locale && { description }),
            };
        }
    });
}

function removeFeatureLocales(featureID) {
    editLocales((messages) => {
        for (const name of Object.keys(LOCALE_KEYS)) delete messages[`feature_${featureID}_${name}`];
    });
}

// Settings of every version: scripts/checks/examples.js expects each default setting in them, sorted by key
function editExamples(edit) {
    const folder = 'assets/examples';
    for (const name of fs.readdirSync(path.join(root, folder)).filter((f) => f.endsWith('.json'))) {
        const settings = readJSON(`${folder}/${name}`);
        edit(settings);
        const sorted = Object.keys(settings).sort();
        writeJSON(`${folder}/${name}`, Object.fromEntries(sorted.map((key) => [key, settings[key]])));
    }
}

function addExampleSettings(defaultSettings) {
    editExamples((settings) => {
        for (const [key, value] of Object.entries(defaultSettings)) settings[key] ??= value;
    });
}

// Without the ones another feature still has (awesomeLoadingImages)
async function getOwnSettings(featureID) {
    const others = fs
        .readdirSync(path.join(root, 'src', 'features'))
        // Git leaves empty folders behind when switching branches
        .filter((id) => id !== featureID && exists(`${getFeatureFolder(id)}/configuration.js`));
    const configurations = await Promise.all(others.map(readConfiguration));
    const shared = new Set(configurations.flatMap(({ defaultSettings }) => Object.keys(defaultSettings)));
    const { defaultSettings } = await readConfiguration(featureID);
    return Object.keys(defaultSettings).filter((key) => !shared.has(key));
}

function getMigrationsOf(featureID) {
    const folder = 'src/migration';
    return fs
        .readdirSync(path.join(root, folder))
        .map((name) => `${folder}/${name}`)
        .filter((file) => read(file).includes(featureID));
}

function removeExampleSettings(keys) {
    editExamples((settings) => {
        for (const key of keys) delete settings[key];
    });
}

function removeExampleHosts(featureID) {
    editExamples((settings) => {
        for (const origin of Object.values(settings.originsFilterOrigins ?? {})) delete origin[featureID];
    });
}

function showIconReminder(icon) {
    if (!icon) {
        console.info('Set the icon in its configuration file (Material Symbols name)');
        return;
    }
    if (!readJSON(ICONS_FILE).icons.includes(icon))
        console.warn(`The icon '${icon}' is not in the font yet: add it to ${ICONS_FILE}, then npm run icons:fetch`);
}
//#endregion

async function main() {
    const { help, command, ...args } = parseOptions(process.argv.slice(2));
    if (help) {
        console.info(doc);
        return;
    }
    await command.run(args);
}

main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
});

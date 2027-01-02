// Check scripts/feature.js, run in a temporary copy of the repository:
// - a feature just created passes the checks of the CI (Biome, i18n, examples), without and with every option, only
//   uses what it defines or imports, and the production build works with every option
// - 'update' with the missing options gives the same files as 'create' with all of them, and keeps the written ones
// - 'delete' puts every file back as it was before 'create', and names the migrations of an old feature
// - a refused command has an exit code of 1 and writes nothing
// Usage: npm run feature-check
// Exit code 1 on error.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SKIP_FOLDERS = ['.git', 'node_modules', 'bundle', 'docs', 'comparison'];
const BIOME = 'node_modules/@biomejs/biome/bin/biome';
const ROLLUP = 'node_modules/rollup/dist/bin/rollup';

const NAME = 'scaffoldCheck';
const FOLDER = `src/features/${NAME}`;
const REQUESTS = ['https://*/mail/thread/messages', 'https://*/mail/message/*'];
const requestOptions = (patterns) => patterns.flatMap((pattern) => ['-r', pattern]);
// Every tag: a list too long for one line
const TAGS = Object.keys(JSON.parse(fs.readFileSync(path.join(root, '_locales/en/messages.json'), 'utf8')))
    .filter((key) => key.startsWith('tag_'))
    .flatMap((key) => ['--tag', key.slice('tag_'.length)]);
const DESCRIPTION = ['17+', '--category', 'ui', ...TAGS, '--icon', 'star'];
const ALL_OPTIONS = ['-b', '-l', '-n', '-c', '-d', '-o', '-p', ...requestOptions(REQUESTS)];

const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'joorney-feature-check-'));

function copyRepository() {
    fs.cpSync(root, copy, {
        recursive: true,
        filter: (source) => !SKIP_FOLDERS.includes(path.relative(root, source)) && !source.endsWith('.zip'),
    });
    fs.symlinkSync(path.join(root, 'node_modules'), path.join(copy, 'node_modules'), 'junction');
}

function run(script, ...args) {
    const { status, stdout, stderr } = spawnSync(process.execPath, [script, ...args], {
        cwd: copy,
        encoding: 'utf8',
        env: { ...process.env, NODE_ENV: 'production' },
    });
    return { status, output: `${stdout}${stderr}` };
}

function runOK(script, ...args) {
    const { status, output } = run(script, ...args);
    assert.equal(status, 0, `${[script, ...args].join(' ')}\n${output}`);
    return output;
}

const feature = (...args) => runOK('scripts/feature.js', ...args);

function readFiles() {
    const files = fs
        .readdirSync(copy, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => path.relative(copy, path.join(entry.parentPath, entry.name)))
        .filter((file) => !SKIP_FOLDERS.includes(file.split(path.sep)[0]));
    return new Map(files.map((file) => [file, fs.readFileSync(path.join(copy, file), 'latin1')]));
}

function changedFiles(before, after) {
    return [...new Set([...before.keys(), ...after.keys()])].filter((file) => before.get(file) !== after.get(file));
}

function checkSame(before, after, message) {
    assert.deepEqual(changedFiles(before, after), [], message);
}

function restore(initial) {
    for (const file of changedFiles(initial, readFiles())) {
        const target = path.join(copy, file);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        if (initial.has(file)) fs.writeFileSync(target, initial.get(file), 'latin1');
        else fs.rmSync(target);
    }
}

function checkCI(before) {
    const files = changedFiles(before, readFiles());
    runOK(BIOME, 'ci', ...files.filter((file) => fs.existsSync(path.join(copy, file))));
    runOK('scripts/checks/i18n.js');
    runOK('scripts/checks/examples.js');
}

// The CI would not see a function missing from a template: Biome's default rules and Rollup accept it
function checkCreated(initial) {
    checkCI(initial);
    runOK(BIOME, 'lint', '--only=correctness/noUndeclaredVariables', '--error-on-warnings', FOLDER);
}

function checkRefused(initial) {
    const refused = [
        ['create'],
        ['create', 'pinMessage', '-l'],
        ['create', NAME, '-l', '--category', 'unknown'],
        ['create', NAME, '-l', '--tag', 'unknown'],
        ['create', NAME, 'v17', '-l'],
        ['create', NAME, '16', '17+', '-l'],
        ['create', NAME, '-d'],
        ['create', NAME, '-l', '-r', 'mail/thread/messages'],
        ['create', NAME, '-l', '--icon', "it's"],
        ['update', NAME, '-l'],
        ['update', 'themeSwitch', '-d'],
        // Its popup.js is written by hand, without settings
        ['update', 'awesomeStyle', '-p'],
        ['update', 'pinMessage', '--tag', 'fun'],
        ['delete', NAME],
    ];
    for (const args of refused) {
        const { status, output } = run('scripts/feature.js', ...args);
        assert.equal(status, 1, `'${args.join(' ')}' is not refused\n${output}`);
        checkSame(initial, readFiles(), `'${args.join(' ')}' is refused but wrote files`);
    }
}

// The configuration of an existing feature, written by hand: comments and other values stay
function checkExistingFeature(initial) {
    const file = 'src/features/pinMessage/configuration.js';
    const content = 'src/features/pinMessage/content.js';
    const output = feature('update', 'pinMessage', '-d', '-r', REQUESTS[1]);
    const after = readFiles();
    assert.deepEqual(changedFiles(initial, after), [path.normalize(file)], 'update of a written feature');
    const added = after
        .get(path.normalize(file))
        .replace(/\n {8}ondom: true,/, '')
        .replace(`\n            '${REQUESTS[1]}',`, '');
    assert.equal(added, initial.get(path.normalize(file)), 'update of a written configuration');
    assert.match(output, new RegExp(`Add to ${content}.*: onDocumentDOMChange`), 'hook to add by hand');
    restore(initial);
}

// The settings of the old feature leave the examples, the choices made for the new one stay
function checkOverwrite(initial) {
    const example = () => JSON.parse(fs.readFileSync(path.join(copy, 'assets/examples/joorney_settings_v0.json')));
    const { pinMessageEnabled } = example();
    feature('create', 'pinMessage', '-l', '--overwrite');
    checkCI(initial);
    const keys = Object.entries(example()).filter(([key]) => key.startsWith('pinMessage'));
    assert.deepEqual(
        keys,
        [
            ['pinMessageEnabled', pinMessageEnabled],
            ['pinMessageWhitelistMode', true],
        ],
        'example settings after create --overwrite'
    );
    restore(initial);
}

// Only the files of the feature that nobody wrote in are generated again
function checkWrittenFile() {
    const content = path.join(copy, FOLDER, 'content.js');
    fs.appendFileSync(content, '// Written by hand\n');
    const written = fs.readFileSync(content, 'utf8');
    const output = feature('update', NAME, ...ALL_OPTIONS);
    assert.equal(fs.readFileSync(content, 'utf8'), written, 'update of a written content.js');
    assert.match(output, /Add to .*content\.js.*: onDocumentDOMChange, onRequestCompleted, onPopupMessage/);
}

function checkDeleteExisting(initial) {
    const examples = () => fs.readFileSync(path.join(copy, 'assets/examples/joorney_settings_v0.json'), 'utf8');
    assert.match(feature('delete', 'awesomeLoadingLarge'), /src\/migration\/migrate_0\.js/, 'migrations to clean');
    assert.match(examples(), /awesomeLoadingImages/, 'a setting another feature still has is deleted');
    feature('delete', 'awesomeLoadingSmall');
    assert.doesNotMatch(examples(), /awesomeLoading/, 'the settings of two deleted features stay');
    restore(initial);
}

function main() {
    copyRepository();
    const initial = readFiles();

    checkRefused(initial);
    checkExistingFeature(initial);
    checkOverwrite(initial);
    checkDeleteExisting(initial);

    feature('create', NAME);
    checkCreated(initial);
    feature('delete', NAME);
    checkSame(initial, readFiles(), 'delete after a create without options');

    feature('create', NAME, ...DESCRIPTION, ...ALL_OPTIONS);
    checkCreated(initial);
    runOK(ROLLUP, '-c', '--silent');
    const complete = readFiles();
    feature('delete', NAME);
    checkSame(initial, readFiles(), 'delete after a create with every option');

    feature('create', NAME, ...DESCRIPTION, '-l', ...requestOptions(REQUESTS.slice(0, 1)));
    feature('update', NAME, ...ALL_OPTIONS);
    checkSame(complete, readFiles(), 'update is not the same as create with every option');
    feature('update', NAME, ...ALL_OPTIONS);
    checkSame(complete, readFiles(), 'update with nothing to change');
    feature('delete', NAME);

    feature('create', NAME, '-l');
    checkWrittenFile();

    console.log('Feature scaffold: create, update and delete OK');
}

try {
    main();
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
} finally {
    fs.rmSync(copy, { recursive: true, force: true });
}

import { escapeHTML } from '../../../src/html_generator.js';
import { CONFIGURATION_VERSION, migrateSettings } from '../../../src/migration/index.js';
import { Console } from '../../../src/utils/browser.js';
import { t } from '../../../src/utils/i18n.js';
import {
    downloadSettings,
    IMPORT_EXPORT_PAGE_ID,
    MIGRATION_PAGE_ID,
    readSettingsFile,
    renderMigrationSteps,
    SettingsFileError,
    setPendingImportFile,
    summarizeSettings,
    summaryChipsHTML,
} from '../../import_export.js';
import { routeURL } from '../../src/layout.js';
import { setupDropzone } from '../../src/ui/dropzone.js';

/**
 * Migration page: upgrades an exported file to CONFIGURATION_VERSION, without touching the stored settings (the
 * background upgrades those, src/migration/upgrade.js). The result is downloaded, or handed to Import.
 * Route: '?page=page-migration', opened from Import / export (which stays the active menu entry).
 */

let selection; // { settings, fileName, summary }
let migrated;
let running = false;

const root = () => document.getElementById('joorney-migration-page');

export async function loadPage() {
    selection = undefined;
    migrated = undefined;
    running = false;

    const backHref = routeURL(IMPORT_EXPORT_PAGE_ID);
    document.getElementById('joorney-migration-back').href = backHref;
    const input = document.getElementById('joorney-migration-file-input');
    setupDropzone(document.getElementById('joorney-migration-drop'), input, chooseFile);
    document.getElementById('joorney-migration-clear').onclick = () => {
        reset();
        // A label can't take focus: the input is only visually hidden
        input.focus();
    };
    document.getElementById('joorney-migration-run').onclick = run;
    document.getElementById('joorney-migration-download').onclick = () =>
        downloadSettings(migrated, migratedFileName(selection.fileName));
    const importLink = document.getElementById('joorney-migration-import');
    importLink.href = backHref;
    // In-page navigation (options/src/layout.js): the handover is kept in memory
    importLink.onclick = () => {
        if (migrated) setPendingImportFile({ name: migratedFileName(selection.fileName), settings: migrated });
    };
    render();
}

function migratedFileName(fileName) {
    const base = fileName.replace(/\.json$/i, '');
    return `${base}_v${CONFIGURATION_VERSION}.json`;
}

//#region Source
async function chooseFile(file) {
    if (running) return;
    const page = root();
    try {
        const { settings } = await readSettingsFile(file);
        if (!page.isConnected || running) return;
        migrated = undefined;
        selection = { settings, fileName: file.name, summary: summarizeSettings(settings) };
        render();
    } catch (ex) {
        if (!(ex instanceof SettingsFileError)) throw ex;
        if (ex.cause) Console.warn(ex.cause);
        if (!page.isConnected || running) return;
        reset();
        render({ error: t(ex.messageKey) });
    }
}

function reset() {
    if (running) return;
    selection = undefined;
    migrated = undefined;
    document.getElementById('joorney-migration-file-input').value = '';
    render();
}
//#endregion

//#region Render
function render({ error = '' } = {}) {
    const summary = selection?.summary;
    const hasSteps = summary?.outdated;

    document.getElementById('joorney-migration-clear').disabled = running;
    document.getElementById('joorney-migration-file').hidden = !selection;
    if (selection) {
        document.getElementById('joorney-migration-file-name').textContent = selection.fileName;
        document.getElementById('joorney-migration-file-chips').innerHTML = summaryChipsHTML(summary);
    }

    const upToDate = document.getElementById('joorney-migration-uptodate');
    upToDate.hidden = !summary || summary.outdated || summary.newer;
    document.getElementById('joorney-migration-uptodate-text').textContent = t(
        'migration_upToDate',
        CONFIGURATION_VERSION
    );

    const newer = summary?.newer ? t('migration_error_newer', summary.configurationVersion) : '';
    document.getElementById('joorney-migration-error-text').textContent = error || newer;
    document.getElementById('joorney-migration-error').hidden = !(error || newer);

    document.getElementById('joorney-migration-steps-panel').hidden = !hasSteps;
    if (hasSteps) {
        renderMigrationSteps(
            document.getElementById('joorney-migration-chain'),
            document.getElementById('joorney-migration-steps'),
            summary.configurationVersion
        );
    }
    renderRunState();
}

function renderRunState() {
    const done = Boolean(migrated);
    const run = document.getElementById('joorney-migration-run');
    document.getElementById('joorney-migration-actions').hidden = done;
    document.getElementById('joorney-migration-done').hidden = !done;
    run.disabled = running;
    run.setAttribute('aria-busy', String(running));
    run.innerHTML = running
        ? `<i class="joorney-icon joorney-icon-spin" data-icon="progress_activity" aria-hidden="true"></i>
            <span>${escapeHTML(t('migration_running'))}</span>`
        : `<i class="joorney-icon" data-icon="play_arrow" aria-hidden="true"></i>
            <span>${escapeHTML(t('migration_execute'))}</span>`;
    if (done) {
        document.getElementById('joorney-migration-done-text').textContent = t('migration_done', CONFIGURATION_VERSION);
    }
}
//#endregion

//#region Run
async function run() {
    if (running || !selection?.summary.outdated) return;
    const page = root();
    running = true;
    render();

    let failure = '';
    try {
        const { settings } = await migrateSettings(selection.settings, selection.summary.configurationVersion);
        migrated = settings;
    } catch (ex) {
        Console.warn(ex);
        failure = t('migration_error_failed');
    } finally {
        running = false;
    }
    // Another page was loaded meanwhile
    if (!page.isConnected) return;
    render({ error: failure });
    if (!failure) document.getElementById('joorney-migration-download').focus();
}
//#endregion

export const PAGE = {
    id: MIGRATION_PAGE_ID,
    tour: undefined,
    labelKey: 'options_menu_importExport',
    hidden: true,
    activeMenu: IMPORT_EXPORT_PAGE_ID,
    path: './pages/migration/index.html',
    loader: loadPage,
};

import {
    dismissSettingsUpgrade,
    getFoldIdenticalBackups,
    getLastSettingsUpgrade,
    getSettingsBackups,
    removeSettingsBackup,
    SETTINGS_BACKUP_LIMITS,
    setFoldIdenticalBackups,
} from '../../../src/api/local.js';
import { escapeHTML } from '../../../src/html_generator.js';
import { CONFIGURATION_VERSION } from '../../../src/migration/index.js';
import { upgradeStoredSettings } from '../../../src/migration/upgrade.js';
import { Console } from '../../../src/utils/browser.js';
import { getLocaleTag, t } from '../../../src/utils/i18n.js';
import { toLocaleDateTimeStringFormatted } from '../../../src/utils/util.js';
import {
    backupSettingsNow,
    backupsMatchingStored,
    checkConfigurationVersion,
    downloadSettings,
    exportOptions,
    getExportFileName,
    groupIdenticalBackups,
    IMPORT_EXPORT_PAGE_ID,
    importOptions,
    MIGRATION_PAGE_ID,
    matchesStoredSettings,
    prepareImport,
    readSettingsFile,
    refreshMigrationBadge,
    renderMigrationSteps,
    SettingsFileError,
    summarizeSettings,
    summaryChipsHTML,
    takePendingImportFile,
} from '../../import_export.js';
import { routeURL } from '../../src/layout.js';
import { setupDropzone } from '../../src/ui/dropzone.js';

const PAGE_ID = IMPORT_EXPORT_PAGE_ID;

// The *Key names let scripts/i18n_check.js see them
// Same keys as SETTINGS_BACKUP_LIMITS, in the order of the counters
const BACKUP_REASONS = {
    manual: {
        labelKey: 'optionsImportExport_backupReason_manual',
        countKey: 'optionsImportExport_backupCount_manual',
        icon: 'bookmark',
    },
    migration: {
        labelKey: 'optionsImportExport_backupReason_migration',
        countKey: 'optionsImportExport_backupCount_migration',
        icon: 'upgrade',
    },
    import: {
        labelKey: 'optionsImportExport_backupReason_import',
        countKey: 'optionsImportExport_backupCount_import',
        icon: 'upload',
    },
    restore: {
        labelKey: 'optionsImportExport_backupReason_restore',
        countKey: 'optionsImportExport_backupCount_restore',
        icon: 'history',
    },
};

const DONE_NOTES = {
    importedKey: 'optionsImportExport_imported',
    restoredKey: 'optionsImportExport_restored',
};

let features = [];
let pending; // { fileName, summary, prepared }
let backups = [];
let currentBackupIds = new Set(); // Backups identical to the settings in use
let foldIdentical = false; // Identical backups in one row (local preference, the switch of the panel)
let pendingRestoreId;
let pendingDeleteId;
let openMenuButton; // The ⋮ button of the backup menu open

const root = () => document.getElementById('joorney-importexport-page');
const formatDate = (timestamp) => toLocaleDateTimeStringFormatted(new Date(timestamp), getLocaleTag());

export async function loadPage(pageFeatures, _currentSettings, params = {}) {
    features = pageFeatures;
    pending = undefined;
    pendingRestoreId = undefined;
    pendingDeleteId = undefined;
    openMenuButton = undefined;
    backups = [];
    for (const link of document.querySelectorAll('[data-migration-link]')) link.href = routeURL(MIGRATION_PAGE_ID);
    // Flags for this load only: a reload must not announce the import again, nor move the focus
    if (params.imported || params.restored || params.upgraded) {
        window.history.replaceState(window.history.state, '', routeURL(PAGE_ID));
    }
    loadExport();
    loadImport(params);
    loadRestore();
    loadBackupCreate();
    loadBackupFold();
    loadDelete();
    await Promise.all([loadUpgradeCard(params.upgraded === '1'), loadMigrate(), loadBackups()]);
}

//#region Upgraded
async function loadUpgradeCard(focus) {
    const page = root();
    const [upgrade, storedBackups] = await Promise.all([getLastSettingsUpgrade(), getSettingsBackups()]);
    // Another page was loaded meanwhile
    if (!page.isConnected) return;
    const card = document.getElementById('joorney-upgrade-card');
    card.hidden = !(upgrade?.ok && !upgrade.dismissed);
    if (card.hidden) return;

    document.getElementById('joorney-upgrade-text').textContent = t(
        'optionsImportExport_upgradedText',
        upgrade.from,
        upgrade.to
    );
    renderMigrationSteps(
        document.getElementById('joorney-upgrade-chain'),
        document.getElementById('joorney-upgrade-steps'),
        upgrade.from,
        upgrade.to
    );

    // Gone when newer upgrades replaced it
    const backup = storedBackups.find((b) => b.id === upgrade.backupId);
    const backupButton = document.getElementById('joorney-upgrade-download-backup');
    backupButton.hidden = !backup;
    document.getElementById('joorney-upgrade-download-backup-text').textContent = t(
        'optionsImportExport_upgradedDownloadBackup',
        upgrade.from
    );
    backupButton.onclick = () => downloadBackup(backup);
    document.getElementById('joorney-upgrade-download-current-text').textContent = t(
        'optionsImportExport_upgradedDownloadCurrent',
        upgrade.to
    );
    document.getElementById('joorney-upgrade-download-current').onclick = () => exportOptions();
    document.getElementById('joorney-upgrade-dismiss').onclick = async () => {
        await dismissSettingsUpgrade();
        card.hidden = true;
        refreshMigrationBadge().catch((e) => Console.warn(e));
        document.getElementById('joorney_export_storage_sync').focus();
    };
    if (focus) card.focus();
}
//#endregion

//#region Export
function loadExport() {
    document.getElementById('joorney-export-file-name').textContent = getExportFileName();
    const status = document.getElementById('joorney-export-status');
    document.getElementById('joorney_export_storage_sync').onclick = async () => {
        await exportOptions();
        status.textContent = t('optionsImportExport_exported');
    };
}

function downloadBackup(backup) {
    downloadSettings(
        backup.settings,
        getExportFileName(new Date(backup.at), `_backup-v${backup.configurationVersion}`)
    );
}
//#endregion

//#region Import
function loadImport(params) {
    const input = document.getElementById('joorney_import_storage_sync_file');
    setupDropzone(document.getElementById('joorney-import-drop'), input, chooseFile);

    document.getElementById('joorney-import-clear').onclick = () => {
        clearFile();
        // A label can't take focus: the input is only visually hidden
        input.focus();
    };
    document.getElementById('joorney_import_storage_sync').onclick = () => askConfirmation(true);
    document.getElementById('joorney-import-confirm-no').onclick = () => askConfirmation(false);
    document.getElementById('joorney-import-confirm-yes').onclick = confirmImport;

    const doneKey = params.restored === '1' ? DONE_NOTES.restoredKey : DONE_NOTES.importedKey;
    document.getElementById('joorney-import-done-text').textContent = t(doneKey);
    document.getElementById('joorney-import-done').hidden = !(params.imported === '1' || params.restored === '1');

    // Upgraded on the migration page ("Import it")
    const handedOver = takePendingImportFile();
    if (handedOver) chooseSettings(handedOver.name, handedOver.settings).catch((e) => Console.error(e));
}

async function chooseFile(file) {
    clearFile();
    document.getElementById('joorney-import-done').hidden = true;
    try {
        const { settings } = await readSettingsFile(file);
        await chooseSettings(file.name, settings);
    } catch (ex) {
        if (!(ex instanceof SettingsFileError)) throw ex;
        if (ex.cause) Console.warn(ex.cause);
        showImportError(t(ex.messageKey));
    }
}

async function chooseSettings(fileName, settings) {
    const page = root();
    const summary = summarizeSettings(settings);
    let prepared;
    let unchanged = false;
    let error = '';
    // Newer: this version cannot read it, and writing it would mark the stored settings newer than the code
    if (summary.newer) error = t('optionsImportExport_error_newer', summary.configurationVersion);
    else {
        try {
            prepared = await prepareImport(settings, features);
            unchanged = await matchesStoredSettings(prepared.settings);
        } catch (ex) {
            Console.warn(ex);
            error = t('optionsImportExport_error_migrate');
        }
    }
    if (!page.isConnected) return;
    pending = { fileName, summary, prepared, unchanged };
    renderFile(error);
}

function renderFile(error) {
    const { fileName, summary, prepared, unchanged } = pending;
    document.getElementById('joorney-import-file-name').textContent = fileName;
    document.getElementById('joorney-import-summary').innerHTML = summaryChipsHTML(summary, prepared?.droppedKeys);
    const outdated = Boolean(prepared && summary.outdated);
    document.getElementById('joorney-import-outdated').hidden = !outdated;
    if (outdated) {
        renderMigrationSteps(
            document.getElementById('joorney-import-chain'),
            document.getElementById('joorney-import-steps'),
            prepared.from
        );
    }
    document.getElementById('joorney-import-dropped').hidden = !prepared?.droppedKeys.length;
    document.getElementById('joorney-import-unchanged').hidden = !unchanged;
    document.getElementById('joorney_import_storage_sync').hidden = !prepared || unchanged;
    document.getElementById('joorney-import-file').hidden = false;
    showImportError(error);
}

function clearFile() {
    pending = undefined;
    document.getElementById('joorney_import_storage_sync_file').value = '';
    document.getElementById('joorney-import-file').hidden = true;
    showImportError('');
    askConfirmation(false, false);
}

function showImportError(message) {
    document.getElementById('joorney-import-error-text').textContent = message;
    document.getElementById('joorney-import-error').hidden = !message;
}

function askConfirmation(ask, moveFocus = true) {
    const importButton = document.getElementById('joorney_import_storage_sync');
    document.getElementById('joorney-import-confirm').hidden = !ask;
    importButton.hidden = ask || !pending?.prepared || pending.unchanged;
    if (!moveFocus) return;
    if (ask) document.getElementById('joorney-import-confirm-no').focus();
    else importButton.focus();
}

async function confirmImport() {
    if (!pending?.prepared) return;
    const confirmButton = document.getElementById('joorney-import-confirm-yes');
    confirmButton.disabled = true;
    let unchanged;
    try {
        ({ unchanged } = await importOptions(pending.prepared.settings, 'import'));
    } catch (ex) {
        // e.g. sync storage quota (item or total size): stay on the page so the user can pick another file
        Console.error(ex);
        confirmButton.disabled = false;
        showImportError(t('optionsImportExport_error_write'));
        askConfirmation(false);
        return;
    }
    // Changed to match the file since it was chosen (another page): nothing written, nothing to reload
    if (unchanged) {
        confirmButton.disabled = false;
        pending.unchanged = true;
        askConfirmation(false, false);
        renderFile('');
        document.getElementById('joorney-import-clear').focus();
        return;
    }
    // Reload: every page, the menus and the language follow the imported settings
    window.location.assign(routeURL(PAGE_ID, { imported: '1' }));
}
//#endregion

//#region Migrate
async function loadMigrate() {
    const page = root();
    const [{ stored, expected, outdated, newer }, upgrade] = await Promise.all([
        checkConfigurationVersion(),
        getLastSettingsUpgrade(),
    ]);
    if (!page.isConnected) return;

    document.getElementById('joorney-migrate-panel').classList.toggle('is-highlighted', outdated || newer);

    document.getElementById('joorney-migrate-outdated').hidden = !outdated;
    document.getElementById('joorney-migrate-outdated-text').textContent = t(
        'optionsImportExport_migrateOutdated',
        stored,
        expected
    );
    const error = document.getElementById('joorney-migrate-error');
    error.textContent = upgrade && !upgrade.ok ? (upgrade.error ?? '') : '';
    error.hidden = !error.textContent;
    const retry = document.getElementById('joorney-migrate-retry');
    retry.hidden = !outdated;
    retry.disabled = false;
    retry.onclick = retryUpgrade;

    document.getElementById('joorney-migrate-newer').hidden = !newer;
    document.getElementById('joorney-migrate-newer-text').textContent = t('optionsImportExport_migrateNewer', stored);

    document.getElementById('joorney-migrate-uptodate').hidden = outdated || newer;
    document.getElementById('joorney-migrate-uptodate-text').textContent = t(
        'optionsImportExport_migrateUpToDate',
        expected
    );
    const last = document.getElementById('joorney-migrate-last');
    last.hidden = !upgrade?.ok;
    if (upgrade?.ok) {
        last.textContent = t('optionsImportExport_migrateLast', upgrade.from, upgrade.to, formatDate(upgrade.at));
    }
}

async function retryUpgrade() {
    const retry = document.getElementById('joorney-migrate-retry');
    retry.disabled = true;
    retry.setAttribute('aria-busy', 'true');
    let result;
    try {
        result = await upgradeStoredSettings();
    } catch (ex) {
        Console.error(ex);
    }
    if (result?.upgraded) {
        // Reload: every page, the menus and the language follow the upgraded settings
        window.location.assign(routeURL(PAGE_ID, { upgraded: '1' }));
        return;
    }
    retry.removeAttribute('aria-busy');
    // Failed again (the error shows), or another context upgraded meanwhile (up to date shows)
    await loadMigrate();
    refreshMigrationBadge().catch((e) => Console.warn(e));
}
//#endregion

//#region Backups
async function loadBackups() {
    const page = root();
    const [storedBackups, fold] = await Promise.all([getSettingsBackups(), getFoldIdenticalBackups()]);
    const currentIds = await backupsMatchingStored(storedBackups);
    if (!page.isConnected) return;
    backups = storedBackups;
    currentBackupIds = currentIds;
    foldIdentical = fold;
    document.getElementById('joorney-backup-fold').setAttribute('aria-checked', fold ? 'true' : 'false');
    renderBackupCounts();
    document.getElementById('joorney-backups-empty').hidden = backups.length > 0;
    closeBackupMenu();
    dockBackupNotes();
    const list = document.getElementById('joorney-backups');
    const groups = foldIdentical
        ? groupIdenticalBackups(backups)
        : backups.map((backup) => ({ head: backup, others: [] }));
    list.innerHTML = groups.map(backupGroupHTML).join('');
    list.onclick = onBackupClick;
    list.onkeydown = onBackupKeydown;
}

function loadBackupFold() {
    const toggle = document.getElementById('joorney-backup-fold');
    toggle.onclick = async () => {
        const next = toggle.getAttribute('aria-checked') !== 'true';
        toggle.setAttribute('aria-checked', next ? 'true' : 'false');
        await setFoldIdenticalBackups(next);
        await loadBackups();
    };
}

function renderBackupCounts() {
    const counts = document.getElementById('joorney-backup-counts');
    document.getElementById('joorney-backup-toolbar').hidden = backups.length === 0;
    counts.innerHTML = Object.entries(BACKUP_REASONS)
        .map(([reason, { countKey }]) => {
            const kept = backups.filter((backup) => backup.reason === reason).length;
            return `<span class="joorney-ie-backup-count">${escapeHTML(t(countKey))}
                <b>${escapeHTML(t('optionsImportExport_backupCountValue', kept, SETTINGS_BACKUP_LIMITS[reason]))}</b></span>`;
        })
        .join('');
}

function backupTitle(backup) {
    if (backup.reason === 'manual' && backup.note) return backup.note;
    return t((BACKUP_REASONS[backup.reason] ?? BACKUP_REASONS.import).labelKey);
}

// "Today, 12:57", "Yesterday, 17:40", else a short date: the full one goes under it
function shortDate(timestamp) {
    const date = new Date(timestamp);
    const locale = getLocaleTag();
    const time = date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86_400_000);
    if (days === 0) return t('optionsImportExport_dateToday', time);
    if (days === 1) return t('optionsImportExport_dateYesterday', time);
    return date.toLocaleString(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

const longDate = (timestamp) => new Date(timestamp).toLocaleDateString(getLocaleTag(), { dateStyle: 'medium' });

function backupGroupHTML({ head, others }) {
    const id = escapeHTML(head.id);
    const title = backupTitle(head);
    const mine = head.reason === 'manual';
    // The whole group is in use: its backups are identical
    const inUse = [head, ...others].some((backup) => currentBackupIds.has(backup.id));
    const outdated = head.configurationVersion !== CONFIGURATION_VERSION;
    const meta = [mine ? t('optionsImportExport_backupYours') : t('optionsImportExport_backupAutomatic')];
    if (outdated) meta.push(t('optionsImportExport_backupUpgradedOnRestore', CONFIGURATION_VERSION));
    // The row shows its head's date: a newer identical copy (e.g. refreshed before a restore) would go unseen, folded
    const latest = others.find((backup) => backup.at > head.at);
    if (latest) meta.push(t('optionsImportExport_backupLastSaved', shortDate(latest.at)));
    const same =
        others.length > 0
            ? `<span aria-hidden="true">·</span>
            <button type="button" class="joorney-ie-backup-same" data-backup-action="same" aria-expanded="false" aria-controls="joorney-backup-same-${id}">
                ${escapeHTML(others.length === 1 ? t('optionsImportExport_backupSameOne') : t('optionsImportExport_backupSameMany', others.length))}
                <i class="joorney-icon" data-icon="expand_more" aria-hidden="true"></i>
            </button>`
            : '';
    // Restoring the settings in use would change nothing (askRestore would only say so)
    const action = inUse
        ? `<span class="joorney-ie-backup-in-use">
            <i class="joorney-icon" data-icon="check_circle" aria-hidden="true"></i>${escapeHTML(t('optionsImportExport_backupInUse'))}
        </span>`
        : `<button type="button" class="joorney-btn is-secondary" data-backup-action="restore">
            <i class="joorney-icon" data-icon="restart_alt" aria-hidden="true"></i>
            <span>${escapeHTML(t('optionsImportExport_backupRestore'))}</span>
        </button>`;
    // Only the user's own backups: the automatic ones are the way back from an upgrade, an import or a restore
    const deleteItem = mine
        ? `<div class="joorney-ie-backup-menu-sep" role="separator"></div>
        <button type="button" role="menuitem" class="is-danger" data-backup-action="delete">
            <i class="joorney-icon" data-icon="delete" aria-hidden="true"></i><span>${escapeHTML(t('optionsImportExport_backupDelete'))}</span>
        </button>`
        : '';
    const sameList =
        others.length > 0
            ? `<ul id="joorney-backup-same-${id}" class="joorney-ie-backup-same-list" hidden>${others.map(sameBackupHTML).join('')}</ul>`
            : '';
    return `<li class="joorney-ie-backup" data-backup-id="${id}">
        <div class="joorney-ie-backup-row">
            <span class="joorney-ie-backup-kind${others.length > 0 ? ' is-folded' : ''}">
                <i class="joorney-icon" data-icon="${(BACKUP_REASONS[head.reason] ?? BACKUP_REASONS.import).icon}" aria-hidden="true"></i>
            </span>
            <div class="joorney-ie-backup-main">
                <div class="joorney-ie-backup-title">${escapeHTML(title)}${
                    outdated
                        ? ` <span class="joorney-chip is-warning">${escapeHTML(t('migration_version', head.configurationVersion))}</span>`
                        : ''
                }</div>
                <div class="joorney-ie-backup-meta"><span>${escapeHTML(meta.join(' · '))}</span>${same}</div>
            </div>
            <div class="joorney-ie-backup-when">${escapeHTML(shortDate(head.at))}<small>${escapeHTML(longDate(head.at))}</small></div>
            <div class="joorney-ie-backup-action">${action}</div>
            <div class="joorney-ie-backup-more">
                <button type="button" class="joorney-icon-btn" data-backup-action="menu" aria-haspopup="menu" aria-expanded="false"
                    aria-controls="joorney-backup-menu-${id}" aria-label="${escapeHTML(t('optionsImportExport_backupMenu', title, shortDate(head.at)))}">
                    <i class="joorney-icon" data-icon="more_vert" aria-hidden="true"></i>
                </button>
                <div id="joorney-backup-menu-${id}" class="joorney-ie-backup-menu" role="menu" hidden>
                    <button type="button" role="menuitem" data-backup-action="download">
                        <i class="joorney-icon" data-icon="cloud_download" aria-hidden="true"></i><span>${escapeHTML(t('optionsImportExport_backupDownload'))}</span>
                    </button>
                    ${deleteItem}
                </div>
            </div>
        </div>
        ${sameList}
    </li>`;
}

// A backup folded under an identical one: only its download, the head restores the same settings
function sameBackupHTML(backup) {
    return `<li data-backup-id="${escapeHTML(backup.id)}">
        <span>${escapeHTML(backupTitle(backup))} · ${escapeHTML(t('optionsImportExport_backupIdentical'))}</span>
        <span class="joorney-ie-backup-when">${escapeHTML(shortDate(backup.at))}</span>
        <button type="button" class="joorney-icon-btn" data-backup-action="download"
            aria-label="${escapeHTML(t('optionsImportExport_backupDownloadOf', shortDate(backup.at)))}">
            <i class="joorney-icon" data-icon="cloud_download" aria-hidden="true"></i>
        </button>
    </li>`;
}

function onBackupClick(e) {
    const button = e.target.closest('button[data-backup-action]');
    const backup = backups.find((b) => b.id === button?.closest('[data-backup-id]').dataset.backupId);
    if (!backup) return;
    const action = button.dataset.backupAction;
    if (action === 'menu') return toggleBackupMenu(button);
    if (action === 'same') return toggleSameBackups(button);
    closeBackupMenu();
    if (action === 'download') downloadBackup(backup);
    else if (action === 'delete') askDelete(backup);
    else askRestore(backup);
}

function onBackupKeydown(e) {
    if (!openMenuButton) return;
    if (e.key === 'Escape') {
        e.preventDefault();
        closeBackupMenu(true);
        return;
    }
    if (e.target.getAttribute('role') !== 'menuitem' || !/^Arrow(Up|Down)$/.test(e.key)) return;
    e.preventDefault();
    const items = [...e.target.closest('[role="menu"]').querySelectorAll('[role="menuitem"]')];
    const step = e.key === 'ArrowDown' ? 1 : -1;
    items[(items.indexOf(e.target) + step + items.length) % items.length].focus();
}

function toggleSameBackups(button) {
    const open = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(open));
    button.querySelector('.joorney-icon').dataset.icon = open ? 'expand_less' : 'expand_more';
    document.getElementById(button.getAttribute('aria-controls')).hidden = !open;
}

function toggleBackupMenu(button) {
    const open = button !== openMenuButton;
    closeBackupMenu();
    if (!open) return;
    closeRestore();
    closeDelete();
    openMenuButton = button;
    button.setAttribute('aria-expanded', 'true');
    const menu = document.getElementById(button.getAttribute('aria-controls'));
    menu.hidden = false;
    menu.querySelector('[role="menuitem"]').focus();
    document.addEventListener('click', closeMenuOnOutsideClick);
}

function closeBackupMenu(focusButton = false) {
    document.removeEventListener('click', closeMenuOnOutsideClick);
    const button = openMenuButton;
    if (!button) return;
    openMenuButton = undefined;
    button.setAttribute('aria-expanded', 'false');
    const menu = document.getElementById(button.getAttribute('aria-controls'));
    if (menu) menu.hidden = true;
    if (focusButton && button.isConnected) button.focus();
}

function closeMenuOnOutsideClick(e) {
    if (openMenuButton && !openMenuButton.parentElement.contains(e.target)) closeBackupMenu();
}

const BACKUP_NOTE_IDS = [
    'joorney-restore-confirm',
    'joorney-delete-confirm',
    'joorney-restore-unchanged',
    'joorney-backup-error',
];

// The confirmations and the error open in the row they are about: under a long list, they would be out of sight
function showUnderRow(element, backupId) {
    const row = document.querySelector(`[data-backup-id="${CSS.escape(backupId)}"]`);
    (row ?? document.getElementById('joorney-backup-dock')).append(element);
    element.hidden = false;
}

// Closed and back in their place before the rows are redrawn, which would remove them
function dockBackupNotes() {
    closeRestore();
    closeDelete();
    hideRowMessages();
    const dock = document.getElementById('joorney-backup-dock');
    for (const id of BACKUP_NOTE_IDS) dock.append(document.getElementById(id));
}
//#endregion

//#region Create backup
function loadBackupCreate() {
    const createButton = document.getElementById('joorney-backup-create');
    const form = document.getElementById('joorney-backup-form');
    const input = document.getElementById('joorney-backup-note');
    const saveButton = document.getElementById('joorney-backup-save');
    const status = document.getElementById('joorney-backup-status');
    status.textContent = '';
    document.getElementById('joorney-backup-hint').textContent = t(
        'optionsImportExport_backupNoteHint',
        SETTINGS_BACKUP_LIMITS.manual
    );
    const closeForm = (focusButton) => {
        form.hidden = true;
        createButton.setAttribute('aria-expanded', 'false');
        input.value = '';
        if (focusButton) createButton.focus();
    };
    closeForm(false);
    createButton.onclick = () => {
        closeBackupMenu();
        closeRestore();
        closeDelete();
        status.textContent = '';
        form.hidden = false;
        createButton.setAttribute('aria-expanded', 'true');
        input.focus();
    };
    document.getElementById('joorney-backup-cancel').onclick = () => closeForm(true);
    form.onkeydown = (e) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            closeForm(true);
        } else if (e.key === 'Enter' && e.target === input) {
            e.preventDefault();
            saveButton.click();
        }
    };
    saveButton.onclick = async () => {
        saveButton.disabled = true;
        try {
            const { duplicateOf } = await backupSettingsNow(input.value);
            closeForm(true);
            if (duplicateOf) {
                status.textContent = t('optionsImportExport_backupDuplicate', formatDate(duplicateOf.at));
            } else {
                status.textContent = t('optionsImportExport_backupSaved');
                await loadBackups();
            }
        } catch (ex) {
            Console.error(ex);
            status.textContent = t('optionsImportExport_error_write');
        } finally {
            saveButton.disabled = false;
        }
    };
}
//#endregion

//#region Delete
function loadDelete() {
    document.getElementById('joorney-delete-confirm-no').onclick = () => {
        const id = pendingDeleteId;
        closeDelete();
        // Delete is in the row's menu, closed by now: back to its button
        document.querySelector(`[data-backup-id="${CSS.escape(id ?? '')}"] [data-backup-action="menu"]`)?.focus();
    };
    document.getElementById('joorney-delete-confirm-yes').onclick = confirmDelete;
}

function askDelete(backup) {
    closeRestore();
    pendingDeleteId = backup.id;
    hideRowMessages();
    showUnderRow(document.getElementById('joorney-delete-confirm'), backup.id);
    document.getElementById('joorney-delete-confirm-no').focus();
}

function closeDelete() {
    pendingDeleteId = undefined;
    document.getElementById('joorney-delete-confirm').hidden = true;
}

async function confirmDelete() {
    const id = pendingDeleteId;
    if (!id) return;
    closeDelete();
    let failed = false;
    try {
        await removeSettingsBackup(id);
    } catch (ex) {
        Console.error(ex);
        failed = true;
    }
    await loadBackups();
    // After the redraw, which closes it: the row is still there
    if (failed) showBackupError(t('optionsImportExport_error_write'), id);
    else document.getElementById('joorney-backup-create').focus();
}
//#endregion

//#region Restore
function loadRestore() {
    document.getElementById('joorney-restore-confirm-no').onclick = () => {
        const id = pendingRestoreId;
        closeRestore();
        document.querySelector(`[data-backup-id="${CSS.escape(id ?? '')}"] [data-backup-action="restore"]`)?.focus();
    };
    document.getElementById('joorney-restore-confirm-yes').onclick = confirmRestore;
}

async function askRestore(backup) {
    closeDelete();
    closeRestore();
    hideRowMessages();
    if (await restoreChangesNothing(backup)) {
        showUnderRow(document.getElementById('joorney-restore-unchanged'), backup.id);
        return;
    }
    pendingRestoreId = backup.id;
    showUnderRow(document.getElementById('joorney-restore-confirm'), backup.id);
    document.getElementById('joorney-restore-confirm-no').focus();
}

function closeRestore() {
    pendingRestoreId = undefined;
    document.getElementById('joorney-restore-confirm').hidden = true;
}

// Errors are left to the confirmation, which reports them
async function restoreChangesNothing(backup) {
    if (summarizeSettings(backup.settings).newer) return false;
    try {
        const prepared = await prepareImport(backup.settings, features);
        return await matchesStoredSettings(prepared.settings);
    } catch (ex) {
        Console.warn(ex);
        return false;
    }
}

function showBackupError(message, backupId) {
    document.getElementById('joorney-backup-error-text').textContent = message;
    showUnderRow(document.getElementById('joorney-backup-error'), backupId);
}

function hideRowMessages() {
    document.getElementById('joorney-restore-unchanged').hidden = true;
    document.getElementById('joorney-backup-error').hidden = true;
}

async function confirmRestore() {
    const backup = backups.find((b) => b.id === pendingRestoreId);
    if (!backup) return;
    const confirmButton = document.getElementById('joorney-restore-confirm-yes');
    confirmButton.disabled = true;
    let unchanged;
    try {
        const summary = summarizeSettings(backup.settings);
        if (summary.newer) throw new SettingsFileError('optionsImportExport_error_newer');
        const prepared = await prepareImport(backup.settings, features);
        ({ unchanged } = await importOptions(prepared.settings, 'restore'));
    } catch (ex) {
        Console.error(ex);
        confirmButton.disabled = false;
        closeRestore();
        const newer = ex instanceof SettingsFileError;
        showBackupError(
            newer
                ? t('optionsImportExport_error_newer', backup.configurationVersion)
                : t('optionsImportExport_error_write'),
            backup.id
        );
        return;
    }
    // Changed to match the backup since the confirmation opened (another page): nothing written, nothing to reload
    if (unchanged) {
        confirmButton.disabled = false;
        closeRestore();
        showUnderRow(document.getElementById('joorney-restore-unchanged'), backup.id);
        document.querySelector(`[data-backup-id="${CSS.escape(backup.id)}"] [data-backup-action="restore"]`)?.focus();
        return;
    }
    window.location.assign(routeURL(PAGE_ID, { restored: '1' }));
}
//#endregion

export const PAGE = {
    id: PAGE_ID,
    tour: undefined,
    labelKey: 'options_menu_importExport',
    path: './pages/importexport/index.html',
    loader: loadPage,
};

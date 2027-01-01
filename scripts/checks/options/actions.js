const MENUS = 'contextOdooMenusContextMenu';
const isMenu = (menus, path, active, favorite) =>
    Object.values(menus).some((menu) => menu.path === path && menu.active === active && menu.favorite === favorite);

// The coordinates of each place tried must not leave the computer (PRIVACY.md)
function countRequests() {
    const counter = { requests: 0 };
    globalThis.fetch = async () => {
        counter.requests++;
        return Response.json({});
    };
    return counter;
}

/**
 * What a user does, and what must be stored after it. Run in the page by chrome.js, one page load each.
 * - page, feature, with: the options page, as in index.js (no page: the one they open on); situation: the popup instead
 * - reducedMotion: the system asks for it; timezone: of the browser, the one of this computer by default
 * - run({ click, type, press, find, expect, expectStored }): throws when something is missing or not saved
 */
export const ACTIONS = [
    {
        name: 'announcement-toggle',
        page: 'home',
        run: async ({ click, expect, expectStored }) => {
            await click('[data-announce="close"]');
            await expect(() => document.getElementById('joorney-announcement').hidden, 'the announcement is hidden');
            await expectStored('journey_announces', (closed) => Object.keys(closed).length === 1, 'local');
            await click('#joorney-announce-toggle');
            await expect(() => !document.getElementById('joorney-announcement').hidden, 'the announcement is back');
            await expectStored('journey_announces', (closed) => Object.keys(closed).length === 0, 'local');
        },
    },
    {
        name: 'home-switch-feature',
        page: 'home',
        run: async ({ click, expectStored }) => {
            await click('[data-feature-id="assignMeTask"] [data-action="switch"]');
            await expectStored(
                'originsFilterOrigins',
                (hosts) => hosts['https://mycompany.odoo.com'].assignMeTask === undefined
            );
        },
    },
    // Settings of the features
    {
        name: 'settings-theme-hours',
        page: 'feature',
        feature: 'themeSwitch',
        run: async ({ click, type, expect, expectStored }) => {
            for (const mode of ['autoDark', 'autoLight', 'system', 'dynamicTime']) {
                await click(`#joorney_theme_switch_mode [data-value="${mode}"]`);
                await expectStored('themeSwitchMode', mode);
            }
            await type('#joorney_theme_switch_dark_start', '21:15');
            await expectStored('themeSwitchDarkStartTime', '21:15');
            await type('#joorney_theme_switch_dark_stop', '06:45');
            await expectStored('themeSwitchDarkStopTime', '06:45');
            await chrome.storage.sync.set({ themeSwitchMode: 'autoDark' });
            const dark = document.querySelector('#joorney_theme_switch_mode [data-value="autoDark"]');
            await expect(() => dark.getAttribute('aria-checked') === 'true', 'a mode chosen in the popup is shown');
        },
    },
    {
        name: 'settings-theme-place',
        page: 'feature',
        feature: 'themeSwitch',
        run: async ({ click, type, expect, expectStored }) => {
            const counter = countRequests();
            await click('#joorney_theme_switch_mode [data-value="dynamicLocation"]');
            await expectStored('themeSwitchMode', 'dynamicLocation');
            await type('#joorney_theme_switch_place', 'Paris');
            await expectStored('themeSwitchLocationLatitude', 48.8566);
            await expectStored('themeSwitchLocationLongitude', 2.3522);
            await type('#joorney_theme_switch_place', '');
            const latitude = document.getElementById('joorney_theme_switch_latitude');
            await expect(() => !latitude.readOnly, 'custom coordinates can be typed');
            await type('#joorney_theme_switch_latitude', '95');
            await expect(() => latitude.getAttribute('aria-invalid') === 'true', '95 is refused');
            await expectStored('themeSwitchLocationLatitude', 48.8566);
            await type('#joorney_theme_switch_latitude', '51,5');
            await expectStored('themeSwitchLocationLatitude', 51.5);
            navigator.geolocation.getCurrentPosition = (done) => done({ coords: { latitude: 40.7, longitude: -74 } });
            await click('#joorney_theme_switch_get_location_button');
            await expectStored('themeSwitchLocationLatitude', 40.7);
            await expectStored('themeSwitchLocationLongitude', -74);
            const day = document.getElementById('joorney_theme_switch_day');
            await expect(() => day.textContent.trim(), 'the text in place of the times');
            const today = new Date();
            await chrome.storage.local.set({
                joorney_sunrise: 524,
                joorney_sunset: 1003,
                joorney_date: `${today.getMonth() + 1}-${today.getDate()}-${today.getFullYear()}`,
                joorney_latitude: 40.7,
                joorney_longitude: -74,
                joorney_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            });
            await expect(() => day.querySelector('.joorney-ts-day'), 'the times an Odoo page asked');
            await expect(() => counter.requests === 0, 'no coordinates sent from the options page');
        },
    },
    {
        name: 'settings-keys',
        page: 'feature',
        feature: 'themeSwitch',
        run: async ({ click, press, expect, expectStored }) => {
            await click('#joorney_theme_switch_mode [data-value="autoDark"]');
            await expectStored('themeSwitchMode', 'autoDark');
            const dark = '#joorney_theme_switch_mode [data-value="autoDark"]';
            await expect(() => press(dark, 'ArrowLeft', { altKey: true }), 'Alt+Left is for the browser');
            await press(dark, 'ArrowLeft');
            await expectStored('themeSwitchMode', (mode) => mode !== 'autoDark');
        },
    },
    {
        name: 'settings-pin-message',
        page: 'feature',
        feature: 'pinMessage',
        run: async ({ click, expectStored }) => {
            await click('[data-setting="pinMessageSelfAuthorEnabled"]');
            await expectStored('pinMessageSelfAuthorEnabled', false);
            await click('[data-setting="pinMessageDefaultShown"]');
            await expectStored('pinMessageDefaultShown', true);
        },
    },
    {
        name: 'settings-loader-choice',
        page: 'feature',
        feature: 'awesomeLoadingSmall',
        run: async ({ click, press, expectStored }) => {
            await click('#joorney_awe_loading_tiles [role="radio"][data-value=""]');
            await expectStored('awesomeLoadingSmallImage', '');
            await press('#joorney_awe_loading_tiles [role="radio"][data-value=""]', 'ArrowLeft');
            await expectStored('awesomeLoadingSmallImage', 'joorney://loader');
        },
    },
    {
        name: 'settings-loader-included',
        page: 'feature',
        feature: 'awesomeLoadingSmall',
        run: async ({ click, expect, expectStored }) => {
            for (const loader of ['joorney://loader-moon', 'joorney://loader-signal']) {
                await click(`#joorney_awe_loading_tiles [role="radio"][data-value="${loader}"]`);
                await expectStored('awesomeLoadingSmallImage', loader);
            }
            await expect(
                () => !document.querySelector('#joorney_awe_loading_tiles [data-action="ask-delete"]'),
                'an included loader has no delete button'
            );
            const previews = ['.is-light', '.is-dark'].map((theme) => `.joorney-loader-theme${theme} > img`);
            const isInPill = (preview) => getComputedStyle(document.querySelector(preview)).borderTopWidth !== '0px';
            await expect(() => previews.every(isInPill), 'the light and dark previews are in the pill');
            await click('[data-setting="awesomeLoadingSmallPillEnabled"]');
            await expectStored('awesomeLoadingSmallPillEnabled', false);
            await expect(() => !previews.some(isInPill), 'the previews are without the pill');
            await expect(() => isInPill('.joorney-loader-odoo'), "Odoo's own loader keeps its pill");
        },
    },
    {
        name: 'settings-loader-changed-elsewhere',
        page: 'feature',
        feature: 'awesomeLoadingSmall',
        run: async ({ click, find, store, sentToTabs, expect, expectStored }) => {
            await find('[data-setting="awesomeLoadingSmallPillEnabled"][aria-checked="true"]');
            await store({ awesomeLoadingSmallImage: 'joorney://loader-moon' });
            await click('[data-setting="awesomeLoadingSmallPillEnabled"]');
            await expectStored('awesomeLoadingSmallPillEnabled', false);
            await expect(
                () => sentToTabs.at(-1)?.awesomeLoadingSmallImage === 'joorney://loader-moon',
                'the pill switch sends the stored loader to the tabs'
            );
            await find('#joorney_awe_loading_tiles [aria-checked="true"][data-value="joorney://loader-moon"]');
        },
    },
    {
        name: 'settings-loader-form',
        page: 'feature',
        feature: 'awesomeLoadingSmall',
        run: async ({ click, press, type, find, expect }) => {
            await click('[data-action="start-add"]');
            await press('#joorney_awe_loading_new_image', 'Escape');
            await expect(() => document.activeElement?.dataset.action === 'start-add', 'the tile takes the focus back');
            await click('[data-action="start-add"]');
            await type('#joorney_awe_loading_new_image', 'https://example.com/a-loader-with-a-long-name.gif');
            await click('[data-action="add"]');
            const topOf = (selector) => document.querySelector(selector).getBoundingClientRect().top;
            const cardTop = topOf('#joorney_awe_loading_add');
            await click('[data-action="start-add"]');
            await expect(() => topOf('#joorney_awe_loading_add') === cardTop, 'the form takes the place of the card');
            const previews = () => document.querySelectorAll('#joorney_awe_loading_add .joorney-loader-theme').length;
            await type('#joorney_awe_loading_new_image', 'https://example.com/other.gif');
            await expect(() => previews() === 2, 'the new image is shown on light and dark before it is added');
            await type('#joorney_awe_loading_new_image', 'http://example.com/no.gif');
            await click('[data-action="add"]');
            await find('#joorney_awe_loading_error');
            await expect(() => previews() === 0, 'an invalid address has no preview');
        },
    },
    {
        name: 'settings-loader-own-image',
        page: 'feature',
        feature: 'awesomeLoadingSmall',
        run: async ({ click, type, find, expectStored }) => {
            const image = 'https://example.com/my-loader.gif';
            await click('[data-action="start-add"]');
            await type('#joorney_awe_loading_new_image', 'http://example.com/no.gif');
            await click('[data-action="add"]');
            await find('#joorney_awe_loading_error');
            await type('#joorney_awe_loading_new_image', image);
            await click('[data-action="add"]');
            await expectStored('awesomeLoadingImages', (images) => images.includes(image) && images.length === 1);
            await expectStored('awesomeLoadingSmallImage', image);
            await click(`[data-action="ask-delete"][data-value="${image}"]`);
            await click(`[data-action="remove"][data-value="${image}"]`);
            await expectStored('awesomeLoadingImages', (images) => images.length === 0);
            await expectStored('awesomeLoadingSmallImage', 'joorney://loader');
        },
    },
    {
        name: 'settings-style',
        page: 'feature',
        feature: 'awesomeStyle',
        run: async ({ click, type, find, expect, expectStored }) => {
            await type('#joorney_awe_style_css', '.o_nav { color: red; }');
            await click('#joorney_awe_style_save');
            await expectStored('awesomeStyleCSS', '.o_nav { color: red; }');
            await type('#joorney_awe_style_css', '.o_nav { color: blue; }');
            const saveKeys = { key: 's', ctrlKey: true, bubbles: true, cancelable: true };
            const field = document.getElementById('joorney_awe_style_css');
            await expect(() => !field.readOnly, 'the field is usable after a save');
            field.dispatchEvent(new KeyboardEvent('keydown', saveKeys));
            await expectStored('awesomeStyleCSS', '.o_nav { color: blue; }');
            await expect(() => !field.readOnly, 'the field is usable after a save');
            await type('#joorney_awe_style_css', 'a'.repeat(9000));
            await click('#joorney_awe_style_save');
            await find('#joorney_awe_style_error');
            await expectStored('awesomeStyleCSS', '.o_nav { color: blue; }');
        },
    },
    {
        name: 'settings-unfocus-switches',
        page: 'feature',
        feature: 'unfocusApp',
        run: async ({ click, expectStored }) => {
            await click('[data-setting="unfocusAppReorderEnabled"]');
            await expectStored('unfocusAppReorderEnabled', true);
            await click('[data-setting="unfocusAppShareEnabled"]');
            await expectStored('unfocusAppShareEnabled', true);
        },
    },
    {
        name: 'settings-unfocus-images',
        page: 'feature',
        feature: 'unfocusApp',
        run: async ({ click, type, find, expect, expectStored }) => {
            const image = 'https://example.com/sky.png';
            for (const [side, key, original] of [
                ['light', 'unfocusAppLightImageURL', 'joorney://superfocus-light'],
                ['dark', 'unfocusAppDarkImageURL', 'joorney://superfocus-dark'],
            ]) {
                const field = `#joorney_unfocus_app_${side}_image`;
                const input = document.querySelector(`${field}_input`);
                const images = `.joorney-unfocus-art.is-${side} .joorney-unfocus-cell > img`;
                const previews = [...document.querySelectorAll(images)];
                const showsDefault = () =>
                    input.value === '' &&
                    previews.length === 2 &&
                    previews.every(({ src }) => src.endsWith(`/superfocus/${side}.svg`));
                await expect(showsDefault, `the ${side} default image, and an empty field`);
                await type(`${field}_input`, image);
                await expectStored(key, image);
                await type(`${field}_input`, 'http://example.com/sky.png');
                await find(`${field}_error`);
                await expectStored(key, image);
                await click(`${field}_reset`);
                await expectStored(key, original);
                await expect(showsDefault, `"Use default" shows the ${side} default image`);
                await type(`${field}_input`, image);
                await click(`${field}_reset`);
                await click(`${field}_undo`);
                await expectStored(key, image);
                await type(`${field}_input`, '');
                await expectStored(key, original);
            }
        },
    },
    {
        name: 'settings-unfocus-apps',
        page: 'feature',
        feature: 'unfocusApp',
        run: async ({ click, press, expect, expectStored }) => {
            const host = 'https://mycompany.odoo.com';
            const inHost = (selector) => `#joorney_unfocus_app_hosts [data-origin="${host}"] ${selector}`;
            await click(inHost('[aria-expanded="false"]'));
            await click(inHost('[data-app="fleet.menu_root"] [data-state="2"]'));
            await expectStored('unfocusAppOrigins', (hosts) => hosts[host]['fleet.menu_root'] === 2);
            const crm = inHost('[data-app="crm.crm_menu_root"] [data-state="2"]');
            await expect(() => press(crm, 'ArrowLeft', { altKey: true }), 'Alt+Left is for the browser');
            await press(crm, 'ArrowRight');
            await expectStored('unfocusAppOrigins', (hosts) => hosts[host]['crm.crm_menu_root'] === 0);
            await click(inHost('[data-app="crm.crm_menu_root"] [data-state="1"]'));
            await expectStored('unfocusAppOrigins', (hosts) => !('crm.crm_menu_root' in hosts[host]));
            await click(inHost('[data-action="undo"]'));
            await expectStored('unfocusAppOrigins', (hosts) => hosts[host]['crm.crm_menu_root'] === 0);
            await click(inHost('[data-action="forget"]'));
            await click(inHost('[data-action="cancel"]'));
            await click(inHost('[data-action="forget"]'));
            await click(inHost('.joorney-ask [data-action="forget"]'));
            await expectStored('unfocusAppOrigins', (hosts) => Object.keys(hosts).join() === 'http://localhost:8069');
        },
    },
    {
        name: 'settings-menus-add',
        page: 'feature',
        feature: 'contextOdooMenus',
        run: async ({ click, type, press, find, expectStored }) => {
            await type('#joorney_contextOdooMenus_new_path', 'Technical/Actions/Actions');
            await click('#joorney_contextOdooMenus_new_save');
            await find('#joorney_contextOdooMenus_new_error');
            await expectStored(MENUS, (menus) => Object.keys(menus).length === 8);
            await type('#joorney_contextOdooMenus_new_path', 'Sales/Orders/Quotations');
            await click('#joorney_contextOdooMenus_new_save');
            await expectStored(MENUS, (menus) => isMenu(menus, 'Sales/Orders/Quotations', true, false));
            await type('#joorney_contextOdooMenus_new_path', 'Lunch / My Lunch');
            await press('#joorney_contextOdooMenus_new_path', 'Enter');
            await expectStored(MENUS, (menus) => isMenu(menus, 'Lunch / My Lunch', true, false));
        },
    },
    {
        name: 'settings-menus-star-and-move',
        page: 'feature',
        feature: 'contextOdooMenus',
        run: async ({ click, press, find, expect, expectStored }) => {
            const paths = ['Settings/General Settings', 'Technical/User Interface/Views', 'Users & Companies/Users'];
            const isOrder = (order) => (menus) =>
                Object.values(menus)
                    .filter(({ favorite }) => favorite)
                    .sort((a, b) => a.order - b.order)
                    .map(({ path }) => paths.indexOf(path))
                    .join('') === order;
            const inRow = (id, action) => `[data-action="${action}"][data-id="${id}"]`;
            // Drawn again once saved: the next click is on the new row, like the one of a user
            await click(inRow('default_settings', 'favorite'));
            await find(inRow('default_settings', 'grip'));
            await click(inRow('default_technical_views', 'favorite'));
            await find(inRow('default_technical_views', 'grip'));
            await click(inRow('default_users', 'menu'));
            await click(inRow('default_users', 'move'));
            await find(inRow('default_users', 'grip'));
            await expectStored(MENUS, isOrder('012'));
            await press(inRow('default_users', 'grip'), 'ArrowUp');
            await expect(() => document.activeElement.dataset.action === 'grip', 'the focus stays on the grip');
            await expectStored(MENUS, isOrder('021'));
            const dataTransfer = new DataTransfer();
            const drag = async (type, id) =>
                (await find(`[data-id="${id}"][draggable="true"]`)).dispatchEvent(
                    new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true })
                );
            await drag('dragstart', 'default_technical_views');
            await drag('dragover', 'default_settings');
            await drag('drop', 'default_settings');
            await expectStored(MENUS, isOrder('102'));
            await click(inRow('default_users', 'favorite'));
            await expectStored(MENUS, isOrder('10'));
        },
    },
    {
        name: 'settings-menus-off-edit-delete',
        page: 'feature',
        feature: 'contextOdooMenus',
        run: async ({ click, type, press, find, expectStored }) => {
            await click('[data-action="toggle"][data-id="default_settings"]');
            await find('[data-action="toggle"][data-id="default_settings"][aria-checked="false"]');
            await expectStored(MENUS, (menus) => isMenu(menus, 'Settings/General Settings', false, false));
            await click('[data-action="menu"][data-id="default_users"]');
            await click('[data-action="edit"][data-id="default_users"]');
            await type('#joorney_contextOdooMenus_edit_path', 'Users & Companies/Groups');
            await click('[data-action="save-edit"][data-id="default_users"]');
            await find('[data-action="menu"][data-id="default_users"]');
            await expectStored(MENUS, (menus) => menus.default_users.path === 'Users & Companies/Groups');
            await click('[data-action="menu"][data-id="default_users"]');
            await click('[data-action="edit"][data-id="default_users"]');
            await type('#joorney_contextOdooMenus_edit_path', 'Users & Companies/Companies');
            await press('#joorney_contextOdooMenus_edit_path', 'Enter');
            await find('[data-action="menu"][data-id="default_users"]');
            await expectStored(MENUS, (menus) => menus.default_users.path === 'Users & Companies/Companies');
            await click('[data-action="menu"][data-id="default_users"]');
            await click('[data-action="delete"][data-id="default_users"]');
            await click('[data-action="confirm-delete"][data-id="default_users"]');
            await expectStored(MENUS, (menus) => !menus.default_users && Object.keys(menus).length === 7);
            await click('[data-action="delete-all"]');
            await click('[data-action="confirm-delete-all"]');
            await expectStored(MENUS, {});
            await click('[data-action="add-defaults"]');
            await expectStored(MENUS, (menus) => Object.keys(menus).length === 8);
        },
    },

    // Popup
    {
        name: 'popup-switch-feature',
        situation: 'ok',
        run: async ({ click, find, expectStored }) => {
            const section = await find('[data-category="productivity"]');
            if (section.getAttribute('aria-expanded') === 'false') section.click();
            await click('[data-feature-id="assignMeTask"] [data-action="switch"]');
            await expectStored(
                'originsFilterOrigins',
                (hosts) => hosts['https://mycompany.odoo.com'].assignMeTask === undefined
            );
        },
    },
    {
        name: 'popup-switch-nested',
        situation: 'ok',
        run: async ({ click, find, expectStored }) => {
            const section = await find('[data-category="ui"]');
            if (section.getAttribute('aria-expanded') === 'false') section.click();
            await click('[data-action="settings"][data-feature="unfocusApp"]');
            const option = await find('[data-setting="unfocusAppShareEnabled"]');
            const next = option.getAttribute('aria-checked') !== 'true';
            option.click();
            await expectStored('unfocusAppShareEnabled', next);
        },
    },
    {
        name: 'popup-theme-mode',
        situation: 'ok',
        run: async ({ click, find, type, expectStored }) => {
            // Theme Switch stops before 19.0: it is listed with the features not for this page
            const section = await find('[data-category="_unsupported"]');
            if (section.getAttribute('aria-expanded') === 'false') section.click();
            await click('[data-action="settings"][data-feature="themeSwitch"]');
            await type('#joorney_theme_switch_mode_switcher', 'dynamicLocation');
            await expectStored('themeSwitchMode', 'dynamicLocation');
            await find('#joorney_theme_switch_place_switcher');
        },
    },
    {
        name: 'popup-loader',
        situation: 'ok',
        run: async ({ click, find, type, expectStored }) => {
            const section = await find('[data-category="ui"]');
            if (section.getAttribute('aria-expanded') === 'false') section.click();
            await click('[data-action="settings"][data-feature="awesomeLoadingSmall"]');
            const list = await find('#joorney_popup_awesomeLoadingSmallImage');
            const { value } = list.options[1];
            await type('#joorney_popup_awesomeLoadingSmallImage', value);
            await expectStored('awesomeLoadingSmallImage', value);
        },
    },
    {
        name: 'popup-power',
        situation: 'ok',
        run: async ({ click, expectStored }) => {
            // The popup closes itself: the check still needs its page
            window.close = () => {};
            await click('#joorney-popup-power');
            await expectStored('offs', ['https://mycompany.odoo.com'], 'local');
        },
    },
    // Settings
    {
        name: 'settings-language',
        page: 'configuration',
        run: async ({ click, expectStored }) => {
            // The choice reloads the page, under the feet of the check
            window.navigation.addEventListener('navigate', (event) => event.preventDefault());
            await click('#joorney_language_card [data-value="static"]');
            await expectStored('languageMode', 'static');
        },
    },
    {
        name: 'settings-advanced-view',
        page: 'configuration',
        run: async ({ click, expectStored }) => {
            await click('#joorney_advanced_host_view');
            await expectStored('optionsAdvancedHostView', true);
        },
    },
    {
        name: 'settings-enable-site',
        page: 'configuration',
        run: async ({ click, find, expect, expectStored }) => {
            await chrome.storage.local.set({ offs: ['https://crm.example.com'] });
            // The list is read when the page opens
            document.getElementById('page-home').click();
            await find('#joorney-home');
            document.getElementById('page-configuration').click();
            await click('#joorney_disabledsites_list button');
            await expectStored('offs', [], 'local');
            await expect(() => !document.getElementById('joorney_disabledsites_empty').hidden, 'no site left');
        },
    },
    // Notifications
    {
        name: 'notifications-display',
        page: 'toast',
        run: async ({ click, expectStored }) => {
            await click('#joorney-toast-mode-large');
            await expectStored('toastMode', 'large-ui');
        },
    },
    {
        name: 'notifications-type',
        page: 'toast',
        run: async ({ click, expectStored }) => {
            await click('#joorney-toast-mode-success');
            await expectStored('toastType', (types) => JSON.parse(types).success === true);
        },
    },
    // Import & export
    {
        name: 'backup-create',
        page: 'importexport',
        run: async ({ click, type, find, expectStored }) => {
            await click('#joorney-backup-create');
            await type('#joorney-backup-note', 'check');
            await click('#joorney-backup-save');
            await expectStored('settingsBackups', (backups) => backups?.[0]?.note === 'check', 'local');
            await find('[data-backup-id] .joorney-ie-backup-title');
        },
    },
    // Tours
    {
        name: 'checklist-opens-once',
        page: 'importexport',
        with: 'tours',
        run: async ({ click, expect, expectStored }) => {
            const isOpen = () => document.getElementById('joorney_checklist').checkVisibility();
            if (isOpen()) throw new Error('the checklist covers a page without a tour');
            await click('#page-home');
            await expect(isOpen, 'the checklist opens on the first page with a tour');
            await expectStored('checklist_opened', true, 'local');
            await click('#joorney_checklist_hide_btn');
            await click('#page-features');
            await expect(
                () => document.querySelector('.joorney-cl-steps[data-tour="tour_features"][data-interactive]'),
                'the tour of the page is loaded'
            );
            // Time for it to open, which it must not do
            await new Promise((resolve) => setTimeout(resolve, 300));
            if (isOpen()) throw new Error('the checklist is back after it was hidden');
            await expect(
                () => document.querySelector('#joorney_checklist_show_btn.has-progress'),
                'its button still tells that tours remain'
            );
        },
    },
    {
        name: 'options-open-on-home',
        with: 'tours,homeTourDone,announcementClosed',
        run: async ({ find }) => {
            await find('#joorney-home');
        },
    },
    {
        name: 'tour-tick-step',
        page: 'configuration',
        with: 'tours',
        run: async ({ click, expect, expectStored }) => {
            await click('#joorney_checklist_show_btn');
            await click('.joorney-cl-tour[data-tour="tour_versions"] [data-action="start"]');
            await click('.joorney-guide [data-action="next"]');
            // The walk unlocks the steps it reaches: the third one is read-only
            await click('.joorney-guide [data-action="next"]');
            await click('.joorney-guide [data-action="next"]');
            await click('.joorney-guide [data-action="skip"]');
            await expect(() => !document.getElementById('joorney-guide'), 'the walk is closed');
            await click('.joorney-cl-tour[data-tour="tour_versions"] [data-action="toggle"]');
            await click('#step_versions_checkCompatibility [data-action="mark"]');
            await expectStored('step_versions_checkCompatibility', true, 'local');
        },
    },
    {
        name: 'tour-restart',
        page: 'version',
        run: async ({ click, expect, expectStored }) => {
            const step = () => document.querySelector('#joorney-guide [data-role="title"]')?.textContent;
            await click('#joorney_checklist_show_btn');
            await click('[data-tour="tour_versions"] [data-action="toggle"]');
            await click('[data-tour="tour_versions"] [data-action="restart"]');
            await expect(step, 'the walk starts again');
            const first = step();
            for (const time of ['once', 'twice']) {
                for (let i = 0; i < 4; i++) await click('#joorney-guide [data-action="next"]');
                await expectStored('tour_versions', true, 'local');
                await expect(() => !step(), 'the walk is over');
                await click('[data-tour="tour_versions"] [data-action="start"]');
                await expect(() => step() === first, `a tour finished ${time} is replayed from its first step`);
            }
        },
    },
    {
        name: 'tour-where-by-hand',
        page: 'feature',
        feature: 'themeSwitch',
        with: 'tours',
        run: async ({ click, expectStored }) => {
            await chrome.storage.sync.set({ themeSwitchEnabled: false });
            await click('.joorney-cl-tour[data-tour="tour_preferences"] [data-action="toggle"]');
            await click('#joorney-feature [data-action="mode"]');
            await click('#step_feature_settings [data-action="mark"]');
            await click('#step_feature_where [data-action="mark"]');
            await expectStored('step_feature_where', true, 'local');
        },
    },
    // Feature page: default, hosts, Ambient
    {
        name: 'feature-anchor-pattern',
        page: 'feature',
        feature: 'themeSwitch',
        tab: 'hosts',
        run: async ({ click, type, find, expect }) => {
            await click('#joorney-feature [data-action="add-open"]');
            await type('#joorney-feature-new-host', 'regex://foo');
            await click('#joorney-feature [data-action="anchor-regex"]');
            const field = await find('#joorney-feature-new-host');
            await expect(() => field.value === 'regex://^(?:foo)$', 'the pattern is complete');
            const hint = document.querySelector('#joorney-feature [data-role="regex-hint"]');
            await expect(() => !hint.checkVisibility(), 'the warning is gone');
        },
    },
    {
        name: 'feature-switch-host',
        page: 'feature',
        feature: 'themeSwitch',
        run: async ({ click, expect, expectStored }) => {
            await click('#joorney-feature [data-tab="hosts"]');
            await expect(() => location.search.includes('tab=hosts'), 'the tab is in the address');
            await click('#joorney-feature [data-action="host"][data-host="http://localhost:8069"]');
            await expectStored('originsFilterOrigins', (hosts) => hosts['http://localhost:8069'].themeSwitch === true);
        },
    },
    {
        name: 'feature-default-and-add-host',
        page: 'feature',
        feature: 'themeSwitch',
        tab: 'hosts',
        run: async ({ click, type, expect, expectStored }) => {
            await click('#joorney-feature [data-action="mode"]');
            await click('.joorney-mode-menu [data-state="everywhere"]');
            await expectStored('themeSwitchWhitelistMode', false);
            await expect(() => document.querySelector('#joorney-feature .joorney-mode-btn.is-everywhere'), 'redrawn');
            // On by default: the new host lists nothing and is saved all the same
            await click('#joorney-feature [data-action="add-open"]');
            await type('#joorney-feature-new-host', 'https://new.odoo.com');
            await click('#joorney-feature-add');
            await expectStored(
                'originsFilterOrigins',
                (hosts) => JSON.stringify(hosts['https://new.odoo.com']) === '{}'
            );
        },
    },
    {
        name: 'feature-ambient-modes',
        page: 'feature',
        feature: 'ambient',
        run: async ({ click, type, expect, expectStored }) => {
            const all = document.getElementById('joorney-ambient-all');
            await expect(() => all.value === 'once', 'once a day by default');
            await expect(() => !document.querySelector('[data-ambient-id="new-year-evt"]'), 'no countdown setting');
            const events = document.querySelector('[data-ambient-category-id="event"] .joorney-disclosure small');
            await expect(() => events.textContent.startsWith('1 of 1 on'), 'the countdown is not counted');
            await click('[data-ambient-category-id="yearly"] .joorney-disclosure');
            await type('[data-ambient-id="halloween-yly"] select', 'off');
            await expectStored('ambientStatus', (status) => status?.['halloween-yly'] === false);
            await expect(() => all.value === '' && all.selectedOptions[0].text === 'Mixed', 'mixed modes');
            const count = document.querySelector('[data-ambient-category-id="yearly"] .joorney-disclosure small');
            await expect(() => count.textContent.startsWith('3 of 4 on'), 'a disabled effect is not counted');
            await type('#joorney-ambient-all', 'still');
            await expectStored(
                'ambientStatus',
                (status) => status?.['halloween-yly'] === 'still' && status['odoo-birthday-evt'] === 'still'
            );
            await expectStored('ambientStatus', (status) => !('winter-ssn' in status));
            await expect(() => all.value === 'still', 'the same mode for all');
            await type('#joorney-ambient-all', 'off');
            await expectStored('ambientStatus', (status) => status?.['new-year-evt'] === false);
            await expect(() => document.getElementById('joorney-ambient-reduced').hidden, 'motion is allowed');
        },
    },
    {
        name: 'feature-ambient-reduced-motion',
        page: 'feature',
        feature: 'ambient',
        reducedMotion: true,
        run: async ({ click, type, expect, expectStored }) => {
            await click('[data-ambient-category-id="yearly"] .joorney-disclosure');
            const select = document.querySelector('[data-ambient-id="halloween-yly"] select');
            await expect(() => select.value === 'still', 'the default is displayed as its still design');
            await expect(
                () => [...select.options].filter(({ disabled }) => disabled).length === 2,
                'the two modes with a show are not available'
            );
            await expect(() => !document.getElementById('joorney-ambient-reduced').hidden, 'the reason is given');
            await click('[data-ambient-id="halloween-yly"] .joorney-play-ambient');
            const canvas = document.getElementById('previewAmbient');
            await expect(() => {
                const { width, height } = canvas;
                const { data } = canvas.getContext('2d').getImageData(0, 0, width, height);
                const top = data.length / 2;
                return !data.subarray(0, top).some(Boolean) && data.subarray(top).some(Boolean);
            }, 'the preview is the still design, at the bottom');
            await click('#joorney-ambient-stop');
            await expect(() => document.getElementById('joorney-ambient-stage').hidden, 'the preview is closed');
            await type('[data-ambient-id="aprilfool-yly"] select', 'off');
            await expectStored(
                'ambientStatus',
                (status) => status?.['aprilfool-yly'] === false && !('halloween-yly' in status)
            );
        },
    },
    {
        name: 'feature-ambient-still-preview',
        page: 'feature',
        feature: 'ambient',
        run: async ({ click, type, expect }) => {
            const canvas = document.getElementById('previewAmbient');
            const stage = document.getElementById('joorney-ambient-stage');
            const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
            const isMoving = async () => {
                const before = canvas.toDataURL();
                await pause(300);
                return canvas.toDataURL() !== before;
            };
            const isDrawn = () => {
                const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
                return data.some(Boolean);
            };
            await click('[data-ambient-category-id="yearly"] .joorney-disclosure');
            await type('[data-ambient-id="halloween-yly"] select', 'still');
            await click('[data-ambient-id="halloween-yly"] .joorney-play-ambient');
            await expect(async () => isDrawn() && !(await isMoving()), 'still only: the preview does not move');
            await pause(1500);
            await expect(() => stage.hidden, 'and closes without the time of the show');
            await type('[data-ambient-id="halloween-yly"] select', 'every');
            await click('[data-ambient-id="halloween-yly"] .joorney-play-ambient');
            await expect(async () => isDrawn() && (await isMoving()), 'every time: the preview is the show');
            await click('#joorney-ambient-stop');
        },
    },
    {
        name: 'feature-ambient-scenes',
        page: 'feature',
        feature: 'ambient',
        run: ({ findFestiveProblems }) => {
            const problems = findFestiveProblems();
            if (problems.length) throw new Error(problems.join('\n'));
        },
    },
    {
        name: 'feature-ambient-home-menu',
        page: 'feature',
        feature: 'ambient',
        run: async ({ findHomeMenuProblems }) => {
            const problems = await findHomeMenuProblems();
            if (problems.length) throw new Error(problems.join('\n'));
        },
    },
    {
        name: 'feature-ambient-divider',
        page: 'feature',
        feature: 'ambient',
        run: async ({ click, type, expect }) => {
            await click('[data-ambient-category-id="season"] .joorney-disclosure');
            await click('[data-ambient-id="winter-ssn"] .joorney-play-ambient');
            const compare = document.getElementById('joorney-ambient-compare');
            const light = compare.querySelector('.is-light');
            const divider = compare.querySelector('.joorney-amb-divider');
            const isAt = (share) => {
                const { left, width } = compare.getBoundingClientRect();
                const line = divider.getBoundingClientRect();
                return Math.abs(line.left + line.width / 2 - left - width * share) < 1;
            };
            await expect(() => isAt(0.5), 'the divider starts in the middle');
            await type('#joorney-ambient-compare input', '20');
            await expect(() => isAt(0.2), 'the divider follows the slider');
            await expect(() => getComputedStyle(light).clipPath.includes('80%'), 'the light screenshot too');
            await click('#joorney-ambient-stop');
            await expect(() => document.getElementById('joorney-ambient-stage').hidden, 'the preview is closed');
            await click('[data-ambient-id="winter-ssn"] .joorney-play-ambient');
            await expect(() => isAt(0.5), 'the divider is back in the middle');
            await click('#joorney-ambient-stop');
        },
    },
    {
        name: 'credits-licenses',
        page: 'home',
        run: async ({ click, expect }) => {
            await click('.joorney-footer #page-credits');
            await expect(() => document.querySelectorAll('#joorney-credits details').length === 3, 'three licenses');
            await expect(
                () => document.getElementById('page-credits').getAttribute('aria-current') === 'page',
                'the footer marks the page'
            );
            for (const [file, notice] of [
                ['lib/canvas-confetti/LICENSE', 'Copyright (c) 2020, Kiril Vatev'],
                ['lib/json-formatter/LICENSE', 'Copyright (c) 2023, Callum Locke'],
                ['assets/icons/LICENSE', 'Apache License'],
            ]) {
                await click(`[data-license="${file}"] .joorney-fcard-side`);
                await expect(
                    () => document.querySelector(`[data-license="${file}"] pre`).textContent.includes(notice),
                    `the text of ${file}`
                );
            }
        },
    },
    {
        name: 'feature-ambient-preview-again',
        page: 'feature',
        feature: 'ambient',
        run: async ({ click, expect }) => {
            const canvas = document.getElementById('previewAmbient');
            const preview = async (category, id) => {
                const fold = document.querySelector(`[data-ambient-category-id="${category}"] .joorney-disclosure`);
                if (fold.getAttribute('aria-expanded') !== 'true') fold.click();
                await click(`[data-ambient-id="${id}"] .joorney-play-ambient`);
            };
            const stop = async () => {
                await click('#joorney-ambient-stop');
                await expect(() => document.getElementById('joorney-ambient-stage').hidden, 'the preview is closed');
            };
            // On a sharp screen, the canvas of a festive ambient has more pixels than the one of a season
            Object.defineProperty(globalThis, 'devicePixelRatio', { value: 2 });
            const density = () => canvas.width / canvas.getBoundingClientRect().width;
            await preview('season', 'winter-ssn');
            await expect(() => density() === 1, 'the snow has its size');
            await stop();
            await preview('yearly', 'halloween-yly');
            await expect(() => density() === 2, 'the lanterns have theirs');
            await stop();
            await expect(() => {
                const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
                return !data.some(Boolean);
            }, 'nothing is left of the lanterns');
            await preview('season', 'winter-ssn');
            await expect(() => density() === 1, 'the snow has its size again');
            await expect(() => canvas.getContext('2d').getTransform().isIdentity, 'and its scale');
            await stop();
        },
    },
    {
        name: 'feature-ambient-birthday',
        page: 'feature',
        feature: 'ambient',
        timezone: 'Pacific/Auckland',
        run: async ({ expect, ambientManager }) => {
            const year = new Date().getFullYear();
            for (const [time, isBirthday] of [
                ['05-14T23:59', false],
                ['05-15T00:01', true],
                ['05-15T23:59', true],
                ['05-16T00:01', false],
            ]) {
                const { id } = await ambientManager.getAmbientForDate(new Date(`${year}-${time}`));
                await expect(() => (id === 'odoo-birthday-evt') === isBirthday, `the birthday of Odoo on ${time}`);
            }
        },
    },
    {
        name: 'feature-ambient-event-over',
        page: 'feature',
        feature: 'ambient',
        run: async ({ ambientManager, expectStored }) => {
            const inDays = (days) =>
                new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 19).replace('T', ' ');
            const event = (id, from) => ({
                id,
                display_name: `Event ${id}`,
                date_begin: inDays(from),
                date_end: inDays(from + 1),
            });
            globalThis.fetch = async () => Response.json({ result: [event(1, -5), event(2, 5), event(3, 15)] });
            await ambientManager.constructor.computeEvents();
            const hasNext = (dates) => dates['future-odoo-experience-cpt']?.name === 'Event 2';
            await expectStored('ambient_dates', hasNext, 'local');
        },
    },
    {
        name: 'feature-ambient-event-cache',
        page: 'feature',
        feature: 'ambient',
        run: async ({ ambientManager, cache, checkHostsExpiration, expect, expectStored }) => {
            const realNow = Date.now.bind(Date);
            let requests = 0;
            globalThis.fetch = async () => {
                requests++;
                return Response.json({ result: [] });
            };
            await cache(60 * 24 * 60, async () => 'answer', 'otherCall');
            await ambientManager.constructor.computeEvents();
            const first = requests;
            await expect(() => first > 0, 'the events are requested');
            for (const [hours, expected, message] of [
                [13, first, 'kept after 13 hours'],
                [29 * 24, first, 'kept after 29 days'],
                [31 * 24, 2 * first, 'requested again after 31 days'],
            ]) {
                Date.now = () => realNow() + hours * 3_600_000;
                await checkHostsExpiration();
                const hasOther = (hosts) => Object.values(hosts).some((calls) => calls.otherCall);
                await expectStored('joorneyLocalCacheCall', (hosts) => !hasOther(hosts), 'local');
                await ambientManager.constructor.computeEvents();
                await expect(() => requests === expected, message);
            }
        },
    },
    {
        name: 'feature-ambient-event-title',
        page: 'feature',
        feature: 'ambient',
        run: async ({ click, find, expect }) => {
            await click('[data-ambient-category-id="compute"] .joorney-disclosure');
            const row = await find('[data-ambient-id="future-odoo-experience-cpt"]');
            await expect(() => row.dataset.ambientName === 'Odoo Experience on Tour', 'our name');
            const help = row.querySelector('.joorney-opt-help');
            await expect(() => help.textContent.startsWith('Odoo Experience Somewhere, 08/2'), 'the title of odoo.com');
            await expect(() => !row.title, 'no raw data over the row');
        },
    },
    {
        name: 'feature-ambient-raw-data',
        page: 'feature',
        feature: 'ambient',
        with: 'dev',
        run: async ({ click, find, expect }) => {
            await click('[data-ambient-category-id="compute"] .joorney-disclosure');
            const row = await find('[data-ambient-id="future-odoo-experience-cpt"]');
            await expect(() => JSON.parse(row.title).id === row.dataset.ambientId, 'its raw data in developer mode');
        },
    },
    {
        name: 'feature-ambient-countdown-setting',
        page: 'feature',
        feature: 'ambient',
        with: 'dev',
        run: async ({ click, type, expect, expectStored }) => {
            await click('[data-ambient-category-id="event"] .joorney-disclosure');
            const select = document.querySelector('[data-ambient-id="new-year-evt"] select');
            const all = document.getElementById('joorney-ambient-all');
            const modes = [...select.options].map(({ value }) => value);
            await expect(() => modes.join() === 'every,still,off', 'the countdown is not limited to once a day');
            await expect(() => select.value === 'every' && all.value === 'once', 'its default is not a mixed mode');
            await type('[data-ambient-id="new-year-evt"] select', 'off');
            await expectStored('ambientStatus', (status) => status?.['new-year-evt'] === false);
            await expect(() => all.value === '', 'mixed modes');
            await type('#joorney-ambient-all', 'once');
            await expectStored('ambientStatus', (status) => status?.['halloween-yly'] === 'once');
            await expect(() => select.value === 'every' && all.value === 'once', 'once a day for all the others');
            await type('#joorney-ambient-all', 'every');
            await expect(() => select.value === 'every' && all.value === 'every', 'every time for all');
        },
    },
    {
        name: 'feature-ambient-seasons',
        page: 'feature',
        feature: 'ambient',
        run: async ({ click, type, expect, expectStored }) => {
            const group = document.querySelector('[data-ambient-category-id="season"]');
            const switches = [...group.querySelectorAll('[role="switch"]')];
            const isOff = (toggle) => toggle.getAttribute('aria-checked') === 'false';
            const folds = [...document.querySelectorAll('#joorney-ambient-list .joorney-disclosure')];
            await expect(() => folds.every((fold) => fold.ariaExpanded === 'false'), 'every group starts folded');
            for (const fold of folds) fold.click();
            // Folded, their rows are not in the check of the page
            await expect(() => globalThis.joorneyCheck.findOverflows().length === 0, 'no text out of its row');
            await expect(() => switches.length === 4 && switches.every(isOff), 'the seasons are off by default');
            await click('[data-ambient-id="spring-ssn"] [role="switch"]');
            await expectStored('ambientStatus', (status) => status?.['spring-ssn'] === true);
            const winter = group.querySelector('[data-ambient-id="winter-ssn"] .joorney-opt-help');
            await expect(() => winter.textContent.startsWith('December - February'), 'the northern winter');
            await type('#joorney-ambient-hemisphere', 'south');
            await expectStored('ambientHemisphere', 'south');
            await expect(() => winter.textContent.startsWith('June - August'), 'the southern winter');
            const yearly = document.getElementById('joorney-amb-body-yearly');
            await expect(() => !yearly.hidden, 'the group opened before stays open');
        },
    },
    {
        name: 'feature-ambient-snow',
        page: 'feature',
        feature: 'ambient',
        run: async ({ click, press, expect, expectStored }) => {
            const isChosen = (design) =>
                document.querySelector(`#joorney-ambient-snow [data-value="${design}"]`).ariaChecked === 'true';
            await expect(() => isChosen('globe'), 'the snow globe is the default');
            await press('#joorney-ambient-snow [data-value="globe"]', 'ArrowRight');
            await expectStored('ambientSnow', 'ball');
            await expect(() => {
                const icon = document.querySelector('#joorney-ambient-snow [data-value="ball"] .o_app_icon');
                return getComputedStyle(icon).clipPath.startsWith('circle(');
            }, 'the app icons are round in their globe');
            await click('#joorney-ambient-snow [data-value="cap"]');
            await expectStored('ambientSnow', 'cap');
            await press('#joorney-ambient-snow [data-value="cap"]', 'ArrowRight');
            await expectStored('ambientSnow', 'frost');
            await click('[data-ambient-category-id="season"] .ambient-category-none-toggle');
            await expectStored('ambientStatus', (status) => status?.['winter-ssn'] === false);
            await expect(() => isChosen('frost'), 'the snow does not follow the switches of the seasons');
            const designs = [...document.querySelectorAll('#joorney-ambient-snow [role="radio"]')];
            await click('#joorney-ambient-snow-switch');
            await expectStored('ambientSnowEnabled', false);
            await expect(
                () => designs.every(({ disabled }) => disabled) && isChosen('frost'),
                'the designs are disabled, not hidden, while the snow is off'
            );
            await click('#joorney-ambient-snow-switch');
            await expectStored('ambientSnowEnabled', true);
            await expect(
                () => !designs.some(({ disabled }) => disabled) && isChosen('frost'),
                'the design is remembered'
            );
        },
    },
    // Versions
    {
        name: 'version-switch-off-and-on',
        page: 'version',
        run: async ({ click, expectStored }) => {
            await click('#joorney_20_0_version');
            await expectStored('supportedVersions', (versions) => !versions.includes('20.0'));
            await click('#joorney_20_0_version');
            await expectStored('supportedVersions', (versions) => versions.includes('20.0'));
        },
    },
    {
        name: 'version-hover-column',
        page: 'version',
        run: async ({ find, expect }) => {
            const cell = await find('tbody [data-col="18.0"]');
            cell.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
            const head = await find('thead [data-col="18.0"]');
            const color = (element) => getComputedStyle(element).backgroundColor;
            await expect(() => color(head) === color(cell), 'the version of the column is highlighted too');
            const other = await find('thead [data-col="17.0"]');
            await expect(() => color(other) !== color(cell), 'and no other one');
        },
    },
    {
        name: 'version-switch-development',
        page: 'version',
        with: 'dev',
        run: async ({ click, expectStored }) => {
            await click('#joorney_20_1_version');
            await expectStored('supportedDevVersions', (versions) => versions.includes('20.1'));
        },
    },
    // Developers
    {
        name: 'technical-flag',
        page: 'technical',
        run: async ({ click, expectStored }) => {
            await click('#joorney_experimentalSimulatedUI');
            await expectStored('useSimulatedUI', true);
        },
    },
    {
        name: 'technical-storage-tabs',
        page: 'technical',
        run: async ({ click, press, expect }) => {
            await expect(
                () => press('#joorney-tech-tab-sync', 'ArrowLeft', { altKey: true }),
                'Alt+Left is for the browser'
            );
            await click('#joorney-tech-tab-onboarding');
            await click('#joorney-onboarding-progression .expander[aria-expanded="true"]');
            await expect(
                () => document.querySelector('#joorney-onboarding-progression .expander[aria-expanded="false"]'),
                'the tree folds'
            );
            await click('#joorney-tech-tab-local');
            await click('.joorney-tech-all');
            await expect(() => document.querySelectorAll('.joorney-tech-sections li').length > 6, 'all the sections');
        },
    },
    {
        name: 'technical-add-and-remove-fallback',
        page: 'technical',
        run: async ({ click, type, expectStored }) => {
            const origin = 'https://new.odoo.com';
            await type('#joorney_window_action_fallback_new_origin', origin);
            await type('#joorney_window_action_fallback_new_action_path', 'all-tasks');
            await type('#joorney_window_action_fallback_new_action_model', 'project.task');
            await click('#joorney_window_action_fallback_new_path_save');
            await expectStored('windowActionFallbacks', (hosts) => hosts[origin]?.['all-tasks'] === 'project.task');
            await click(`.joorney-tech-delete[data-removal="${origin}|all-tasks"]`);
            await click('.joorney-tech-ask .joorney-tech-yes');
            await expectStored('windowActionFallbacks', (hosts) => !hosts[origin]);
        },
    },
    // Home
    {
        name: 'home-add-remove-host',
        page: 'home',
        run: async ({ click, type, expectStored }) => {
            await type('#joorney-home-new-side', 'https://new.example.com');
            await click('[data-focus="add-btn-side"]');
            await expectStored('originsFilterOrigins', (hosts) => Boolean(hosts['https://new.example.com']));
            await click('[data-action="remove-ask"][data-host="https://new.example.com"]');
            await click('[data-action="remove-yes"]');
            await expectStored('originsFilterOrigins', (hosts) => !hosts['https://new.example.com']);
        },
    },
    {
        name: 'home-all-off',
        page: 'home',
        run: async ({ click, expectStored }) => {
            await click('[data-action="all-off"]');
            await expectStored('originsFilterOrigins', (hosts) => {
                const host = hosts['https://mycompany.odoo.com'];
                return !host.assignMeTask && !host.themeSwitch && host.showMyBadge === true;
            });
        },
    },
    {
        name: 'home-activate',
        page: 'home',
        run: async ({ click, expectStored }) => {
            await click('[data-feature-id="pinMessage"] [data-action="activate"]');
            await click('.joorney-mode-menu [data-state="everywhere"]');
            await expectStored('pinMessageEnabled', true);
        },
    },
    {
        name: 'home-advanced-switch',
        page: 'home',
        with: 'advanced',
        run: async ({ click, expectStored }) => {
            await click('[data-action="mx-cell"][data-host="http://localhost:8069"][data-feature="assignMeTask"]');
            await expectStored('originsFilterOrigins', (hosts) => hosts['http://localhost:8069'].assignMeTask === true);
        },
    },
    {
        name: 'home-runbot-switch',
        page: 'home',
        run: async ({ click, expectStored }) => {
            await click('[data-action="select-runbot"]');
            await click('[data-feature-id="autoOpenRunbot"] [data-action="switch"]');
            await expectStored('autoOpenRunbotEnabled', true);
        },
    },
    // Features
    {
        name: 'features-tour',
        page: 'features',
        with: 'tours',
        run: async ({ click, expectStored }) => {
            await click('#joorney-features [data-category="ui"]');
            await expectStored('step_features_find', true, 'local');
            await click('[data-feature-id="themeSwitch"] [data-action="mode"]');
            await click('.joorney-mode-menu [data-state="everywhere"]');
            await expectStored('tour_features_version', 2, 'local');
        },
    },
    {
        name: 'features-default',
        page: 'features',
        run: async ({ click, expectStored }) => {
            await click('[data-feature-id="showMyBadge"] [data-action="mode"]');
            await click('.joorney-mode-menu [data-state="listed"]');
            await expectStored('showMyBadgeWhitelistMode', true);
        },
    },
];

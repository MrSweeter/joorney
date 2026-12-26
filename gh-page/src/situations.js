/**
 * What the popup section can play, shared by the page (picker, browser window) and by the popup's frame.
 * - origin, version: the tab the popup opens on, no version means no Odoo session
 * - disabled: Joorney turned off on the site with the popup's power button
 */
const OWN_ODOO = 'https://mycompany.odoo.com';

export const SITUATIONS = [
    {
        id: 'ok',
        origin: OWN_ODOO,
        version: '20.0',
        icon: 'icon_128.svg',
        labelKey: 'site_state_ok',
        helpKey: 'site_state_okHelp',
    },
    {
        id: 'versionOff',
        origin: OWN_ODOO,
        version: '19.0',
        icon: 'icon_128_grey.svg',
        badge: '!',
        labelKey: 'site_state_versionOff',
        helpKey: 'site_state_versionOffHelp',
    },
    {
        id: 'noSession',
        origin: 'https://www.example.com',
        icon: 'icon_128_grey.svg',
        labelKey: 'site_state_noSession',
        helpKey: 'site_state_noSessionHelp',
    },
    {
        id: 'disabled',
        origin: OWN_ODOO,
        version: '20.0',
        disabled: true,
        icon: 'icon_128_red.svg',
        labelKey: 'site_state_disabled',
        helpKey: 'site_state_disabledHelp',
    },
    {
        id: 'runbot',
        origin: 'https://4815162-master.runbot123.odoo.com',
        version: '20.0',
        icon: 'icon_128.svg',
        labelKey: 'site_state_runbot',
        helpKey: 'site_state_runbotHelp',
    },
];

export function getSituation(id) {
    return SITUATIONS.find((situation) => situation.id === id) ?? SITUATIONS[0];
}

// sessionStorage: the switches keep their place from one situation to the next, a new visit starts afresh
export const DEMO_SETTINGS_KEY = 'joorney_demo_settings';

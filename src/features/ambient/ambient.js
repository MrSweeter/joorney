import { getFutureEvents } from '../../api/odoo.js';
import { yyyymmdd_hhmmssToDate } from '../../utils/util.js';
import { seasons } from './seasons.js';

// www.odoo.com event.tag used for Odoo Experience events
const ODOO_EXPERIENCE_TAG_ID = 183;

// Display modes of a festive ambient, the default one first. The seasons are only on or off
const AMBIENT_MODES = ['once', 'every', 'still', 'off'];

export const isFestive = (ambient) => !ambient.months;

// Disabled is saved as false, also understood by the versions without modes: the settings are synced between browsers
export const savedMode = (mode) => mode !== 'off' && mode;

export const availableModes = (ambient) => ambient.modes ?? AMBIENT_MODES;

/** The mode saved can be one this ambient doesn't have: it was chosen for all of them at once */
export function ambientMode(ambientStatus, ambient) {
    const status = ambientStatus[ambient.id];
    if (status === false) return 'off';
    const modes = availableModes(ambient);
    return modes.includes(status) ? status : modes[0];
}

/**
 * Seasons (category 'season'): particles, drawn by AmbientLoader.
 * Festive ambients (the others): their scene is in festive/index.js, by id.
 */
export const ambients = {
    compute: {
        name: 'Computed Events',
        nameKey: 'ambient_category_computed',
        ambients: [
            {
                name: `Odoo Experience ${new Date().getFullYear()}`,
                id: 'odoo-experience-oxp-cpt',
                computeDates: async () => {
                    return await getOdooEventDate([
                        ['tag_ids', 'in', ODOO_EXPERIENCE_TAG_ID],
                        ['name', '=', `Odoo Experience ${new Date().getFullYear()}`],
                    ]);
                },
            },
            {
                // Any other than the one of this year: in another country, or the next one
                name: 'Odoo Experience on Tour',
                nameKey: 'ambient_odooExperienceOnTour',
                id: 'future-odoo-experience-cpt',
                computeDates: async () => {
                    return await getOdooEventDate([
                        ['tag_ids', 'in', ODOO_EXPERIENCE_TAG_ID],
                        ['name', '=like', '%Odoo Experience%'],
                        ['name', '!=', `Odoo Experience ${new Date().getFullYear()}`],
                    ]);
                },
            },
        ],
    },
    event: {
        name: 'Events',
        nameKey: 'ambient_category_events',
        ambients: [
            {
                name: 'Happy Birthday Odoo!',
                nameKey: 'ambient_odooBirthday',
                id: 'odoo-birthday-evt',
                // Odoo: 15 May 2014. Before, OpenERP: 14 April 2009, and TinyERP: 22 February 2005
                date: `${new Date().getFullYear()}-05-15T12:00:00`,
            },
            {
                name: 'New Year, Countdown',
                nameKey: 'ambient_newYearCountdown',
                id: 'new-year-evt',
                isDevSetting: true,
                // Not once a day: a page loaded again during its few seconds must not stop it
                modes: ['every', 'still', 'off'],
                // The last 10 seconds of the year, then the time to end its show
                date_from: `${new Date().getFullYear()}-12-31T23:59:50`,
                date_to: `${new Date().getFullYear() + 1}-01-01T00:00:10`,
            },
        ],
    },
    yearly: {
        name: 'Every year, one day',
        nameKey: 'ambient_category_yearly',
        ambients: [
            {
                name: 'New Year',
                nameKey: 'ambient_newYear',
                id: 'new-year-yly',
                day: 1,
                month: 1,
            },
            {
                name: "April Fool's",
                nameKey: 'ambient_aprilFool',
                id: 'aprilfool-yly',
                day: 1,
                month: 4,
            },
            {
                name: 'Halloween Night',
                nameKey: 'ambient_halloween',
                id: 'halloween-yly',
                day: 31,
                month: 10,
            },
            {
                name: "New Year's Eve",
                nameKey: 'ambient_newYearEve',
                id: 'new-year-eve-yly',
                day: 31,
                month: 12,
            },
        ],
    },
    season: {
        name: 'Seasons',
        nameKey: 'ambient_category_seasons',
        ambients: seasons,
    },
};

async function getOdooEventDate(domain) {
    const events = (await getFutureEvents(domain, 'www.odoo.com')).map((event) => ({
        event_id: event.id,
        event_name: event.display_name,
        event_date_from: yyyymmdd_hhmmssToDate(event.date_begin),
        event_date_to: yyyymmdd_hhmmssToDate(event.date_end),
    }));
    return events.find((event) => new Date(event.event_date_to) >= new Date());
}

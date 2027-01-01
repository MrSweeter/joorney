// The toolbar icon and the popup header show the same planet for a page
const ICON = '/images/icon_128.png';
const ICON_GREY = '/images/icon_128_grey.png';
const ICON_RED = '/images/icon_128_red.png';

// runbotHere: the Runbot features run without an Odoo session and skip the version checks
export function siteIcon({ disabled = false, isOdoo = true, versionOff = false, runbotHere = false }) {
    if (disabled) return ICON_RED;
    return (!isOdoo || versionOff) && !runbotHere ? ICON_GREY : ICON;
}

// The passport of Odoo Experience on Tour: one stamp for each different event seen
const MAX_STAMPS = 6;

/** What is left of 'Odoo Experience on Tour - Jakarta 2027' without what all the events share: 'JAKARTA' */
export function eventPlace(name) {
    const place = `${name ?? ''}`
        .replace(/odoo\s+experience|on\s+tour|\b20\d\d\b/gi, ' ')
        .replace(/[^\p{L}\p{M}'. ]+/gu, ' ')
        .replace(/^\s*(in|at)\s+/i, '')
        .replace(/\s+/g, ' ')
        .trim();
    return (place || 'On Tour').toUpperCase();
}

/**
 * @param {{id: number|string, place: string, year: number, slot: number}[]} stamps - oldest first
 * @param {{id: number|string, name: string, year: number}} event
 */
export function addStamp(stamps, { id, name, year }) {
    if (stamps.some((stamp) => stamp.id === id)) return stamps;
    // Each stamp keeps its place on the page: the new one takes the place of the oldest
    const kept = stamps.slice(-(MAX_STAMPS - 1));
    const used = new Set(kept.map(({ slot }) => slot));
    const slot = Array.from({ length: MAX_STAMPS }, (_, i) => i).find((i) => !used.has(i));
    return [...kept, { id, place: eventPlace(name), year, slot }];
}

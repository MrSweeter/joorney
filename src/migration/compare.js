/**
 * Settings compared by value: no import, so src/api/local.js (in every bundle) can use it without the migrators.
 */

// The version aside, whatever the order of the keys
export function hasChanged(before, after) {
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    keys.delete('configurationVersion');
    for (const key of keys) {
        if (!(key in before) || !(key in after)) return true;
        if (!sameValue(before[key], after[key])) return true;
    }
    return false;
}

// JSON values (storage, files): objects key by key in any order, arrays item by item (their order matters). An
// undefined property counts as missing, as JSON and the storage drop it
function sameValue(a, b) {
    if (a === b) return true;
    if (Array.isArray(a) || Array.isArray(b)) {
        return (
            Array.isArray(a) &&
            Array.isArray(b) &&
            a.length === b.length &&
            a.every((item, index) => sameValue(item, b[index]))
        );
    }
    if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
    const keysA = Object.keys(a).filter((key) => a[key] !== undefined);
    const keysB = Object.keys(b).filter((key) => b[key] !== undefined);
    return keysA.length === keysB.length && keysA.every((key) => key in b && sameValue(a[key], b[key]));
}

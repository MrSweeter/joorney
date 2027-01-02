// Edits of a written configuration.js by scripts/feature.js, as text: comments and constants stay as they are.
// Each edit expects the code as Biome formats it, and throws rather than guess when it doesn't find it.
// What is written follows the same format (biome.json), scripts/checks/feature.js runs Biome on it.

const LINE_WIDTH = 120;

export const quote = (text) => `'${text}'`;

/**
 * List on one line, or an item per line when too long
 * @param {string} start the line up to the bracket, indentation included: '    tags: ['
 * @param {string[]} items
 * @param {string} end '],'
 */
export function formatList(start, items, end) {
    const line = `${start}${items.join(', ')}${end}`;
    if (line.length <= LINE_WIDTH) return line;
    const indent = start.match(/^ */)[0];
    return `${start}\n${items.map((item) => `${indent}    ${item},\n`).join('')}${indent}${end}`;
}

// JSON.stringify has an item per line in every list, Biome only in the long ones
export function formatJSON(value) {
    const scalars = /^( *(?:"[^\n]*": )?\[)\n((?: *(?:"[^\n]*"|[\w.+-]+),?\n)+) *(\],?)$/gm;
    const json = JSON.stringify(value, null, 4).replace(scalars, (list, start, items, end) => {
        const line = `${start}${items.trim().replaceAll(/,\n */g, ', ')}${end}`;
        return line.length <= LINE_WIDTH ? line : list;
    });
    return `${json}\n`;
}

// Top-level object of a configuration.js ('trigger: {' ... '},'), replaced by edit(<its lines>)
function editBlock(source, name, edit) {
    const block = new RegExp(`^( {4}${name}: \\{\\n)([\\s\\S]*?)(^ {4}\\},?$)`, 'gm');
    const count = [...source.matchAll(block)].length;
    if (count !== 1) throw new Error(`'${name}: {' found ${count} time(s) in configuration.js, edit it by hand`);
    return source.replace(block, (_match, start, body, end) => `${start}${edit(body)}${end}`);
}

function setFlag(body, key) {
    const line = new RegExp(`^ {8}${key}:(.*)$`, 'm');
    const value = body.match(line)?.[1].trim();
    if (value === undefined) return `${body}        ${key}: true,\n`;
    if (!/^(true|false),?$/.test(value)) throw new Error(`'${key}' is not a boolean in configuration.js`);
    return body.replace(line, `        ${key}: true,`);
}

function addRequests(body, patterns) {
    const write = (items) => formatList('        onrequest: [', items, '],');
    const added = patterns.map(quote);
    if (!/^ {8}onrequest:/m.test(body)) return `${body}${write(added)}\n`;

    const list = /^ {8}onrequest: \[([^\]]*)\],$/m;
    const current = body.match(list)?.[1];
    // Only strings: a comment or a constant would be lost
    if (current === undefined || current.replaceAll(/'[^'\n]*'/g, '').match(/[^\s,]/))
        throw new Error("'onrequest' is not a list of strings in configuration.js, edit it by hand");
    return body.replace(list, () => write([...(current.match(/'[^'\n]*'/g) ?? []), ...added]));
}

/**
 * @param {string} source configuration.js of the feature
 * @param {{trigger: string[], customization: string[], onrequest: string[], contextMenu: string | undefined}} changes
 *  flags to set to true, request patterns to add, and name of the context menu setting to add
 */
export function editConfiguration(source, { trigger, customization, onrequest, contextMenu }) {
    let edited = source;
    if (trigger.length || onrequest.length) {
        edited = editBlock(edited, 'trigger', (body) => {
            const flagged = trigger.reduce(setFlag, body);
            return onrequest.length ? addRequests(flagged, onrequest) : flagged;
        });
    }
    if (customization.length)
        edited = editBlock(edited, 'customization', (body) => customization.reduce(setFlag, body));
    if (contextMenu) edited = editBlock(edited, 'defaultSettings', (body) => `${body}        ${contextMenu}: {},\n`);
    return edited;
}

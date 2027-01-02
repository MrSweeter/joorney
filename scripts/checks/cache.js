// Check that the same call is sent once (src/api/cache.js): from the cache, or shared while its answer is awaited.
// Exit code 1 on error.
import assert from 'node:assert/strict';

const stored = {};
const area = {
    get: async (defaults) => structuredClone({ ...defaults, ...stored }),
    set: async (values) => Object.assign(stored, structuredClone(values)),
};
// Read when the modules are loaded
globalThis.chrome = { runtime: { id: 'joorney' }, storage: { local: area, sync: area } };
const { cache } = await import('../../src/api/cache.js');

/**
 * @returns {Promise<{sent: number, results: PromiseSettledResult[]}>} for calls made at the same time
 */
async function callTogether(answer, calls) {
    let sent = 0;
    const call = async () => {
        sent++;
        await new Promise((resolve) => setTimeout(resolve, 5));
        return answer();
    };
    const results = await Promise.allSettled(calls.map(([time, ...params]) => cache(time, call, ...params)));
    return { sent, results };
}

const answer = () => ({ result: 1 });
const failure = () => {
    throw new Error('offline');
};
const refusal = () => ({ error: 'access' });

// [what is checked, answer, calls made together (caching time, id, params), calls sent]
const CASES = [
    [
        'same call',
        answer,
        [
            [10, 'fields', 'ir.model'],
            [10, 'fields', 'ir.model'],
        ],
        1,
    ],
    ['same call, now cached', answer, [[10, 'fields', 'ir.model']], 0],
    [
        'other params',
        answer,
        [
            [10, 'fields', 'res.users'],
            [10, 'fields', 'res.company'],
        ],
        2,
    ],
    [
        'other id',
        answer,
        [
            [10, 'methods', 'ir.model'],
            [10, 'actions', 'ir.model'],
        ],
        2,
    ],
    [
        'never cached',
        answer,
        [
            [0, 'pins', 1],
            [0, 'pins', 1],
        ],
        2,
    ],
    [
        'error of Odoo',
        refusal,
        [
            [10, 'refused'],
            [10, 'refused'],
        ],
        1,
    ],
    ['error of Odoo, asked again', refusal, [[10, 'refused']], 1],
    [
        'failure',
        failure,
        [
            [10, 'offline'],
            [10, 'offline'],
        ],
        1,
    ],
    ['failure, asked again', answer, [[10, 'offline']], 1],
];

for (const [name, getAnswer, calls, expected] of CASES) {
    const { sent, results } = await callTogether(getAnswer, calls);
    assert.equal(sent, expected, `calls sent: ${name}`);
    for (const { status, value } of results) {
        assert.equal(status, getAnswer === failure ? 'rejected' : 'fulfilled', `status: ${name}`);
        if (value) assert.deepEqual(value, { fromCache: expected === 0, data: getAnswer() }, `answer: ${name}`);
    }
}
// Expired answers are deleted at the next save, the others stay
const SHORT_TIME = 0.001;
for (const call of [
    [SHORT_TIME, 'short', 1],
    [10, 'short', 2],
    [SHORT_TIME, 'shorter', 1],
]) {
    await callTogether(answer, [call]);
}
const getStored = () => stored.joorneyLocalCacheCall['joorney://joorney'];
assert.ok(getStored().shorter, 'short answer, just stored');
await new Promise((resolve) => setTimeout(resolve, 100));
await callTogether(answer, [[10, 'next']]);
assert.equal(Object.keys(getStored().short).length, 1, 'expired answer next to a valid one');
assert.ok(!('shorter' in getStored()), 'call without any answer left');
assert.ok(getStored().next && getStored().fields, 'valid answers');

// Storage full: the answer is given all the same
const { info } = console;
const logged = [];
// Joorney's own console (src/utils/browser.js)
console.info = (...args) => logged.push(args.at(-1).message);
area.set = async () => {
    throw new Error('QUOTA_BYTES quota exceeded');
};
for (const time of ['first', 'again']) {
    const { sent, results } = await callTogether(answer, [[10, 'full']]);
    assert.equal(sent, 1, `storage full, ${time}`);
    assert.deepEqual(results[0].value, { fromCache: false, data: answer() }, `storage full, ${time}`);
}
console.info = info;
assert.deepEqual(logged, Array(2).fill('QUOTA_BYTES quota exceeded'), 'storage full, in the console');
console.info(`${CASES.length + 2} cache cases checked`);

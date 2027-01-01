import { Console, Runtime, StorageSync } from '../utils/browser.js';
import { getLocalCache, setLocalCache } from './local.js';
import { getSessionData, SessionKey } from './session.js';

const HOST_LIFETIME = 12 * 60 * 60 * 1000;
// Kept until their own expiry, when the rest of their host is deleted
const LONG_CALLS = ['getFutureEvents'];

/**
 * Caches the result of a function call for a specified amount of time.
 * If the cached result exists and hasn't expired, it is returned;
 * otherwise, the function is executed and the result is cached.
 *
 * @async
 * @function cache
 * @param {number} cachingTime - The amount of time (in minutes) to cache the result. If 0 or less, the result will not be cached.
 * @param {Function} call - The asynchronous function to call if there is no cached data.
 * @param {string} callID - A unique identifier for the cached data.
 * @param {...any} params - Additional parameters passed to both the `readCacheCall` and `saveCacheCall` functions.
 * @returns {Promise<{fromCache: boolean, data: any}>} - An object containing two properties:
 *          - `fromCache` (boolean): Whether the data was retrieved from the cache.
 *          - `data` (any): The cached data or the result of the function call.
 */
export async function cache(cachingTime, call, callID, ...params) {
    let data;
    let fromCache = true;
    if (cachingTime > 0) {
        data = await readCacheCall(callID, ...params);
    }
    if (!data) {
        data = await call();
        fromCache = false;

        // Never cache JSON-RPC errors (session expired, access error...)
        if (cachingTime > 0 && data && !data.error) await saveCacheCall(cachingTime, callID, data, ...params);
    }
    return { fromCache, data };
}

export async function checkHostsExpiration() {
    let cache = await getLocalCache();
    cache = await _checkHostsExpiration(cache, Date.now());
    if (cache.changed) setLocalCache(cache.cache);
}

export async function clearHost(host) {
    const cache = await getLocalCache();
    delete cache[host === Runtime.id ? `joorney://${Runtime.id}` : host];
    await setLocalCache(cache);
}

// Same host can serve several databases/users (localhost:8069)
function getCacheScope(params) {
    const db = getSessionData(SessionKey.DB);
    const uid = getSessionData(SessionKey.UID);
    if (db === undefined && uid === undefined) return params;
    return [db, uid, ...params];
}

function getHost() {
    if (typeof window === 'undefined' || window.location.host === Runtime.id) return `joorney://${Runtime.id}`;
    return window.location.host;
}

function isExpired({ date, expireAfterMinute }, now) {
    return now - date > expireAfterMinute * 60 * 1000;
}

function getLongCalls(calls, now) {
    const kept = {};
    for (const call of LONG_CALLS) {
        const answers = Object.entries(calls[call] ?? {}).filter(([, answer]) => !isExpired(answer, now));
        if (answers.length) kept[call] = Object.fromEntries(answers);
    }
    return kept;
}

// Clear host if last change is 12h hours old
async function _checkHostsExpiration(cache, now) {
    let hasChange = false;
    for (const [host, calls] of Object.entries(cache)) {
        if (now - (calls.lastChange ?? 0) <= HOST_LIFETIME) continue;
        const kept = getLongCalls(calls, now);
        // lastChange: the next check of this host is in 12h, not at each start of the background
        if (Object.keys(kept).length) cache[host] = { ...kept, lastChange: now };
        else delete cache[host];
        hasChange = true;
    }
    return { changed: hasChange, cache: cache };
}

async function saveCacheCall(expireAfterMinute, call, result, ...params) {
    const { cacheEncodingBase64 } = await StorageSync.get({ cacheEncodingBase64: true });
    const hash = jbtoa(JSON.stringify(getCacheScope(params)), cacheEncodingBase64);
    const host = getHost();

    let cache = await getLocalCache();

    const now = Date.now();

    cache[host] ??= {};
    cache[host][call] ??= {};
    cache[host][call][hash] = {
        date: now,
        dateStr: new Date(now).toISOString(),
        expireAfterMinute: expireAfterMinute ?? 0,
        data: jbtoa(JSON.stringify(result), cacheEncodingBase64),
    };
    cache[host].lastChange = now;

    cache = await _checkHostsExpiration(cache, now);
    await setLocalCache(cache.cache);
}

async function readCacheCall(call, ...params) {
    const { cacheEncodingBase64 } = await StorageSync.get({ cacheEncodingBase64: true });
    const hash = jbtoa(JSON.stringify(getCacheScope(params)), cacheEncodingBase64);
    const host = getHost();
    let cache = await getLocalCache();
    cache = cache?.[host]?.[call]?.[hash];
    if (!cache) return undefined;

    if (isExpired(cache, Date.now())) return undefined;
    const decodeData = jatob(cache.data, cacheEncodingBase64);
    return decodeData ? JSON.parse(decodeData) : undefined;
}

// TODO[IMP] Encryption/Decryption instead of Encoding/Decoding
function jbtoa(str, cacheEncodingBase64) {
    if (!cacheEncodingBase64) return str;
    try {
        return btoa(encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, (_, p1) => String.fromCharCode(`0x${p1}`)));
    } catch (e) {
        Console.error(e);
        return undefined;
    }
}

function jatob(data, cacheEncodingBase64) {
    if (!cacheEncodingBase64) return data;
    try {
        return decodeURIComponent(
            atob(data)
                .split('')
                .map((c) => `%${`00${c.charCodeAt(0).toString(16)}`.slice(-2)}`)
                .join('')
        );
    } catch (e) {
        Console.error(e);
        return undefined;
    }
}

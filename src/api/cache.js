import { Console, Runtime, StorageSync } from '../utils/browser.js';
import { getLocalCache, setLocalCache } from './local.js';
import { getSessionData, SessionKey } from './session.js';

// Calls still waiting for their answer. It is only cached once received: the same call made meanwhile shares it
const pendingCalls = new Map();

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
 *          - `data` (any): The cached data or the result of the function call. Not to be modified: other callers may share it.
 */
export async function cache(cachingTime, call, callID, ...params) {
    if (!(cachingTime > 0)) return { fromCache: false, data: await call() };

    const key = JSON.stringify([callID, getCacheScope(params)]);
    if (!pendingCalls.has(key)) {
        const pending = readOrCall(cachingTime, call, callID, ...params).finally(() => pendingCalls.delete(key));
        pendingCalls.set(key, pending);
    }
    return await pendingCalls.get(key);
}

async function readOrCall(cachingTime, call, callID, ...params) {
    const cached = await readCacheCall(callID, ...params);
    if (cached) return { fromCache: true, data: cached };

    const data = await call();
    // Never cache JSON-RPC errors (session expired, access error...)
    if (data && !data.error) {
        try {
            await saveCacheCall(cachingTime, callID, data, ...params);
        } catch (error) {
            // Storage full: the answer is still good
            Console.warn(error);
        }
    }
    return { fromCache: false, data };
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

const isExpired = ({ date, expireAfterMinute }, now) => now - date > expireAfterMinute * 60 * 1000;

// Clear host if last change is 12h hours old, and the expired answers of the others: the storage is limited to 10 MB
async function _checkHostsExpiration(cache, now) {
    let hasChange = false;
    for (const [k, v] of Object.entries(cache)) {
        const { lastChange = 0, ...calls } = v;
        if (now - lastChange > 12 * 60 * 60 * 1000) {
            delete cache[k];
            hasChange = true;
            continue;
        }
        for (const [call, answers] of Object.entries(calls)) {
            for (const [hash, answer] of Object.entries(answers)) {
                if (!isExpired(answer, now)) continue;
                delete answers[hash];
                hasChange = true;
            }
            if (!Object.keys(answers).length) delete v[call];
        }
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

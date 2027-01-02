import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rollup } from 'rollup';
import { getContentConfig, getDefaultPlugins } from '../../rollup/common.mjs';
import { attach, until } from './chrome.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

// The content script is built from the sources, the rest comes from bundle/ (npm run build)
export async function buildExtension(folder) {
    fs.cpSync(path.join(root, 'bundle'), folder, { recursive: true });
    const { output, ...input } = getContentConfig(folder, getDefaultPlugins());
    const build = await rollup(input);
    await build.write(output);
    await build.close();
}

export async function loadExtension(browser, folder, settings) {
    const { id } = await browser.send('Extensions.loadUnpacked', { path: folder });
    const worker = await until(async () => {
        const { targetInfos } = await browser.send('Target.getTargets');
        return targetInfos.find(({ type, url }) => type === 'service_worker' && url.includes(id));
    }, 'the background of the extension');
    const { evaluate } = await attach(browser, worker.targetId);
    // The installation writes its defaults, after the version of the settings: they would replace the ones of the check
    const hasDefaults = (keys) => chrome.storage.sync.get().then((all) => keys.every((key) => key in all));
    await until(() => evaluate(hasDefaults, Object.keys(settings)), 'the default settings');
    const setSettings = (values) => evaluate((changed) => chrome.storage.sync.set(changed), values);
    await setSettings(settings);
    return { evaluate, setSettings };
}

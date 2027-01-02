import path from 'node:path';
import { fileURLToPath } from 'node:url';
import json from '@rollup/plugin-json';
import resolve from '@rollup/plugin-node-resolve';
import copy from 'rollup-plugin-copy';
import { SUPPORTED_VERSION } from '../../src/utils/constant.js';
import featureRegistry from './feature_registry.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const isProd = () => process.env.NODE_ENV === 'production';

// Import .css files from JS as a string, for styles injected in Odoo pages with a <style>
function cssText() {
    return {
        name: 'css-text',
        transform(code, id) {
            if (!id.endsWith('.css')) return null;
            return { code: `export default ${JSON.stringify(code)};`, map: { mappings: '' } };
        },
    };
}

export function getDefaultPlugins() {
    return [featureRegistry({ rootDir: ROOT_DIR }), resolve(), json(), cssText()];
}

export function getESMOutput(file) {
    return { file: file, format: 'esm', inlineDynamicImports: true };
}

// iife: classic scripts of the website, their top-level names must not reach the page nor each other
export function getScriptOutput(file) {
    return { file: file, format: 'iife', inlineDynamicImports: true };
}

export function getOptionPages(bundleOutput, pages, plugins) {
    return pages.map((page) => {
        return {
            input: `options/pages/${page}/index.js`,
            output: getESMOutput(`${bundleOutput}/options/pages/${page}/index.js`),
            plugins: [
                ...plugins,
                copy({
                    targets: [
                        {
                            src: [`options/pages/${page}/index.html`],
                            dest: `${bundleOutput}/options/pages/${page}`,
                        },
                    ],
                }),
            ],
        };
    });
}

function getBuildDate() {
    const now = new Date();
    const yearStart = new Date(now.getFullYear(), 0, 0);
    const currentYear = now.getFullYear().toString().slice(-2);
    const currentDayOfYear = Math.floor((now - yearStart) / (24 * 60 * 60 * 1000))
        .toString()
        .padStart(3, '0');

    return currentYear + currentDayOfYear;
}

function getMinimalOdooVersionSupported() {
    return Number.parseInt(SUPPORTED_VERSION[0], 10);
}

export function placeholder(strArg) {
    const placeholders = {
        BUILD: () => getBuildDate(),
        MINIMAL_ODOO_VERSION: () => getMinimalOdooVersionSupported(),
        EXT_NAME: () => (isProd() ? 'Joorney' : 'Joorney (development)'),
        ENV_SUFFIX: () => (isProd() ? '' : '-dev'),
    };
    let result = strArg;
    for (const [placeholder, getDataFct] of Object.entries(placeholders)) {
        result = result.replaceAll(`%${placeholder}%`, getDataFct());
    }
    return result;
}

/**
 * Content script bundle.
 * @param {string} output bundle folder
 * @param {object[]} plugins
 */
export function getContentConfig(output, plugins) {
    return {
        input: 'content/index.js',
        output: {
            file: `${output}/content.js`,
            format: 'iife',
            inlineDynamicImports: true,
            name: 'joorney_content',
        },
        plugins: [...plugins],
    };
}

/**
 * Script of Advanced Code Editor running in the Odoo page, added by its content script with the Ace extensions it needs.
 * @param {string} output bundle folder
 */
export function getAdvancedCodeEditorConfig(output) {
    return {
        input: 'src/features/advancedCodeEditor/page/index.js',
        output: getScriptOutput(`${output}/page/advanced_code_editor.js`),
        plugins: [copy({ targets: [{ src: 'lib/ace/*', dest: `${output}/lib/ace` }] })],
    };
}

/**
 * Popup bundle and assets.
 * @param {string} output bundle folder
 * @param {object[]} plugins
 * @param {(contents: Buffer) => string} [transformPage] changes made to popup/index.html (website)
 */
export function getPopupConfig(output, plugins, transformPage = undefined) {
    // The popup also links the options UI kit (options/css/ui), copied by the options config
    const targets = [
        { src: 'popup/index.html', dest: `${output}/popup`, transform: transformPage },
        { src: 'popup/index.css', dest: `${output}/popup` },
    ];
    return {
        input: 'popup/index.js',
        output: getESMOutput(`${output}/popup/index.js`),
        plugins: [...plugins, copy({ targets: targets })],
    };
}

import terser from '@rollup/plugin-terser';
import { defineConfig } from 'rollup';
import copy from 'rollup-plugin-copy';
import watchAssets from 'rollup-plugin-watch-assets';
import {
    getContentConfig,
    getDefaultPlugins,
    getESMOutput,
    getOptionPages,
    getPopupConfig,
    getScriptOutput,
    placeholder,
} from './scripts/rollup/common.mjs';
import { websitePage, websitePopupPage } from './scripts/rollup/website.mjs';

const defaultPlugins = getDefaultPlugins();
// Only for configs copying options assets (watch mode)
const optionsWatchAssets = watchAssets({ assets: ['options/**/*.css', 'options/**/*.html'] });

export default () => {
    const bundleOutput = 'bundle';
    const publicOutput = 'docs';

    return defineConfig([
        {
            input: 'background/index.js',
            output: getESMOutput(`${bundleOutput}/background.js`),
            plugins: [
                ...defaultPlugins,
                copy({
                    targets: [
                        {
                            src: 'manifest.json',
                            dest: bundleOutput,
                            transform: (contents, _) => placeholder(contents.toString()),
                        },
                    ],
                }),
                copy({
                    // flatten: false keeps the <lang>/ folders; a folder copy can't take a transform
                    flatten: false,
                    targets: [
                        {
                            src: '_locales/*/messages.json',
                            dest: `${bundleOutput}/_locales`,
                            transform: (contents, _) => placeholder(contents.toString()),
                        },
                    ],
                }),
                copy({ targets: [{ src: 'images', dest: bundleOutput }] }),
                // Icon font + stylesheet, shared by the extension pages and injected in Odoo pages (web accessible)
                copy({
                    targets: [
                        {
                            src: ['assets/icons/*.{css,woff2}', 'assets/icons/LICENSE'],
                            dest: `${bundleOutput}/assets/icons`,
                        },
                    ],
                }),
                // Their licenses ask for the notice in every copy
                copy({ flatten: false, targets: [{ src: 'lib/*/LICENSE', dest: `${bundleOutput}/lib` }] }),
                watchAssets({ assets: ['manifest.json', '_locales/**/*.json'] }),
            ],
        },
        getContentConfig(bundleOutput, defaultPlugins),
        getPopupConfig(bundleOutput, defaultPlugins),
        {
            input: 'options/index.js',
            output: getESMOutput(`${bundleOutput}/options/index.js`),
            plugins: [
                ...defaultPlugins,
                optionsWatchAssets,
                copy({
                    targets: [
                        {
                            src: ['options/index.html', 'options/index.css', 'options/checklist.css'],
                            dest: `${bundleOutput}/options`,
                        },
                    ],
                }),

                copy({ targets: [{ src: 'options/css/*', dest: `${bundleOutput}/options/css` }] }),
            ],
        },
        ...getOptionPages(
            bundleOutput,
            [
                'home',
                'features',
                'feature',
                'configuration',
                'version',
                'toast',
                'importexport',
                'migration',
                'technical',
                'credits',
            ],
            [...defaultPlugins, optionsWatchAssets]
        ),
        {
            input: 'gh-page/index.js',
            output: getScriptOutput(`${publicOutput}/index.js`),
            plugins: [
                ...defaultPlugins,
                terser(),
                copy({
                    targets: [
                        { src: ['gh-page/public/*', '!gh-page/public/*.html'], dest: publicOutput },
                        { src: 'gh-page/public/*.html', dest: publicOutput, transform: websitePage },
                        // The extension's own look: same folders as in the bundle, so the popup page finds them too
                        {
                            src: ['assets/icons/*.{css,woff2}', 'assets/icons/LICENSE'],
                            dest: `${publicOutput}/assets/icons`,
                        },
                        // Only what the pages link: a change to the options page alone must not change the website
                        ...[
                            'ui/{tokens,base,navbar,feature_card,mode_menu}.css',
                            'home/index.css',
                            'features/index.css',
                            'feature/index.css',
                            'version/odoo_version.css',
                        ].map((file) => ({
                            src: `options/css/${file}`,
                            dest: `${publicOutput}/options/css/${file.split('/')[0]}`,
                        })),
                        {
                            src: ['images/icon_128*', 'images/odoo_homepage_light.webp'],
                            dest: `${publicOutput}/images`,
                        },
                        { src: 'images/loading', dest: `${publicOutput}/images` },
                    ],
                }),
                watchAssets({ assets: ['gh-page/**/*.css', 'gh-page/**/*.html'] }),
            ],
        },
        {
            input: 'gh-page/feature.js',
            output: getScriptOutput(`${publicOutput}/feature.js`),
            plugins: [...defaultPlugins, terser()],
        },
        getPopupConfig(publicOutput, [...defaultPlugins, terser()], websitePopupPage),
        {
            input: 'gh-page/demo.js',
            output: getScriptOutput(`${publicOutput}/popup/demo.js`),
            plugins: [...defaultPlugins, terser()],
        },
    ]);
};

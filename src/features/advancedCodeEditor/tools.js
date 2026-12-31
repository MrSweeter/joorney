// Shared by the content script and the page script

const LANGUAGE_TOOLS = 'lib/ace/ext-language_tools.js';

export const TOOL = {
    SUGGESTIONS: 'suggestions',
};

/**
 * `files` are the Ace extensions the tool needs.
 */
export const TOOLS = [
    {
        id: TOOL.SUGGESTIONS,
        files: [LANGUAGE_TOOLS],
    },
];

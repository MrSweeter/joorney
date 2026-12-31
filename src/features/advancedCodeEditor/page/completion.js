import { DATA } from '../events.js';
import { TOOL } from '../tools.js';
import { getExtension } from './ace_extensions.js';
import { toCompletions, toFieldCompletions, toMethodCompletions } from './completions.js';
import { CONTEXT } from './context.js';
import { COMMAND_MEMBERS, ENV_MEMBERS, getVariables, LOGGER_MEMBERS, MODEL_MEMBERS } from './odoo_names.js';
import { requestData } from './page_data.js';
import { getContextAt, isInText, isPython, isServerActionCode } from './python_editor.js';
import { getPythonMembers } from './python_members.js';
import { createSnippetCompleter } from './snippet_completer.js';
import { createXMLCompleter, isXML } from './xml_completer.js';

const getLanguageTools = () => getExtension('ace/ext/language_tools');

const PYTHON_NAME = /[\p{L}\p{N}_]/u;

function toPythonCompletions(fieldType) {
    const { type, names } = getPythonMembers(fieldType);
    return toCompletions(names, type);
}

async function getRecordCompletions(editor, { model, path, others }) {
    const { fields, type } = await requestData(editor.container, { kind: DATA.FIELDS, model, path, others });
    if (type) return toPythonCompletions(type);
    // Records of a model always have the methods, even when it is unknown
    if (!fields && (path.length || others)) return [];
    return [...toFieldCompletions(fields ?? {}), ...toCompletions(MODEL_MEMBERS, 'model')];
}

async function getOdooCompletions(editor, position, version) {
    const context = getContextAt(editor.session, position);
    switch (context.type) {
        case CONTEXT.NAME:
            return toCompletions(getVariables(version), 'odoo');
        case CONTEXT.RECORD:
            return getRecordCompletions(editor, context);
        case CONTEXT.MODEL:
            return toCompletions(MODEL_MEMBERS, 'model');
        case CONTEXT.ENV:
            return toCompletions(ENV_MEMBERS, 'env');
        case CONTEXT.COMMAND:
            return toCompletions(COMMAND_MEMBERS, 'Command');
        case CONTEXT.LOGGER:
            return toCompletions(LOGGER_MEMBERS, '_logger');
        case CONTEXT.STRING:
            return toPythonCompletions('char');
        default:
            return [];
    }
}

function createOdooCompleter(editor, version) {
    return {
        id: 'joorneyOdooCompleter',
        triggerCharacters: ['.'],
        // For the whole editor, and Ace's own has "-": nothing would match "total-rec"
        get identifierRegexps() {
            return isPython(editor.session) ? [PYTHON_NAME] : [];
        },
        getCompletions(_editor, session, position, _prefix, callback) {
            if (!isServerActionCode(editor) || isInText(session, position)) {
                callback(null, []);
                return;
            }
            getOdooCompletions(editor, position, version).then(
                (completions) => callback(null, completions),
                () => callback(null, [])
            );
        },
    };
}

// Apart from the other suggestions: the first answer of Odoo may take a while, Ace adds it to the open popup
const methodCompleter = {
    id: 'joorneyMethodCompleter',
    getCompletions(editor, session, position, _prefix, callback) {
        const { type, model, path, others } = getContextAt(session, position);
        if (type !== CONTEXT.RECORD || !isServerActionCode(editor) || isInText(session, position)) {
            callback(null, []);
            return;
        }
        requestData(editor.container, { kind: DATA.METHODS, model, path, others }).then(({ methods = {} }) =>
            // Ace only hides the duplicates that have the same score
            callback(null, withoutNames(toMethodCompletions(methods), MODEL_MEMBERS))
        );
    },
};

const withoutNames = (completions, names) => completions.filter(({ value }) => !names.includes(value));
const isMember = (session, position) => getContextAt(session, position).type !== CONTEXT.NAME;

const keywordCompleter = {
    id: 'joorneyKeywordCompleter',
    getCompletions(editor, session, position, prefix, callback) {
        if (isPython(session) && isMember(session, position)) {
            callback(null, []);
            return;
        }
        getLanguageTools().keyWordCompleter.getCompletions(editor, session, position, prefix, callback);
    },
};

// The words of the document are the only help left for an unknown object, but they would pass for its members. In XML,
// they would be offered where they make no sense
function createWordCompleter(version) {
    return {
        id: 'joorneyWordCompleter',
        getCompletions(editor, session, position, prefix, callback) {
            const isAction = isServerActionCode(editor);
            if (isXML(session) || (isAction && isMember(session, position))) {
                callback(null, []);
                return;
            }
            const suggested = isAction ? getVariables(version) : [];
            getLanguageTools().textCompleter.getCompletions(editor, session, position, prefix, (error, words) =>
                callback(error, withoutNames(words ?? [], suggested))
            );
        },
    };
}

// Ace starts no new completion while a popup is open: on "record" then ".", it would only close it. Closed first, the
// dot triggers the members
function closePopupOnTrigger({ command, args, editor }) {
    if (command.name !== 'insertstring' || !editor.completer?.activated) return;
    if (editor.completers.some(({ triggerCharacters }) => triggerCharacters?.includes(args))) editor.completer.detach();
}

/**
 * @param {{version: string, tools: Set<string>}} settings
 * @returns {() => void} back to an editor without any popup
 */
export function enableCompletion(editor, { version, tools }) {
    const suggestions = tools.has(TOOL.SUGGESTIONS)
        ? [
              createOdooCompleter(editor, version),
              methodCompleter,
              createXMLCompleter(editor, version),
              keywordCompleter,
              createWordCompleter(version),
          ]
        : [];
    // Before the options: they would give the editor the list shared by the whole page
    editor.completers = tools.has(TOOL.SNIPPETS) ? [...suggestions, createSnippetCompleter(editor)] : suggestions;
    // Same for the listener: Ace adds its own with the option, ours has to run first
    editor.commands.on('afterExec', closePopupOnTrigger);
    editor.setOptions({ enableBasicAutocompletion: true, enableLiveAutocompletion: true });

    return () => {
        editor.completer?.detach();
        editor.setOptions({ enableBasicAutocompletion: false, enableLiveAutocompletion: false });
        editor.commands.off('afterExec', closePopupOnTrigger);
        editor.completers = undefined;
    };
}

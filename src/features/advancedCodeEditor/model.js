import { getDataset, getModelField, getModelFields, getModelMethods } from '../../api/odoo.js';
import { getUserLanguage } from '../../api/session.js';
import { getModelAndID_fromURL } from '../../utils/url_manager.js';
import { readModelLabel } from './editors.js';
import { NAME } from './events.js';

// Models whose form shows (or opens in a dialog) code about another model: model_id, and the field with its technical name
const CODE_MODELS = {
    'ir.actions.server': 'model_name',
    'ir.cron': 'model_name',
    'base.automation': 'model_name',
    'ir.ui.view': 'model',
};
const MAX_GROUPS = 5000;

// In a dialog, the model may only be shown by the main form behind it (action of an automation rule)
function getModelLabel(editorElement) {
    return (
        readModelLabel(editorElement.closest('.o_form_renderer')) ??
        readModelLabel(document.querySelector('.o_action_manager .o_form_renderer'))
    );
}

/**
 * Technical name of the model a server action runs on, or a view shows. The form only shows its label, which several models may share:
 * the saved record settles it, unless the model was changed since.
 * @returns {Promise<string|undefined>} undefined when unknown or ambiguous
 */
export async function getEditedModel(editorElement, url) {
    const label = getModelLabel(editorElement);
    const context = { lang: getUserLanguage() };

    const record = await getModelAndID_fromURL(url, Object.keys(CODE_MODELS), true);
    if (record) {
        const domain = [['id', '=', record.resId]];
        const nameField = CODE_MODELS[record.model];
        const saved = await getDataset(record.model, domain, ['model_id', nameField], 1, 1, context);
        if (saved?.[nameField] && (!label || saved.model_id[1] === label)) return saved[nameField];
    }

    if (!label) return undefined;
    const models = await getDataset('ir.model', [['name', '=', label]], ['model'], 2, 10, context);
    return models.length === 1 ? models[0].model : undefined;
}

/**
 * What the last field of a path holds, following the relations from a model.
 * @param {string} model
 * @param {string[]} path field names, empty for the model itself
 * @returns {Promise<{model?: string, fields?: object, type?: string}>} the model and fields of the records it leads to, or
 *      the type of its value. Empty when the path isn't made of fields only
 */
async function resolvePath(model, path) {
    let current = model;
    let fields = await getModelFields(current);
    for (const [index, name] of path.entries()) {
        const field = fields[name];
        if (!field) return {};
        if (!field.relation) return index === path.length - 1 ? { type: field.type } : {};
        current = field.relation;
        fields = await getModelFields(current);
    }
    return { model: current, fields };
}

/**
 * Same as resolvePath(), for a name that may hold what each path leads to.
 * @param {{model: string, path: string[]}[]} paths
 * @returns {Promise<{model?: string, fields?: object, type?: string}>} empty when they don't all lead to the same model
 */
export async function resolvePaths(paths) {
    const [first, ...others] = await Promise.all(paths.map(({ model, path }) => resolvePath(model, path)));
    return others.every(({ model, type }) => model === first.model && type === first.type) ? first : {};
}

async function getEditedViewType(url) {
    const record = await getModelAndID_fromURL(url, ['ir.ui.view'], true);
    const view = record && (await getDataset(record.model, [['id', '=', record.resId]], ['type'], 1, 10));
    return view?.type;
}

/**
 * Whether the path read in an inherited view is right, see getViewScope(). A view type that can't be found is not.
 * @param {string} model the one of the view
 * @param {{roots: string[], anchor?: {path: string[], name: string}}} scope
 * @param {string} [viewType] when already known
 * @param {string} url
 */
export async function isInScope(model, { roots, anchor }, viewType, url) {
    if (roots.length) {
        const type = viewType ?? (await getEditedViewType(url));
        if (roots.some((root) => root !== type)) return false;
    }
    if (!anchor) return true;
    const found = await resolvePath(model, [...anchor.path, anchor.name]);
    return Boolean(found.model ?? found.type);
}

// What changes how a field is used in the code. Not how it is exported, sorted or grouped
const FIELD_DETAILS = [
    'required',
    'readonly',
    'store',
    'searchable',
    'company_dependent',
    'translate',
    'related',
    'depends',
    'relation_field',
    'domain',
    'groups',
    'selection',
];

export const getFieldDetails = (model, name) => getModelField(model, name, FIELD_DETAILS);

/**
 * Public methods of the records that paths lead to, those of custom modules included.
 * @returns {Promise<object>} signature per method, empty when Odoo doesn't document them
 */
export async function getMethods(paths, version) {
    // [ODOO] 19.0+ api_doc
    if (Number.parseFloat(version) < 19) return {};
    const { model: target } = await resolvePaths(paths);
    return target ? await getModelMethods(target) : {};
}

/**
 * @returns {Promise<string[]>} external ids of the groups
 */
export async function getGroups() {
    const domain = [['model', '=', 'res.groups']];
    const records = await getDataset('ir.model.data', domain, ['module', 'name'], MAX_GROUPS, 10);
    return records.map(({ module, name }) => `${module}.${name}`);
}

/**
 * Record of Odoo where a name of the code is defined.
 * @param {{kind: string, name: string, model?: string}} name `model` is the one of a field or of the records of a variable
 * @returns {Promise<{model: string, id: number}|undefined>} undefined when there is none
 */
export async function getDefinition({ kind, name, model }) {
    switch (kind) {
        case NAME.FIELD: {
            const domain = [
                ['model', '=', model],
                ['name', '=', name],
            ];
            return await getRecord('ir.model.fields', domain);
        }
        case NAME.MODEL:
            return await getRecord('ir.model', [['model', '=', name]]);
        case NAME.VARIABLE:
            return await getRecord('ir.model', [['model', '=', model]]);
        case NAME.XML_ID: {
            const [module, id] = name.split('.');
            const domain = [
                ['module', '=', module],
                ['name', '=', id],
            ];
            const data = await getDataset('ir.model.data', domain, ['model', 'res_id'], 1, 10);
            return data && { model: data.model, id: data.res_id };
        }
        case NAME.ACTION: {
            // The id is shared by every type of action, each one has its own form
            const action = await getDataset('ir.actions.actions', [['id', '=', Number(name)]], ['type'], 1, 10);
            return action && { model: action.type, id: action.id };
        }
        default:
            return undefined;
    }
}

async function getRecord(model, domain) {
    const record = await getDataset(model, domain, ['id'], 1, 10);
    return record && { model, id: record.id };
}

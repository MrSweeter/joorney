// Based on odoo/addons/base/models/ir_actions.py, IrActionsServer._get_eval_context
const VARIABLES = [
    'env',
    'model',
    'record',
    'records',
    'user',
    'uid',
    'time',
    'datetime',
    'dateutil',
    'timezone',
    'float_compare',
    'b64encode',
    'b64decode',
    'Command',
    'UserError',
    'log',
    '_logger',
    'action',
];

export function getVariables(version) {
    // [ODOO] 19.3+
    return Number.parseFloat(version) >= 19.3 ? [...VARIABLES, 'BinaryBytes'] : VARIABLES;
}

export const MODEL_MEMBERS = [
    'browse',
    'copy',
    'create',
    'ensure_one',
    'env',
    'exists',
    'fields_get',
    'filtered',
    'filtered_domain',
    'grouped',
    'ids',
    'mapped',
    'name_search',
    'read',
    '_read_group',
    'search',
    'search_count',
    'search_read',
    'sorted',
    'sudo',
    'unlink',
    'with_company',
    'with_context',
    'with_user',
    'write',
];

export const ENV_MEMBERS = [
    'companies',
    'company',
    'context',
    'cr',
    'is_admin',
    'is_superuser',
    'is_system',
    'lang',
    'ref',
    'su',
    'uid',
    'user',
];

export const COMMAND_MEMBERS = ['clear', 'create', 'delete', 'link', 'set', 'unlink', 'update'];

export const LOGGER_MEMBERS = ['error', 'exception', 'info', 'log', 'warning'];

// What a field value offers in Python, by field type. Class methods and rarely used members are left out

const STRING = [
    'capitalize',
    'count',
    'encode',
    'endswith',
    'find',
    'format',
    'index',
    'isalnum',
    'isalpha',
    'isdigit',
    'islower',
    'isspace',
    'isupper',
    'join',
    'ljust',
    'lower',
    'lstrip',
    'partition',
    'removeprefix',
    'removesuffix',
    'replace',
    'rfind',
    'rjust',
    'rpartition',
    'rsplit',
    'rstrip',
    'split',
    'splitlines',
    'startswith',
    'strip',
    'swapcase',
    'title',
    'upper',
    'zfill',
];

const DATE = [
    'day',
    'isocalendar',
    'isoformat',
    'isoweekday',
    'month',
    'replace',
    'strftime',
    'timetuple',
    'toordinal',
    'weekday',
    'year',
];

const DATETIME = [...DATE, 'astimezone', 'date', 'hour', 'microsecond', 'minute', 'second', 'time', 'timestamp'];

const FLOAT = ['as_integer_ratio', 'is_integer'];

const DICT = ['copy', 'get', 'items', 'keys', 'pop', 'setdefault', 'update', 'values'];

const MEMBERS = {
    char: ['str', STRING],
    text: ['str', STRING],
    html: ['str', STRING],
    selection: ['str', STRING],
    date: ['date', DATE],
    datetime: ['datetime', DATETIME],
    float: ['float', FLOAT],
    monetary: ['float', FLOAT],
    json: ['dict', DICT],
};

/**
 * @param {string} fieldType Odoo field type
 * @returns {{type: string, names: string[]}} Python type and its members, none for the types with nothing useful
 */
export function getPythonMembers(fieldType) {
    const [type, names] = MEMBERS[fieldType] ?? ['', []];
    return { type, names };
}

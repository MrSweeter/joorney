// Check what Advanced Code Editor suggests at the cursor and which name it reads there (src/features/advancedCodeEditor).
// Exit code 1 on error.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import configuration from '../../src/features/advancedCodeEditor/configuration.js';
import { CONTEXT, getCompletionContext } from '../../src/features/advancedCodeEditor/page/context.js';
import { readPythonName, readXMLName } from '../../src/features/advancedCodeEditor/page/name_reader.js';
import { getVariables } from '../../src/features/advancedCodeEditor/page/odoo_names.js';
import { getPythonSnippets, getXMLSnippets, toPreview } from '../../src/features/advancedCodeEditor/page/snippets.js';
import { getXMLContext } from '../../src/features/advancedCodeEditor/page/xml_context.js';
import {
    getAllViewAttributes,
    getViewAttributes,
    getViewTags,
    getViewValues,
} from '../../src/features/advancedCodeEditor/page/xml_names.js';
import {
    getExpressionPath,
    getSubViewPath,
    getViewScope,
} from '../../src/features/advancedCodeEditor/page/xml_scope.js';
import { SAMPLE_COMPLETIONS } from '../../src/features/advancedCodeEditor/sample_code.js';
import {
    downloadTheme,
    isDownloadedTheme,
    readThemeStyle,
    THEMES,
} from '../../src/features/advancedCodeEditor/themes.js';
import { isToolNeeded, THEME, TOOL, TOOL_GROUPS, TOOLS } from '../../src/features/advancedCodeEditor/tools.js';

const CASES = {
    [CONTEXT.NAME]: ['', 'rec', 'if record', 'x = env[rec', 'record.name + rec', 'log(', 'myrecord'],
    [CONTEXT.STRING]: ["'abc'.", 'x = "%s".for'],
    [CONTEXT.MODEL]: ['env[name].', 'env[name].sudo().', "env['res.' + name].", "env['../x']."],
    [CONTEXT.ENV]: ['env.', 'x = env.us', 'record.env.', 'partner.env.', 'env(su=True).', 'record.sudo().env.'],
    [CONTEXT.COMMAND]: ['Command.', '[Command.cr'],
    [CONTEXT.LOGGER]: ['_logger.', '_logger.inf'],
    [CONTEXT.MEMBER]: [
        'self.record.',
        'my_record.',
        'myenv.',
        'MyCommand.',
        'x._logger.',
        'self.user.',
        'record.name.strip().',
        "record.mapped('partner_id').",
        "record['partner_id'].",
        'record().',
        'env.context.',
        "env.ref('base.main_company').",
        'env[name].partner_id.',
        '(record).',
        'filtered(lambda r: r.name).',
        ').',
        "').",
        '1.',
        'constructor.',
        // The closest value of a name wins, even unknown
        'record = foo()\nrecord.',
        'a = record\na = foo()\na.',
        'a = record if x else user\na.',
        'a = record or user\na.',
        'a = (record)\na.',
        'a, b = record, user\na.',
        'for i, a in enumerate(records):\n    a.',
        'for a in env:\n    a.',
        'for a in range(3):\n    a.',
        'a = a.',
        'a = b\nb = a\na.',
        'a = record\nsorted(x, key=lambda a: a.',
        'a = record\nrecords.filtered(lambda a, b: a.',
        'records.filtered(lambda r: r.name)\nr.',
        '[r for r in records]\nr.',
        '# See record.',
        // Given by the call, "with", "except" or "import"
        'def f(record):\n    record.',
        'def f(a, record=None, *args):\n    if a:\n        record.',
        'def f(a=(1, 2), record: object = None) -> None:\n    record.',
        'def f(record):\n    foo(\nrecord.',
        'def f(record): record.',
        'def f(record): p = record.partner_id; p.',
        'def f(record):\n\n    p = record.partner_id\n    p.',
        'def f(record):\n    for a in record.line_ids:\n        a.',
        'def f(record):\n    def g(b):\n        return b\n    record.',
        'a = record.partner_id\ndef f(a):\n    a.',
        'def record():\n    pass\nrecord.',
        'def f():\n    a = record\na.',
        'with foo() as record:\n    record.',
        'with foo() as (a, record):\n    record.',
        'try:\n    pass\nexcept Exception as record:\n    record.',
        'import user\nuser.',
        'from foo import a, user\nuser.',
        'class user:\n    pass\nuser.',
        'del record\nrecord.',
        'del a, record\nrecord.',
        // Targets of any shape
        '(a, user) = foo()\nuser.',
        '[a, user] = foo()\nuser.',
        'a, (b, user) = foo()\nuser.',
        'a[0], user = foo()\nuser.',
        'user, = foo()\nuser.',
        'x = a, user = foo()\nuser.',
        'if x: (a, user) = foo()\nuser.',
        'for i, (record, x) in foo():\n    record.',
        'for i, (a, (record, x)) in foo():\n    record.',
        'with foo() as (a, (b, record)):\n    record.',
        'def f(a=foo(b, (1, 2)), record=None):\n    record.',
        "def f(a=')', record=None):\n    record.",
        'def f(a=foo(bar(1)), record=None):\n    record.',
        // It depends on the "if"
        'if x:\n    a = user\nelif y:\n    a = user\nelse:\n    a = foo()\na.',
        'try:\n    a = record\nexcept Exception:\n    a = foo()\na.',
        'if x:\n    a = record\nelse:\n    a = env\na.',
        // More paths than Odoo is asked for
        `${'abcdef'.replace(/./g, 'if x:\n    a = record.$&\n')}a.`,
        // A lambda without brackets around it
        'f = lambda record: record.',
        'a = record\nf = lambda b, a: a.',
        'f = lambda record: foo(record.',
        'f = lambda a: lambda record: record.',
        'a = False\na.',
        'record = None\nrecord.',
    ],
};

// Line: model (none for the one of the action), then the fields crossed from it. The other values after "/"
const RECORD_PATHS = {
    'record.': '',
    'record.na': '',
    'if records.': '',
    'model.sea': '',
    'foo(record.': '',
    '[r for r in records.': '',
    'record.name.': ' name',
    'x = record.partner_id.na': ' partner_id',
    'record.partner_id.country_id.code.up': ' partner_id country_id code',
    // Another model than the one of the action
    'user.': 'res.users',
    'env.user.': 'res.users',
    'record.env.user.partner_id.': 'res.users partner_id',
    'env.company.cur': 'res.company',
    'env.companies[0].': 'res.company',
    "env['res.partner'].": 'res.partner',
    'env["res.partner"].sea': 'res.partner',
    "partner.env['res.partner'].": 'res.partner',
    "env['res.partner'].parent_id.": 'res.partner parent_id',
    // Same model after a method or an index
    'records[0].': '',
    'records[:1].partner_id.': ' partner_id',
    'record.name[:3].': ' name',
    'record.sudo().': '',
    'record.sudo().partner_id.with_context(lang="fr_FR").na': ' partner_id',
    'records.filtered(lambda r: r.name).sorted()[-1].': '',
    "env['res.partner'].search([('name', '=', 'a)')], limit=1).": 'res.partner',
    "env['res.partner'].search([('name', '=', 'it\\'s')]).": 'res.partner',
    "env['res.partner'].create({'name': record.name}).": 'res.partner',
    // Over several lines
    'x = 1\nrecord.': '',
    "env['res.partner'].search([\n    ('name', '=', 'a'),\n], limit=1).": 'res.partner',
    'records.filtered(\n    lambda r: r.name\n).partner_id.na': ' partner_id',
    "records.filtered(\n    # don't keep (all\n    lambda r: r.name\n).": '',
    '(\n    records\n    .sudo()\n    .partner_id\n    .': ' partner_id',
    'x = record \\\n    .partner_id.': ' partner_id',
    'foo.\nrecord.': '',
    // Variables
    'partner = record.partner_id\npartner.': ' partner_id',
    'partner = record.partner_id\npartner.country_id.co': ' partner_id country_id',
    'partner: object = record.partner_id\npartner.': ' partner_id',
    'name = record.name\nname.': ' name',
    "partners = env['res.partner'].search([\n    ('a', '=', 1),\n])\npartners[0].": 'res.partner',
    "Partner = env['res.partner']; Partner.": 'res.partner',
    "a = env\na['res.partner'].": 'res.partner',
    'a = record\nb = a.partner_id\nc = b.sudo()\nc.': ' partner_id',
    'partner = record.partner_id\npartner = partner.': ' partner_id',
    'record = record.partner_id\nrecord = record.parent_id\nrecord.': ' partner_id parent_id',
    'a = user\na = record\na.': '',
    'if record:\n    a = record.partner_id\n    a.': ' partner_id',
    'if record: a = record.partner_id\na.': ' partner_id',
    'if (a := record.partner_id) and a.': ' partner_id',
    'a = record.partner_id\na.name = "x"\na.': ' partner_id',
    'a = record.partner_id\na |= record.other_id\na.': ' partner_id',
    'a = record.partner_id\nfoo(\n    a=1,\n)\na.': ' partner_id',
    'a = record.partner_id\nif a == user:\n    a.': ' partner_id',
    'a = record.partner_id\n# a = user\na.': ' partner_id',
    'a = record.partner_id\nb = """\na = user\n"""\na.': ' partner_id',
    // Functions: only their own names are unknown, only inside
    'def f(record):\n    pass\nrecord.': '',
    'def f(record):\n    return record.name\n\n\nif x:\n    record.': '',
    'def f(record): return record\nrecord.': '',
    'def f(a):\n    record.': '',
    'def f(a):\n    b = record.partner_id\n    b.': ' partner_id',
    'def f(a):\n    a = record.partner_id\n    a.': ' partner_id',
    'a = record.partner_id\ndef f():\n    a.': ' partner_id',
    'a = record.partner_id\ndef f():\n    a = user\na.': ' partner_id',
    'if x:\n    def f(record):\n        pass\n    record.': '',
    'with foo() as a, bar(record.': '',
    // Loops
    'for rec in records:\n    rec.': '',
    'for rec in records: rec.': '',
    'for rec in records.sudo():\n    for line in rec.line_ids:\n        line.product_id.': ' line_ids product_id',
    'for rec in records.filtered(lambda r: r.name):\n    rec.': '',
    'for a in records:\n    pass\na.': '',
    '[r for r in records if r.': '',
    '[l.name for r in records for l in r.line_ids if l.': ' line_ids',
    // Lambdas
    'records.filtered(lambda r: r.': '',
    'records.filtered(\n    lambda r: r.name and r.partner_id.': ' partner_id',
    'record.line_ids.sorted(key=lambda l: l.': ' line_ids',
    "env['res.partner'].search([]).mapped(lambda p: (p.": 'res.partner',
    'records.filtered(lambda r: r.line_ids.filtered(lambda l: l.a == r.': '',
    'records.filtered(lambda r: r.line_ids.filtered(lambda r: r.': ' line_ids',
    'r = record.partner_id\nrecords.filtered(lambda r: r.name)\nr.': ' partner_id',
    // Targets of any shape
    'x = a = record.partner_id\na.': ' partner_id',
    'x = a = record.partner_id\nx.': ' partner_id',
    'a, b = x = record.partner_id\nx.': ' partner_id',
    'foo(\n    (1, 2), record=1)\nrecord.': '',
    "record['a'] = user\nrecord.": '',
    'record.a, b = foo()\nrecord.': '',
    'x[record] = foo()\nrecord.': '',
    'x = record == user\nrecord.': '',
    'del record.name\nrecord.': '',
    'del record[0], a\nrecord.': '',
    'def f(record, a=record.': '',
    'def f(a, b=(1, record)):\n    record.': '',
    // After an "if", when every value it may have is the same
    'if x:\n    a = record.partner_id\nelse:\n    a = record.partner_id.sudo()\na.': ' partner_id',
    'partner = False\nif x:\n    partner = record.partner_id\npartner.': ' partner_id',
    'partner = None\nfor rec in records:\n    if x:\n        partner = rec.partner_id\npartner.': ' partner_id',
    'if x:\n    a = record.partner_id\nelse:\n    a = False\na.': ' partner_id',
    'if x:\n    record = record.sudo()\nrecord.': '',
    'for rec in records:\n    a = rec.partner_id\na.': ' partner_id',
    // Several values: Odoo tells if they have the same model
    'if x:\n    a = record\nelse:\n    a = user\na.': 'res.users / ',
    'a = user\nif x:\n    a = record\na.': ' / res.users',
    'a = user\nif x: a = record\na.': ' / res.users',
    'if x:\n    record = user\nrecord.': 'res.users / ',
    'if x:\n    a = record\nelse:\n    a = user\nif y:\n    a.': 'res.users / ',
    "a = record.partner_id\nif not a:\n    a = env['res.partner'].create({})\na.": 'res.partner /  partner_id',
    'a = user\nif x:\n    a = record\nb = a.sudo().partner_id\nb.name.': ' partner_id name / res.users partner_id name',
    'a = user\nif x:\n    a = record\nfor b in a:\n    b.': ' / res.users',
    'a = user\nif x:\n    a = record\na.filtered(lambda r: r.': ' / res.users',
    'if x:\n    a = record\nelse:\n    a = user\nif y:\n    a = record\na.': ' / res.users',
    // Even after a function
    'a = user\nif x:\n    a = record\nb = a\ndef f():\n    return 1\nb.': ' / res.users',
    'a = user\nif x:\n    a = record\nclass f:\n    b = 1\n\n\na.': ' / res.users',
    // ":=" may not run
    'a = user\nif x:\n    pass\nelif (a := record):\n    pass\na.': ' / res.users',
    'a = user\nx and (a := record)\na.': ' / res.users',
    'a = user\nif x and (a := record):\n    pass\na.': ' / res.users',
    'a = user\nif (\n    x\n    and (a := record)\n):\n    pass\na.': ' / res.users',
    'a = user\nif (a := record):\n    a.': '',
    'a = user\nwhile (a := record):\n    a.': '',
    // The other branches of the same "if"
    'a = user\nif x:\n    a = record\nelse:\n    a.': 'res.users',
    'a = user\nif x:\n    a = record\nelif y:\n    a = record.a\nelse:\n    b = 1\n    a.': 'res.users',
    'a = user\nif x:\n    a = record\nelse:\n    if y:\n        a = record.a\n    else:\n        a.': 'res.users',
    'a = user\nif x: a = record\nelse: a.': 'res.users',
    'a = user\nif y:\n    a = record\nif x:\n    a = record.a\nelse:\n    a.': ' / res.users',
    'a = user\nfor b in x:\n    a = record\nelse:\n    a.': ' / res.users',
    'a = user\ntry:\n    a = record\nexcept Exception:\n    a.': ' / res.users',
    'a = user\ntry:\n    a = record\nexcept Exception:\n    pass\nelse:\n    a.': ' / res.users',
    // Names of a lambda without brackets end with it
    'f = lambda record: record.name\nrecord.': '',
    'f = lambda record: record.name; record.': '',
    // The last value of a block replaces those before it
    'if x:\n    a = user\n    a = record\na.': '',
    'if x: a = user; a = record\na.': '',
    'if x:\n    if y:\n        a = user\n    a = record\na.': '',
    'if x:\n    a = record\nelse:\n    a = user\na = record.partner_id\na.': ' partner_id',
    'a = user\nif x:\n    a = record\n    a.': '',
    'a = user\nif x:\n    a = record\n    foo(\n1)\n    a.': '',
    'if (a := record.partner_id) and foo(\n1):\n    a.': ' partner_id',
};

// The cursor is "|": the loop of a comprehension is written after its names
const COMPREHENSIONS = {
    "[record.| for record in env['res.partner'].search([])]": 'record res.partner',
    '[r.na|me for r in record.line_ids]': 'record line_ids',
    '[record.| for record in record.line_ids]': 'record line_ids',
    '{r.id: r.| for r in record.line_ids if r.name}': 'record line_ids',
    'sum(r.|\n    for r in record.line_ids\n)': 'record line_ids',
    '[foo(r.|) for r in record.line_ids]': 'record line_ids',
    '[foo(r.|, [a for a in x]) for r in record.line_ids]': 'record line_ids',
    '[l.| for r in records for l in r.line_ids]': 'record line_ids',
    "[r.| for r in record.line_ids if r.name != ']']": 'record line_ids',
    '[r.| for r in record.line_ids  # not )\n]': 'record line_ids',
    '[r.filtered(lambda r: r.|) for r in record.line_ids]': 'record line_ids',
    '[[l.| for l in r.line_ids] for r in record.partner_id]': 'record partner_id line_ids',
    '[record.| for i, record in enumerate(x)]': 'member',
    '[record.| for record in range(3)]': 'member',
    // Not the loop of the name
    '[record.|]\nfor record in x:\n    pass': 'record',
    '[record.|, 1]': 'record',
    'foo(record.|\nfor record in x:\n    pass': 'record',
    '[a for a in record.| for record in x]': 'record',
    'foo(record.|, [record for record in x])': 'record',
    'record.|\n[record for record in x]': 'record',
};
for (const [marked, expected] of Object.entries(COMPREHENSIONS)) {
    const { type, model, path = [] } = getCompletionContext(...marked.split('|'));
    assert.equal([type, model, ...path].filter(Boolean).join(' '), expected, `context of '${marked}'`);
}

// Each value read from all those before it: without memory, the time would double with each "if"
const REPEATED = `a = record\n${'if x:\n    a = a.sudo()\n'.repeat(25)}a.`;
assert.deepEqual(getCompletionContext(REPEATED), { type: CONTEXT.RECORD, path: [] }, 'value after many "if"');
const LONG = `a = record\n${'a = a.sudo()\n'.repeat(5000)}a.`;
assert.deepEqual(getCompletionContext(LONG), { type: CONTEXT.MEMBER }, 'value after too many others');

for (const [context, lines] of Object.entries(CASES)) {
    for (const line of lines) assert.deepEqual(getCompletionContext(line), { type: context }, `context of '${line}'`);
}
for (const [line, expected] of Object.entries(RECORD_PATHS)) {
    const { type, others = [], ...value } = getCompletionContext(line);
    assert.equal(type, CONTEXT.RECORD, `context of '${line}'`);
    const values = [value, ...others].map(({ model = '', path }) => [model, ...path].join(' '));
    assert.equal(values.join(' / '), expected, `model and path of '${line}'`);
}

// The cursor is "|". Expected: type, tag, what is typed (tag, attribute, value), parents
const XML_CASES = {
    // Where nothing can be suggested
    '|': 'none',
    'text |': 'none',
    '<form>text |</form>': 'none',
    '<!-- <field na| -->': 'none',
    '<!-- unfinished <field na|': 'none',
    '<?xml ver|sion="1.0"?>': 'none',
    '<script>if (a <b|) {}</script>': 'none',
    '<field name="a"|/>': 'none',
    '<field name=|': 'none',
    '<field name="a"/|>': 'none',
    // Tags
    '<|': 'tag []',
    '<fie|': 'tag [fie]',
    '<form><|</form>': 'tag [] form',
    '<form>\n  <fie|\n</form>': 'tag [fie] form',
    '<form><!-- <list> --><|': 'tag [] form',
    '<form><field name="a"/><br><|': 'tag [] form',
    '<form><group></group><|': 'tag [] form',
    '<form><group><b></group><|': 'tag [] form',
    '<div><script>a < b</script><|': 'tag [] div',
    '<list decoration-info="a &gt; b" string="x > y"><|': 'tag [] list',
    '</|': 'closing_tag []',
    '<form><group></gr|': 'closing_tag [gr] form,group',
    // Attributes
    '<field |': 'attribute field []',
    '<field |/>': 'attribute field []',
    '<field wid|': 'attribute field [wid]',
    '<field name="a" |>': 'attribute field [] name',
    '<field name="a" decoration-|': 'attribute field [decoration-] name',
    '<field\n    name="a"\n    |\n/>': 'attribute field [] name',
    '<field | name="a"/>': 'attribute field [] name',
    '<field wid|get="x" name="a"/>': 'attribute field [wid] name',
    '<form><field |\n<field name="b"/></form>': 'attribute field [] form',
    // Values
    '<div class="|"': 'value div class=[]',
    '<div class="|': 'value div class=[]',
    "<div class='a |b'": 'value div class=[a ]',
    '<field widget="|" name="a"/>': 'value field widget=[] name,widget',
    '<field name="|\n<field name="b"/>': 'value field name=[]',
    '<field invisible="state != \'a\' and |"/>': "value field invisible=[state != 'a' and ]",
    '<field name = "a|"/>': 'value field name=[a]',
    // An unfinished tag is not a parent, and does not hide what follows
    '<form><field name="\n<group><|': 'tag [] form,group',
    '<form><field name="a"\n<group><|': 'tag [] form,group',
};

function describe({ type, tag, prefix, attribute, value, attributes = {}, parents = [] }) {
    const names = Object.keys(attributes).sort();
    const typed = attribute ? `${attribute}=[${value}]` : prefix !== undefined && `[${prefix}]`;
    const around = [
        ...parents.map((parent) => parent.tag),
        ...names.filter((name) => names.length > 1 || name !== attribute),
    ];
    return [type, tag, typed, around.join(',')].filter(Boolean).join(' ');
}

for (const [text, expected] of Object.entries(XML_CASES)) {
    const context = getXMLContext(text.replace('|', ''), text.indexOf('|'));
    assert.equal(describe(context), expected, `context of '${text}'`);
}

// Fields crossed from the model of the view to the one whose fields are suggested, "none" where no field is
const XML_PATHS = {
    // Sub-views
    '<form><field name="|"/></form>': '',
    '<form><field name="line_ids"><list><field name="|"/></list></field></form>': 'line_ids',
    '<field name="line_ids" position="after"><field name="|"/></field>': '',
    '<list><groupby name="partner_id"><field name="|"/></groupby></list>': 'partner_id',
    '<xpath expr="//field[@name=\'line_ids\']/list"><field name="|"/></xpath>': 'line_ids',
    '<xpath expr="//field[@name=\'line_ids\']//field[@name=\'price\']" position="after"><field name="|"/></xpath>':
        'line_ids',
    '<xpath expr="//field[@name=&quot;line_ids&quot;]/list" position="inside"><field name="|"/></xpath>': 'line_ids',
    '<xpath expr="//field[@name=\'a_ids\'][1]/list/field[@name=\'b_ids\']/form"><field name="|"/></xpath>':
        'a_ids b_ids',
    '<xpath expr="//field[@name=\'partner_id\']" position="after"><field name="|"/></xpath>': '',
    '<xpath expr="//field[@name=\'partner_id\']/.." position="inside"><field name="|"/></xpath>': '',
    '<xpath expr="//field[@name=\'a\']/following-sibling::group" position="inside"><field name="|"/></xpath>': '',
    '<xpath expr="//page[@name=\'other\']/group"><field name="|"/></xpath>': '',
    // Expressions
    '<field name="a" invisible="|"/>': '',
    '<field name="a" invisible="not par|"/>': '',
    '<field name="a" invisible="partner_id.na|"/>': 'partner_id',
    '<field name="a" invisible="state == \'dr|\'"/>': 'none',
    '<field name="a" invisible="state in (\'draft\', \'se|"/>': 'none',
    '<field name="a" invisible="state == \'draft\' and na|"/>': '',
    '<field name="line_ids"><list><field name="a" readonly="parent.st|"/></list></field>': '',
    '<field name="line_ids"><list><field name="a" readonly="parent.partner_id.|"/></list></field>': 'partner_id',
    // Domains: the related model on the left for a field, the current one on the right
    '<field name="partner_id" domain="[(\'|"/>': 'partner_id',
    '<field name="partner_id" domain="[(\'country_id.co|"/>': 'partner_id country_id',
    "<field name=\"partner_id\" domain=\"[('a', '=', 1), ('na|\"/>": 'partner_id',
    '<field name="partner_id" domain="[\'!\', (\'na|"/>': 'partner_id',
    '<field name="partner_id" domain="[\'!|"/>': 'none',
    '<field name="partner_id" domain="[[\'na|"/>': 'partner_id',
    '<field name="partner_id" domain="[(&quot;na|"/>': 'partner_id',
    '<field name="partner_id" domain="[(\'a\', \'|"/>': 'none',
    "<field name=\"partner_id\" domain=\"[('a', '=', 'b|\"/>": 'none',
    "<field name=\"partner_id\" domain=\"[('a', 'in', ['b|\"/>": 'none',
    "<field name=\"partner_id\" domain=\"[('a', 'in', ('b|\"/>": 'none',
    "<field name=\"partner_id\" domain=\"[['a', 'in', ['b|\"/>": 'none',
    '<field name="partner_id" domain="[(\'a\', \'=\', comp|"/>': '',
    "<field name=\"partner_id\" domain=\"[('line_ids', 'any', [('na|\"/>": 'partner_id line_ids',
    "<field name=\"partner_id\" domain=\"[('a', '=', 1)] if x else [('na|\"/>": 'partner_id',
    '<filter name="a" domain="[(\'na|"/>': '',
    '<field name="partner_id" filter_domain="[(\'na|"/>': '',
    '<field name="line_ids"><list><field name="tax_id" domain="[(\'na|"/></list></field>': 'line_ids tax_id',
    '<filter name="a" context="{\'group_by\': \'par|"/>': '',
    "<filter name=\"a\" context=\"{'group_by': ['a', 'partner_id.|\"/>": 'partner_id',
    '<filter name="a" context="{\'group_by\': \'date:mo|"/>': 'none',
    '<field name="a" context="{\'default_na|"/>': 'none',
    '<field name="a" context="{\'default_name\': na|"/>': '',
};

for (const [text, expected] of Object.entries(XML_PATHS)) {
    const context = getXMLContext(text.replace('|', ''), text.indexOf('|'));
    const subViewPath = getSubViewPath(context.parents);
    const path = context.attribute === 'name' ? subViewPath : getExpressionPath(context, subViewPath);
    assert.equal(path?.join(' ') ?? 'none', expected, `path of '${text}'`);
}

// What an inherited view must have for these paths to be right: its type, then a field of its model
const XML_SCOPES = {
    '<form><field name="line_ids"><list><field name="|"/></list></field></form>': 'none',
    '<field name="price" position="after"><field name="|"/></field>': '/ price',
    '<data><field name="price" position="after"><group><field name="|"/></group></field></data>': '/ price',
    '<list position="inside"><field name="|"/></list>': 'list /',
    '<group name="a" position="inside"><field name="|"/></group>': 'none',
    '<xpath expr="//list/field[@name=\'price\']" position="after"><field name="|"/></xpath>': 'list / price',
    '<xpath expr="/list/field[@name=\'price\']" position="after"><field name="|"/></xpath>': '/ price',
    '<xpath expr="/form/sheet//list" position="inside"><field name="|"/></xpath>': 'list /',
    '<xpath expr="//field[@name=\'line_ids\']/list" position="inside"><field name="|"/></xpath>': '/',
    '<xpath expr="//field[@name=\'line_ids\']/list/field[@name=\'price\']" position="after"><field name="|"/></xpath>':
        '/ line_ids price',
    '<xpath expr="//field[@name=&quot;price&quot;]/.." position="inside"><field name="|"/></xpath>': '/ price',
    '<xpath expr="//page[@name=\'list\']" position="inside"><field name="|"/></xpath>': '/',
};
for (const [text, expected] of Object.entries(XML_SCOPES)) {
    const scope = getViewScope(getXMLContext(text.replace('|', ''), text.indexOf('|')).parents);
    const { path = [], name } = scope?.anchor ?? {};
    const found = scope ? [...scope.roots, '/', ...path, name].filter(Boolean).join(' ') : 'none';
    assert.equal(found, expected, `scope of '${text}'`);
}

// Tag around the cursor: is a view suggested in it?
const SUB_VIEW_TAGS = [
    [{ tag: 'field', attributes: { name: 'line_ids' } }, true],
    [{ tag: 'field', attributes: { name: 'line_ids', position: 'after' } }, false],
    [{ tag: 'group', attributes: {} }, false],
    [undefined, true],
];
for (const [parent, expected] of SUB_VIEW_TAGS) {
    assert.equal(getViewTags(parent).view.includes('list'), expected, `<list> in ${JSON.stringify(parent)}`);
}

// What only some versions have: [version, BinaryBytes, dialog_size]
const VERSIONS = [
    ['18.0', false, false],
    ['19.2', false, false],
    ['19.3', true, false],
    ['19.4', true, false],
    ['20.0', true, true],
    ['20.2', true, true],
];
for (const [version, hasBinaryBytes, hasDialogSize] of VERSIONS) {
    assert.equal(getVariables(version).includes('BinaryBytes'), hasBinaryBytes, `BinaryBytes in ${version}`);
    assert.equal(
        getViewAttributes('form', version).includes('dialog_size'),
        hasDialogSize,
        `dialog_size in ${version}`
    );
    assert.equal(getAllViewAttributes(version).includes('dialog_size'), hasDialogSize, `<attribute> in ${version}`);
}
assert.ok(getViewValues('form', 'dialog_size').includes('md'), 'values of dialog_size');

// Line before the cursor: snippets offered (+) and not offered (-)
const PYTHON_SNIPPETS = {
    '': '+err +search',
    '    no': '+notif +ref',
    'partners = se': '+search -notif -err',
    'if ref': '+ref -forrec',
};
for (const [line, expected] of Object.entries(PYTHON_SNIPPETS)) checkSnippets(getPythonSnippets(line), expected, line);
checkSnippets(getPythonSnippets('', true), '+search -err -notif', 'expression');

const XML_SNIPPETS = {
    '<|': '+xpath-after +field-invisible',
    '<data><|': '+xpath-after',
    '<form><|': '+group-2 +button-object +field-list -page -filter -xpath-after',
    '<form><notebook><|': '+page',
    '<list><|': '+field-invisible +button-object -group-2 -field-list',
    '<search><|': '+filter +filter-group -button-object',
    // An inherited view does not say what is around
    '<xpath expr="//notebook" position="inside"><|': '+page +filter +group-2 -xpath-after',
    '<field name="a" position="after"><|': '+field-invisible +button-stat -xpath-after',
    '<xpath expr="//sheet" position="inside"><group><|': '+group-2 +field-invisible -page',
};
for (const [marked, expected] of Object.entries(XML_SNIPPETS)) {
    const offset = marked.indexOf('|');
    const { parents } = getXMLContext(marked.replace('|', ''), offset);
    checkSnippets(getXMLSnippets(parents), expected, marked);
}

function checkSnippets(snippets, expected, label) {
    const names = snippets.map(({ name }) => name);
    for (const [, sign, name] of expected.matchAll(/([+-])(\S+)/g)) {
        assert.equal(names.includes(name), sign === '+', `snippet ${name} after '${label}'`);
    }
    for (const { name, content } of snippets) {
        assert.doesNotMatch(toPreview(content), /\$|undefined/, `preview of ${name}`);
    }
}

// The mouse is on "|". Expected: kind, name, model (none for the one of the action or view), fields crossed from it, then
// the other values after "/"
const PYTHON_NAMES = {
    'record.part|ner_id.name': 'field_or_method partner_id',
    'record.|partner_id': 'field_or_method partner_id',
    'record.partner_id|': 'field_or_method partner_id',
    'record.partner_id.na|me': 'field_or_method name partner_id',
    "env['res.partner'].sea|rch([])": 'field_or_method search res.partner',
    'records\\\n    .partner_id\\\n    .na|me': 'field_or_method name partner_id',
    'rec|ord.name': 'variable record',
    'env.us|er.name': 'variable user res.users',
    'a = record.partner_id\nb = |a': 'variable a partner_id',
    'for rec in rec|ords:': 'variable records',
    'for rec in records:\n    re|c.name': 'variable rec',
    'records.filtered(lambda r: |r.name)': 'variable r',
    "env['res.par|tner'].search([])": 'model res.partner',
    'env["|res.partner"]': 'model res.partner',
    "env.ref('base.gro|up_user')": 'xml_id base.group_user',
    // Nothing of Odoo there
    '|': 'none',
    'record |= other': 'none',
    'i|f record:': 'none',
    'foo.ba|r': 'none',
    'record.name + 1|2': 'none',
    '# record.na|me': 'none',
    '# record.name|': 'none',
    "x = 'record.na|me'": 'none',
    '"""\nrecord.na|me\n"""': 'none',
    "foo['res.par|tner']": 'none',
    "env.ref('gro|up_user')": 'none',
    'e|nv.user': 'none',
    // It held something else before
    'rec|ord = foo()': 'none',
    'foo(us|er=1)': 'none',
    'for us|er in records:': 'none',
    'records.filtered(lambda us|er: True)': 'none',
    'def f(a, rec|ord):\n    pass': 'none',
    'def f(a, **rec|ord):\n    pass': 'none',
    'def rec|ord():\n    pass': 'none',
    'with foo() as rec|ord:': 'none',
    'import us|er': 'none',
    'def f(record):\n    return rec|ord.name': 'none',
    'def f(record):\n    return record.na|me': 'none',
    'def f(a=rec|ord):\n    pass': 'variable record',
    'def f(a=(1, 2), rec|ord=None):\n    pass': 'none',
    'class us|er:\n    pass': 'none',
    'a, us|er = foo()': 'none',
    'us|er, a = foo()': 'none',
    '(a, us|er) = foo()': 'none',
    'us|er = x = foo()': 'none',
    'for i, (rec|ord, x) in foo():': 'none',
    'with foo() as (a, rec|ord):': 'none',
    // It only looks so
    'vals[rec|ord] = foo()': 'variable record',
    'foo(\n    rec|ord, a=1)': 'variable record',
    'for a in rec|ord, user:': 'variable record',
    "x = '''(\n'''\na, us|er = foo()": 'none',
    // The loop of a comprehension comes after its names
    "[record.na|me for record in env['res.partner'].search([])]": 'field_or_method name res.partner',
    '[us|er for user in record.line_ids]': 'variable user line_ids',
    '[user for us|er in record.line_ids]': 'none',
    // It depends on the "if"
    'if x:\n    a = record\nelse:\n    a = user\na.na|me': 'field_or_method name res.users / ',
    'if x:\n    a = record\nelse:\n    a = foo()\na.na|me': 'none',
};
const XML_NAMES = {
    '<form><field name="part|ner_id"/></form>': 'field partner_id',
    '<field name="line_ids"><list><field name="pri|ce"/></list></field>': 'field price line_ids',
    '<field name="a" invisible="partner_id.na|me == 1 and b"/>': 'field name partner_id',
    '<field name="a" invisible="partner_id.name == 1 and |b"/>': 'field b',
    '<field name="partner_id" domain="[(\'country|_id\', \'=\', 1)]"/>': 'field country_id partner_id',
    '<list default_order="na|me desc"/>': 'field name',
    '<field name="a" groups="base.group_user,!base.gro|up_system"/>': 'xml_id base.group_system',
    '<button name="action_con|firm" type="object"/>': 'method action_confirm',
    '<button type="action" name="12|3"/>': 'action 123',
    '<button name="%(sale.act|ion_orders)d" type="action"/>': 'xml_id sale.action_orders',
    // Nothing of Odoo there
    '<fie|ld name="a"/>': 'none',
    '<field na|me="a"/>': 'none',
    '<field name="a" string="partner|_id"/>': 'none',
    '<field name="a" invisible="state == \'dra|ft\'"/>': 'none',
    '<!-- <field name="part|ner_id"/> -->': 'none',
    '<form>partner|_id</form>': 'none',
};
const describeName = ({ kind, name, model, path = [], others = [] } = { kind: 'none' }) =>
    [
        [kind, name, model, ...path].filter(Boolean).join(' '),
        ...others.map((other) => [other.model, ...other.path].filter(Boolean).join(' ')),
    ].join(' / ');
for (const [names, read] of [
    [PYTHON_NAMES, readPythonName],
    [XML_NAMES, readXMLName],
]) {
    for (const [marked, expected] of Object.entries(names)) {
        const code = marked.replace('|', '');
        const name = read(code, marked.indexOf('|'));
        assert.equal(describeName(name), expected, `name in '${marked}'`);
        if (name) assert.equal(code.slice(name.start, name.end), name.name, `place of the name in '${marked}'`);
    }
}

const { cssClass, cssText } = readThemeStyle(
    '.ace-one-dark .ace_gutter {\n    color: #6a6f7a\n}\n.ace-one-dark .ace_indent-guide {\n    background: url("../one_dark-1.png") right repeat-y;\n    color: red\n}\n'
);
assert.equal(cssClass, 'ace-one-dark');
assert.ok(cssText.includes('color: #6a6f7a') && cssText.includes('color: red'), 'style of the theme');
assert.ok(!cssText.includes('url('), 'image of the theme');
const BAD_THEMES = [
    '',
    '<html></html>',
    '.ace-a { color: red } @import "https://a.com/b.css";',
    '.ace-a { background: url(https://a.com/b.png) }',
    '.ace-a { background: red URL("//a.com/b.png") }',
    '.ace-a { background: u\\72l(https://a.com/b.png) }',
    '.ace-a { color: red } @\\69mport "https://a.com/b.css";',
];
for (const css of BAD_THEMES) assert.throws(() => readThemeStyle(css), `theme '${css}'`);
assert.equal(new Set(THEMES.map(({ id }) => id)).size, THEMES.length, 'two themes with the same id');
for (const { id } of THEMES) assert.match(id, /^[a-z\d_]+$/, 'id of a theme');
assert.ok(!isDownloadedTheme(THEME.ODOO) && !isDownloadedTheme(THEME.MONOKAI), 'themes of Odoo');

const requests = [];
let status = 200;
globalThis.fetch = async (url, options) => {
    requests.push({ url, ...options });
    return new Response('.ace-dracula { color: red }', { status });
};
const downloaded = await downloadTheme('dracula');
assert.deepEqual(downloaded, { cssClass: 'ace-dracula', cssText: '.ace-dracula { color: red }', isDark: true });
assert.ok(requests[0].url.endsWith('/css/theme/dracula.css'), 'address of the theme');
assert.ok(requests[0].signal instanceof AbortSignal, 'a download without end');
status = 404;
await assert.rejects(downloadTheme('dracula'), /HTTP 404/);
for (const id of [THEME.MONOKAI, '../dracula']) await assert.rejects(downloadTheme(id), /Unknown theme/);
assert.equal(requests.length, 2, 'unknown theme asked');

const search = TOOLS.find(({ id }) => id === TOOL.SEARCH);
for (const [version, isNeeded] of Object.entries({ '18.0': true, 19.3: true, 19.4: false, '20.0': false })) {
    assert.equal(isToolNeeded(search, version), isNeeded, `search of Joorney in ${version}`);
    assert.ok(isToolNeeded({}, version), `other tools in ${version}`);
}

// The options page
assert.deepEqual(
    TOOL_GROUPS.flatMap(({ tools }) => tools).sort(),
    TOOLS.map(({ id }) => id).sort(),
    'each tool in one group'
);
const { typed, variables, snippets } = SAMPLE_COMPLETIONS;
const snippetNames = getPythonSnippets(`    ${typed}`).map(({ name }) => name);
for (const name of snippets) assert.ok(snippetNames.includes(name), `snippet ${name} of the sample`);
for (const name of variables) assert.ok(getVariables('18.0').includes(name), `variable ${name} of the sample`);
for (const name of [...snippets, ...variables]) assert.ok(name.startsWith(typed), `${name} for "${typed}"`);

const { web_accessible_resources: resources } = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
for (const { id, setting, files } of TOOLS) {
    assert.equal(configuration.defaultSettings[setting], true, `default setting of ${id}`);
    for (const file of files) {
        assert.ok(fs.existsSync(file), `${file} of ${id}`);
        assert.ok(resources[0].resources.includes(file), `${file} in the manifest`);
    }
}

const count = [
    Object.values(CASES).flat(),
    Object.keys(RECORD_PATHS),
    Object.keys(COMPREHENSIONS),
    Object.keys(XML_CASES),
    Object.keys(XML_PATHS),
    Object.keys(XML_SCOPES),
    SUB_VIEW_TAGS,
    VERSIONS,
    Object.keys(PYTHON_SNIPPETS),
    Object.keys(XML_SNIPPETS),
    Object.keys(PYTHON_NAMES),
    Object.keys(XML_NAMES),
    BAD_THEMES,
    TOOLS,
].flat().length;
console.info(`${count} completion cases checked`);

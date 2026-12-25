// Checks a value against a JSON schema. Covers only the keywords that build-schema.mjs uses, so that
// the exported script has no dependency. The tests compare it with ajv on the same files.
const IGNORED = new Set(['$schema', '$id', '$defs', 'title', 'description']);
const KNOWN = new Set(['$ref', 'type', 'const', 'enum', 'not', 'if', 'then', 'pattern', 'minLength', 'items', 'minItems',
  'uniqueItems', 'properties', 'required', 'additionalProperties', 'propertyNames', 'minProperties']);
const typeOf = v => v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Messages such as "/fonts/base/weights must not be empty". An empty list means the value is valid. */
export function validate(root, value) {
  const visit = (schema, v, path) => {
    if (schema === false) return [`${path || '/'} is not allowed`];
    if (schema === true) return [];
    const unknown = Object.keys(schema).find(k => !IGNORED.has(k) && !KNOWN.has(k));
    if (unknown) throw new Error(`validate.mjs does not know the keyword "${unknown}"`);
    const errors = [];
    const fail = message => errors.push(`${path || '/'} ${message}`);
    const passes = (s, x) => !visit(s, x, path).length;

    if (schema.$ref) errors.push(...visit(root.$defs[schema.$ref.replace('#/$defs/', '')], v, path));
    const type = typeOf(v);
    if (schema.type && ![schema.type].flat().includes(type)) {
      fail(`must be ${[schema.type].flat().join(' or ')}`);
      return errors;
    }
    if ('const' in schema && !same(v, schema.const)) fail(`must be ${JSON.stringify(schema.const)}`);
    if (schema.enum && !schema.enum.some(x => same(x, v))) fail(`${JSON.stringify(v)} is not one of the names allowed`);
    if (schema.not && passes(schema.not, v)) fail('has a value that is not allowed');
    if (schema.if && passes(schema.if, v)) errors.push(...visit(schema.then, v, path));
    if (type === 'string') {
      if (schema.pattern && !new RegExp(schema.pattern, 'u').test(v)) fail(`${JSON.stringify(v)} does not match ${schema.pattern}`);
      if (v.length < (schema.minLength ?? 0)) fail('must not be empty');
    }
    if (type === 'array') {
      if (v.length < (schema.minItems ?? 0)) fail('must not be empty');
      if (schema.uniqueItems && new Set(v.map(x => JSON.stringify(x))).size < v.length) fail('must not repeat a value');
      if (schema.items) v.forEach((x, i) => errors.push(...visit(schema.items, x, `${path}/${i}`)));
    }
    if (type === 'object') {
      const keys = Object.keys(v);
      if (keys.length < (schema.minProperties ?? 0)) fail('must not be empty');
      for (const key of schema.required ?? []) if (!Object.hasOwn(v, key)) fail(`needs "${key}"`);
      for (const key of keys) {
        if (schema.propertyNames) errors.push(...visit(schema.propertyNames, key, path));
        const child = Object.hasOwn(schema.properties ?? {}, key) ? schema.properties[key] : schema.additionalProperties;
        if (child !== undefined) errors.push(...visit(child, v[key], `${path}/${key}`));
      }
    }
    return errors;
  };
  return visit(root, value, '');
}

// The naming structures offered for aliases: the three orders given by Nathan Curtis in
// https://medium.com/eightshapes-llc/naming-tokens-in-design-systems-9e86c7444676
//   property-first   color-background-interactive   keeps the category and the property together
//   concept-first    color-interactive-background   keeps what serves one purpose together
//   readable         interactive-background-color   reads like a sentence
// A component token starts with its object and ends with its modifiers: variant, then state. It has no
// concept, so property-first and concept-first give the same component names.
export const STRUCTURES = ['property-first', 'concept-first', 'readable'];

const PROPERTIES = ['background', 'text', 'border', 'icon'];
// Parts of a component, named before the property. Other levels, such as primary or md, are variants.
const ELEMENTS = ['tab', 'cta', 'skeleton', 'fallback'];
const STATE = /^(.+?)-((?:off|on|hover|focus|error|disabled|active|pulse|compact|comfortable)(?:-hover)?)$/;

const join = (...parts) => parts.flat().filter(Boolean).join('-');

function semanticColor(structure, [group, ...rest]) {
  // Mostly one level. An illustration color has two: volume-base.top.
  const item = rest.join('-');
  const [, base, state] = item.match(/^(.+)-(hover|disabled)$/) ?? [, item];
  // Agentica writes both text.primary and brand.primary-text: find the property in either.
  let property, concept;
  if (PROPERTIES.includes(group)) [property, concept] = [group, base];
  else {
    const [, start, end] = base.match(new RegExp(`^(.+)-(${PROPERTIES.join('|')})$`)) ?? [, base];
    [property, concept] = [end, `${group}-${start}`];
  }
  return {
    'property-first': join('color', property, concept, state),
    'concept-first': join('color', concept, property, state),
    readable: join(concept, property, 'color', state),
  }[structure];
}

// Colors aside, the three orders say nothing: Agentica's order is kept, except in "readable".
const READABLE = [
  [/^typography\.fontFamily$/, 'font-family'],
  [/^marketing\.typography\.family$/, 'marketing-font-family'],
  [/^typography\.letter-spacing\.(.+)$/, '$1-letter-spacing'],
  [/^(marketing\.)?typography\.(.+)\.(size|weight|family)$/, '$1$2-font-$3'],
  [/^(marketing\.)?typography\.(.+)$/, '$1$2'],
  [/^marketing\.space\.(.+)$/, 'marketing-$1'],
  [/^fontWeight\.(.+)$/, '$1-font-weight'],
  [/^icon\.size\.(.+)$/, '$1-icon-size'],
  [/^icon\.strokeWidth\.(.+)$/, '$1-icon-stroke-width'],
  [/^layout\.container\.(.+)$/, '$1-container-width'],
  [/^space\.density\.factor\.(.+)$/, '$1-density-factor'],
  [/^space\.(.*layout.*)$/, '$1-space'],
  [/^(?:space|size)\.(.+)$/, '$1'],
  [/^([^.]+)\.(.+)$/, '$2-$1'],
];

function semanticName(structure, path) {
  const [category, ...rest] = path.split('.');
  if (category === 'color') return semanticColor(structure, rest);
  const rule = structure === 'readable' && READABLE.find(([pattern]) => pattern.test(path));
  return (rule ? path.replace(...rule) : path).replaceAll('.', '-');
}

function componentName(structure, path, type, hasVariants) {
  const [component, ...levels] = path.split('.');
  const leaf = levels.pop();
  const isText = levels[0] === 'typography';
  const elements = isText ? levels.slice(1) : levels.filter(level => ELEMENTS.includes(level));
  // "default" only says something next to other variants, as in card (default, elevated, flat).
  const variants = isText ? [] : levels.filter(level => !ELEMENTS.includes(level) && (level !== 'default' || hasVariants(component)));
  let [, property, state] = leaf.match(STATE) ?? [, leaf];
  if (isText && /^(size|weight)$/.test(property)) property = `font-${property}`;
  if (type === 'color') {
    const what = property.replace(/-?color$/, '');
    property = structure === 'readable' ? join(what, 'color') : join('color', what);
  }
  return join(component, elements, property, variants, state);
}

/**
 * Adds to each token its alias in a structure, without the prefix.
 * Takes every token at once, as { level: 'semantic' | 'component', path: 'button.primary.radius', type }.
 */
export function withAliases(structure, tokens) {
  const variants = new Map();
  for (const { level, path } of tokens) {
    const [component, ...rest] = path.split('.');
    if (level !== 'component' || rest.length < 2 || rest[0] === 'typography') continue;
    variants.set(component, (variants.get(component) ?? new Set()).add(rest[0]));
  }
  const hasVariants = component => variants.get(component)?.size > 1;
  return tokens.map(token => ({
    ...token,
    alias: token.level === 'semantic' ? semanticName(structure, token.path) : componentName(structure, token.path, token.type, hasVariants),
  }));
}

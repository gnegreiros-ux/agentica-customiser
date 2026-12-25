// The naming structures offered for aliases.
//   cti         category, type, item           color-background-page   color-background-button-primary-hover
//   bem         block, element, modifier       color-background-page   button-background-primary-hover
//   functional  practical use                  page-background-color   button-primary-color-background-hover
//   concept     concept before property        color-page-background   button-color-background-primary-hover
// The first three: Romina Kavcic, https://thedesignsystem.guide/design-tokens-naming-playbook
// The last one: Nathan Curtis, https://medium.com/eightshapes-llc/naming-tokens-in-design-systems-9e86c7444676
// (object, then category, concept and property, then variant and state).
// The playbook gives C-T-I and BEM the same example, and the semantic names of Agentica already follow
// that order. These two therefore only differ on component tokens.
export const STRUCTURES = ['cti', 'bem', 'functional', 'concept'];

// Properties a semantic color name can start with. Other names start with a concept: action, brand, feedback.
const PROPERTIES = ['background', 'text', 'border', 'icon'];
const STATE = /^(.+?)-((?:off|on|hover|focus|error|disabled|active|pulse|compact|comfortable)(?:-hover)?)$/;

function categoryOf(property, type) {
  if (type === 'color') return 'color';
  if (/^(font|line-height)/.test(property)) return 'typography';
  if (/^(padding|gap)/.test(property)) return 'space';
  if (property.startsWith('radius')) return 'radius';
  return property === 'shadow' ? 'shadow' : 'size';
}

function nameOf(structure, { level, path, type }, hasVariants) {
  const parts = path.split('.');
  if (level === 'semantic') {
    if (structure === 'cti' || structure === 'bem') return parts.join('-');
    const [category, ...name] = parts;
    let state;
    if (category === 'color') {
      const item = name.pop();
      const [, base, end] = item.match(/^(.+)-(hover|disabled)$/) ?? [, item];
      name.push(base);
      state = end;
      if (PROPERTIES.includes(name[0])) name.reverse();
    }
    return (structure === 'functional' ? [...name, category, state] : [category, ...name, state]).filter(Boolean).join('-');
  }
  const component = parts.shift();
  const leaf = parts.pop();
  const isText = parts.includes('typography');
  // "default" only says something next to other variants, as in card (default, elevated, flat).
  const variants = parts.filter(part => (part !== 'default' || hasVariants(component)) && part !== 'typography');
  let [, property, state] = leaf.match(STATE) ?? [, leaf];
  if (isText && /^(size|weight)$/.test(property)) property = `font-${property}`;
  const category = categoryOf(property, type);
  const what = property === category ? [category] : [category, property.replace(/-color$/, '')];
  const name = {
    cti: [...what, component, ...variants, state],
    bem: [component, property, ...variants, state],
    // Padding, radius or font-size already say what they are: only colors name their category.
    functional: [component, ...variants, ...(category === 'color' ? what : [property]), state],
    concept: [component, ...what, ...variants, state],
  }[structure];
  return name.filter(Boolean).join('-');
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
  return tokens.map(token => ({ ...token, alias: nameOf(structure, token, hasVariants) }));
}

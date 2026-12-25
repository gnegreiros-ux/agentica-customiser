// The naming structures offered for aliases, after Romina Kavcic, Design Tokens Naming Playbook:
// https://thedesignsystem.guide/design-tokens-naming-playbook
//   cti         category, type, item           color-background-page   color-background-button-primary-hover
//   bem         block, element, modifier       color-background-page   button-background-primary-hover
//   functional  practical use                  page-background-color   button-primary-color-background-hover
// The playbook gives C-T-I and BEM the same example, and the semantic names of Agentica already follow
// that order. The two structures therefore only differ on component tokens.
export const STRUCTURES = ['cti', 'bem', 'functional'];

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
    if (structure !== 'functional') return parts.join('-');
    const [category, ...rest] = parts;
    // color.background.page → page-background-color. Elsewhere only the category moves.
    return [...(category === 'color' ? rest.reverse() : rest), category].join('-');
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

import { Structure, STRUCTURES, Token, withAliases } from '../../../customisation/naming.mjs';
import NAMES from './tokens.json';

export type { Structure };

/** Every token of Agentica that can have a second name, and the other names its components read. */
export const TOKENS = NAMES.tokens as readonly Token[];

export const isStructure = (value: string): value is Structure =>
  (STRUCTURES as readonly string[]).includes(value);

export const NAMES_OF: Readonly<Record<Structure, string>> = {
  'property-first': 'Property first',
  'concept-first': 'Concept first',
  readable: 'Readable',
};

/** A name written by hand for a token: "cta" for "component.button.primary.background". */
export interface HandName {
  readonly name: string;
  readonly token: string;
}

export const idOf = ({ level, path }: Token): string => `${level}.${path}`;
/** Without the prefix: "semantic-color-text-primary". */
export const cssNameOf = (id: string): string => id.replaceAll('.', '-');

const ALIASES = new Map<Structure, ReadonlyMap<string, string>>();
/** Second name of every token in a structure. */
export function aliasesOf(structure: Structure): ReadonlyMap<string, string> {
  const known = ALIASES.get(structure);
  if (known) return known;
  const aliases = new Map(
    withAliases(structure, TOKENS).map((token) => [idOf(token), token.alias]),
  );
  ALIASES.set(structure, aliases);
  return aliases;
}

const ORIGINALS = new Set([...TOKENS.map((token) => cssNameOf(idOf(token))), ...NAMES.reserved]);
const TOKEN_IDS = new Set(TOKENS.map(idOf));
export const isToken = (id: string): boolean => TOKEN_IDS.has(id);

/** Why a name written by hand cannot be used, or an empty text. Same rules as customisation/apply.mjs. */
export function nameProblem(
  name: string,
  structure: Structure | null,
  others: readonly HandName[],
): string {
  if (!/^[a-z][a-zA-Z0-9]*(-[a-zA-Z0-9]+)*$/.test(name)) {
    return 'Use letters, digits and single hyphens, starting with a lowercase letter.';
  }
  const taken =
    ORIGINALS.has(name) ||
    others.some((other) => other.name === name) ||
    (structure && [...aliasesOf(structure).values()].includes(name));
  return taken ? `“${name}” is already the name of a token. Choose another one.` : '';
}

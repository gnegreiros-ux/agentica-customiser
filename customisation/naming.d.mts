export type Structure = 'property-first' | 'concept-first' | 'readable';
export const STRUCTURES: readonly Structure[];
export interface Token {
  readonly level: 'semantic' | 'component';
  readonly path: string;
  readonly type: string;
}
export function withAliases<T extends Token>(structure: Structure, tokens: readonly T[]): (T & { alias: string })[];

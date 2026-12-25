import LIBRARIES from './libraries.json';

/** Step to hex value: "11" to "#008573". */
export type Scale = Readonly<Record<string, string>>;

export type SourceId = 'radix' | 'tailwind' | 'material' | 'file';

export interface Family {
  /** Unique in the app: "tailwind:violet". */
  readonly id: string;
  readonly source: SourceId;
  readonly name: string;
  readonly light: Scale;
  /** Absent when the source has one scale for both modes. */
  readonly dark?: Scale;
  /** For source "file": where the family comes from. */
  readonly file?: { readonly name: string; readonly type: 'dtcg-file' | 'css-file' };
}

export const LIBRARY_IDS = ['radix', 'tailwind', 'material'] as const;
export const versionOf = (source: Exclude<SourceId, 'file'>): string => LIBRARIES[source].version;
export const libraryName = (source: Exclude<SourceId, 'file'>): string => LIBRARIES[source].name;

export const LIBRARY_FAMILIES: readonly Family[] = LIBRARY_IDS.flatMap((source) =>
  Object.entries(LIBRARIES[source].families as Record<string, { light: Scale; dark?: Scale }>).map(
    ([name, scales]) => ({ id: `${source}:${name}`, source, name, ...scales }),
  ),
);

import { FontChoice } from '../font/font-choice';
import { Sizes } from '../scale/type-scale';

export type Theme = 'light' | 'dark';
/** What the preview opens with. */
export type View = 'identity' | 'typography' | 'palette' | 'roles' | 'names' | 'board';

export interface Identity {
  readonly name: string;
  /** The logo as a data URL. */
  readonly logo: string | null;
  readonly prefix: string;
}

/** The family behind a role, in the theme being shown. */
export interface RoleRamp {
  readonly role: string;
  readonly family: string;
  readonly shades: readonly string[];
}

/** Colors for the theme being shown. */
export interface PreviewColors {
  /** Semantic colors that differ from Agentica: "color.text.primary" to a CSS value. */
  readonly semantic: Readonly<Record<string, string>>;
  /** Component colors pointed at another semantic color, or "transparent". */
  readonly components: Readonly<Record<string, string>>;
  readonly ramps: readonly RoleRamp[];
}

/** A token under its two names, without the prefix. */
export interface TokenName {
  readonly original: string;
  readonly second: string | null;
}

/** Page → iframe. */
export interface PreviewState {
  readonly type: 'preview-state';
  readonly font: FontChoice;
  readonly sizes: Sizes;
  readonly identity: Identity;
  readonly colors: PreviewColors;
  readonly names: readonly TokenName[];
  readonly view: View;
  readonly theme: Theme;
}

/** Iframe → page. */
export type PreviewEvent =
  | { readonly type: 'preview-ready' }
  | { readonly type: 'preview-font'; readonly family: string; readonly loaded: boolean };

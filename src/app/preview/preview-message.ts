import { FontChoice } from '../font/font-choice';
import { Sizes } from '../scale/type-scale';

export type Theme = 'light' | 'dark';
/** What the preview opens with. */
export type View = 'identity' | 'typography';

export interface Identity {
  readonly name: string;
  readonly prefix: string;
}

/** Page → iframe. */
export interface PreviewState {
  readonly type: 'preview-state';
  readonly font: FontChoice;
  readonly sizes: Sizes;
  readonly identity: Identity;
  readonly view: View;
  readonly theme: Theme;
}

/** Iframe → page. */
export type PreviewEvent =
  | { readonly type: 'preview-ready' }
  | { readonly type: 'preview-font'; readonly family: string; readonly loaded: boolean };

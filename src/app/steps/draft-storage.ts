import { Injectable } from '@angular/core';
import { isValidFamily, WEIGHTS } from '../font/font-choice';
import { stylesheetUrl } from '../font/google-fonts';
import type { GoogleFont } from './customisation';

const KEY = 'agentica-customiser-draft';

export interface Draft {
  readonly fields: Record<string, string>;
  readonly googleFont: GoogleFont | null;
  readonly reached: number;
}

/** Keeps the choices in this browser. Font files are left out: they are too large for it. */
@Injectable({ providedIn: 'root' })
export class DraftStorage {
  save(draft: Draft): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(draft));
    } catch {
      // Storage is full or blocked: the app works the same, without a draft.
    }
  }

  /** The stored text can come from an older version or have been edited: nothing in it is trusted. */
  load(): Draft | null {
    try {
      const { fields, googleFont, reached } = JSON.parse(localStorage.getItem(KEY) ?? 'null');
      return {
        fields: Object.fromEntries(
          Object.entries(fields).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
        ),
        googleFont: this.readFont(googleFont),
        reached: Number.isInteger(reached) && reached > 0 ? reached : 0,
      };
    } catch {
      return null;
    }
  }

  private readFont(font: Partial<GoogleFont> | null): GoogleFont | null {
    const { family } = font ?? {};
    if (!family || !isValidFamily(family)) return null;
    const weights = WEIGHTS.filter((weight) => font?.weights?.includes(weight));
    return weights.length ? { kind: 'google', family, weights, stylesheet: stylesheetUrl(family) } : null;
  }
}

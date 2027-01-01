import { agenticaScale, Palette, ROLES, Selection } from '../color/palette';
import { PreviewColors, Theme } from './preview-message';

/** What the preview needs to show a palette in one theme. */
export function previewColors(
  { values, changed }: Palette,
  selection: Selection,
  theme: Theme,
  components: Readonly<Record<string, string>> = {},
): PreviewColors {
  return {
    semantic: Object.fromEntries(changed.map((name) => [name, values[theme][name]])),
    components,
    ramps: ROLES.map((role) => {
      const family = selection[role.id] ?? agenticaScale(role);
      const scale = (theme === 'dark' && family.dark) || family.light;
      return { role: role.label, family: family.name, shades: Object.values(scale) };
    }),
  };
}

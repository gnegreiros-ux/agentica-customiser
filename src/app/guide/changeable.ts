// What an organization may change in its copy of Agentica. Read on December 24, 2026 in
// agentica-design-system at commit 1690dad; `tried` marks what was also done on a throwaway copy.

export type Level = 'free' | 'adr' | 'avoid' | 'fixed';

export interface LevelInfo {
  readonly id: Level;
  readonly label: string;
  readonly meaning: string;
}

export const LEVELS: readonly LevelInfo[] = [
  {
    id: 'free',
    label: 'Change freely',
    meaning: 'A person approves the change. No decision of Agentica stands in the way.',
  },
  {
    id: 'adr',
    label: 'With an ADR',
    meaning: 'The change departs from a decision of Agentica, or adds one. Write it down first.',
  },
  {
    id: 'avoid',
    label: 'Better not',
    meaning: 'It can be done, but the cost or the risk is almost always greater than the gain.',
  },
  {
    id: 'fixed',
    label: 'Fixed',
    meaning: 'Accessibility, governance, license or brand rules that this guide does not relax.',
  },
];

export interface Changeable {
  readonly name: string;
  readonly level: Level;
  /** What to do, or what to do instead. */
  readonly how: string;
  /** What it leads to. */
  readonly watch: string;
  readonly files: readonly string[];
  /** Agentica's ADRs that the change replaces or touches. */
  readonly adrs?: readonly string[];
  /** Label of the step of this app that covers it. */
  readonly step?: string;
  readonly tried?: string;
}

export interface Area {
  readonly name: string;
  readonly items: readonly Changeable[];
}

export const AREAS: readonly Area[] = [
  {
    name: 'Tokens',
    items: [
      {
        name: 'Primitive colors',
        level: 'adr',
        step: 'Palette',
        how: 'Name the new color source in an ADR, replace the scales, then point the color test at that source instead of deleting it.',
        watch:
          'Agentica only accepts exact Radix values, so its color test fails as soon as one shade changes. Contrast must be measured again.',
        files: [
          'tokens/primitives.json',
          'tokens/primitives.dark.json',
          'tests/governance/tokens-radix-exact-values.spec.js',
        ],
        adrs: ['ADR-114', 'ADR-113', 'ADR-112', 'ADR-008'],
        tried: 'One changed shade fails the Radix test and passes the token audit.',
      },
      {
        name: 'Color roles (semantic colors)',
        level: 'free',
        step: 'Color roles',
        how: 'Point the token at another primitive, by name. Check light and dark.',
        watch:
          'Unreadable text passes the token audit. Only the accessibility check, axe, catches it. If the new role contradicts an ADR, write a new one.',
        files: ['tokens/semantic.json', 'tokens/semantic.dark.json'],
        tried:
          'A literal color fails the token audit. An unreadable one passes it, and axe finds it.',
      },
      {
        name: 'Names and meaning of semantic tokens',
        level: 'avoid',
        how: 'Keep the names and change their values. For a need they do not cover, add a token.',
        watch:
          'Components, guides and agents rely on these names. Once published, a rename needs at least 90 days of notice and a major version.',
        files: ['tokens/semantic.json'],
        adrs: ['ADR-059'],
      },
      {
        name: 'The agtc prefix',
        level: 'adr',
        step: 'Organization',
        how: 'Change it once, by script, before any team uses the copy. Then build the tokens, packages and site again.',
        watch:
          'Figma variables must follow. Agentica’s ADRs keep the former prefix, which is normal.',
        files: ['style-dictionary/build.cjs', 'scripts/audit-tokens.js', 'components/'],
        tried:
          'About 4,900 occurrences in 154 files. Build, token audit and contracts pass. Storybook and visual snapshots were not run.',
      },
      {
        name: 'Order of the words in token names',
        level: 'avoid',
        step: 'Token names',
        how: 'Keep Agentica’s names and publish yours next to them, as aliases.',
        watch:
          'Renaming the originals means mapping 401 tokens one by one, in components, stories, guides and skills.',
        files: ['tokens/', 'style-dictionary/build.cjs', 'scripts/audit-tokens.js'],
        tried: 'Aliases work on a copy. Renaming the originals was not tried.',
      },
      {
        name: 'Component tokens',
        level: 'avoid',
        step: 'Color roles',
        how: 'Change the semantic layer first. If one component must differ, point its token at another semantic token, with an ADR.',
        watch:
          'A few values are literal and will not follow your brand, such as transparent backgrounds.',
        files: ['tokens/component.json'],
      },
      {
        name: 'Three levels: primitive, semantic, component',
        level: 'avoid',
        how: 'Keep them. They let you change the brand without rewriting components.',
        watch:
          'Merging two levels touches the build, the audit, every component, Figma and the skills.',
        files: ['tokens/'],
        adrs: ['ADR-001'],
      },
      {
        name: 'Token file format (DTCG)',
        level: 'avoid',
        how: 'Convert anything you import to DTCG before writing it. Keep the descriptions.',
        watch: 'Another format breaks the build. Agents read the descriptions.',
        files: ['tokens/', 'scripts/lib/contracts.js'],
        adrs: ['ADR-052', 'ADR-102'],
      },
      {
        name: 'Dark theme values',
        level: 'free',
        step: 'Color roles',
        how: 'Point each token at a dark primitive, and give every shadow a dark value.',
        watch:
          'A shadow without a dark value fails the token audit. Dropping the dark theme is another matter: it needs an ADR.',
        files: ['tokens/semantic.dark.json', 'tokens/primitives.dark.json'],
      },
      {
        name: 'Text and code fonts',
        level: 'adr',
        step: 'Typography',
        how: 'Change the font token, load the font in the page, and replace the names written elsewhere. The app covers the text font, for product and marketing pages, not the code font.',
        watch:
          'The token alone is not enough: most components inherit the font of the page. Check that the license allows web use.',
        files: [
          'tokens/primitives.json',
          '.storybook/preview-head.html',
          'site/build.js',
          'tokens/figma-text-styles.json',
        ],
        adrs: ['ADR-021', 'ADR-028', 'ADR-117'],
        tried:
          'Tests pass after changing the token, but components only show the font once the page loads it.',
      },
      {
        name: 'Type scale, line heights and letter spacing',
        level: 'adr',
        step: 'Typography',
        how: 'Keep the names of the sizes and change their values. The app covers the sizes, not the line heights or letter spacing.',
        watch:
          'Update the sizes listed in the two checklists below, or agents will report your scale as an error.',
        files: [
          'tokens/primitives.json',
          '.claude/skills/pipelines/tokens-audit.md',
          '.claude/skills/pipelines/adr-conformity.md',
        ],
        adrs: ['ADR-023', 'ADR-067', 'ADR-068'],
        tried: 'No automatic check stops a size outside the scale.',
      },
      {
        name: 'Spacing scale',
        level: 'adr',
        how: 'Change the spacing primitives, then the values allowed by the token audit and those the density test expects.',
        watch: 'Touch targets must stay at least 24 by 24 px.',
        files: [
          'tokens/primitives.json',
          'scripts/audit-tokens.js',
          'tests/governance/tokens-density-spacing.spec.js',
        ],
        adrs: ['ADR-020', 'ADR-120'],
        tried: 'The token audit refuses a step of 18 px.',
      },
      {
        name: 'Density: compact, normal, comfortable',
        level: 'adr',
        how: 'Point each compact or comfortable spacing at another step of the scale, then update the density test and the spacing guide.',
        watch: 'The density factors are deprecated: changing them does nothing.',
        files: ['tokens/semantic.json', 'guidelines/foundations/spacing.md'],
        adrs: ['ADR-025', 'ADR-120'],
      },
      {
        name: 'Corners, shadows and container widths',
        level: 'adr',
        how: 'Point the semantic token at another step of its scale. For a value outside the scale, change the primitive and the values allowed by the token audit.',
        watch: 'The audit refuses a raw value in the semantic file, shadows included.',
        files: ['tokens/primitives.json', 'tokens/semantic.json', 'scripts/audit-tokens.js'],
        adrs: ['ADR-120'],
      },
      {
        name: 'Product and Marketing contexts',
        level: 'adr',
        how: 'Adjust the marketing tokens freely. Write an ADR to remove or add a context.',
        watch: 'Removing the marketing tokens touches the feature card and the site.',
        files: [
          'governance/rules/contexts-utilisation.md',
          'guidelines/foundations/contextes.md',
          'tokens/semantic.json',
        ],
        adrs: ['ADR-057', 'ADR-117'],
      },
    ],
  },
  {
    name: 'Components',
    items: [
      {
        name: 'Look of the components',
        level: 'free',
        how: 'Go through the semantic tokens. Leave the CSS of the components alone.',
        watch: 'A semantic change reaches every component. Visual snapshots must be taken again.',
        files: ['components/'],
      },
      {
        name: 'Tags, attributes, events and slots',
        level: 'avoid',
        how: 'Add rather than change: a new attribute is a minor version.',
        watch:
          'Products plug into this. A changed component no longer receives Agentica’s fixes without a manual merge.',
        files: ['components/', 'VERSIONING.md', 'component-versions.json'],
        adrs: ['ADR-110'],
      },
      {
        name: 'HTML, ARIA and keyboard behavior',
        level: 'avoid',
        how: 'Do not touch it for a brand reason. If you must, test with a keyboard and a screen reader.',
        watch: 'Automatic tests do not catch every regression.',
        files: ['components/', 'governance/instructions/screen-reader-verification.md'],
        adrs: ['ADR-111'],
      },
      {
        name: 'Words inside the components',
        level: 'free',
        how: 'Set the label and message attributes in your product.',
        watch:
          'They are repeated on each instance. Some validation messages come from the browser, in its language.',
        files: ['components/'],
      },
      {
        name: 'A new component',
        level: 'adr',
        how: 'Review the UX patterns, get a person’s approval, then build with semantic and component tokens only.',
        watch: 'Agentica expects a guide, code, a story, a site page, an ADR and a ticket.',
        files: ['components/', 'guidelines/components/', 'governance/rules/ux-patterns-sources.md'],
      },
      {
        name: 'Icon library',
        level: 'adr',
        how: 'Replace the import in agtc-icon, keep its attributes, map the old names to the new ones, and update NOTICE.',
        watch:
          'Only agtc-icon imports Lucide, but the icon names are written in other components, stories and the site.',
        files: ['components/agtc-icon.js', 'NOTICE', 'governance/rules/no-emoji-icons.md'],
        adrs: ['ADR-022', 'ADR-091'],
      },
      {
        name: 'Lit and Web Components',
        level: 'avoid',
        how: 'Keep them, and use the components from Angular, React or Vue.',
        watch: 'Another technology means rewriting the components and their tests.',
        files: ['components/', 'packages/components/', 'framework-examples/'],
        adrs: ['ADR-002'],
      },
      {
        name: 'Component and foundation guides',
        level: 'free',
        how: 'Update the values, examples and owners. Keep the usage and accessibility rules.',
        watch: 'An outdated guide gives agents wrong instructions.',
        files: ['guidelines/', 'governance/rules/components/'],
      },
    ],
  },
  {
    name: 'Decisions',
    items: [
      {
        name: 'Your own ADRs',
        level: 'free',
        how: 'Write one per decision, numbered after the last one in your copy.',
        watch: 'The scripts look for “ADR-” and digits. A name such as ACME-001 is not recognized.',
        files: ['decisions/', 'decisions/README.md'],
        tried: 'An agent wrote five on a copy, from an exported file.',
      },
      {
        name: 'Text of Agentica’s active ADRs',
        level: 'fixed',
        how: 'Write a new ADR that replaces the old one. In the old one, change the status line only.',
        watch: 'No automatic check protects this rule. Tell your agents.',
        files: ['decisions/'],
      },
      {
        name: 'When an ADR is required',
        level: 'adr',
        how: 'Add or remove lines in the trigger table, and adapt the reminders of your AI tool.',
        watch: 'Too many ADRs and nobody reads them. Too few and agents have no explanation.',
        files: [
          '.claude/skills/pipelines/adr-triggers.md',
          '.claude/settings.json',
          '.gemini/hooks/adr-reminder.js',
        ],
        adrs: ['ADR-015'],
      },
      {
        name: 'ADR conformity checklist',
        level: 'free',
        how: 'Rewrite the matching section each time one of your ADRs replaces one of Agentica’s.',
        watch: 'Otherwise the agent rejects your choices in the name of the former ADRs.',
        files: ['.claude/skills/pipelines/adr-conformity.md'],
      },
    ],
  },
  {
    name: 'Governance rules',
    items: [
      {
        name: 'Rule 1: WCAG 2.2 AA at least',
        level: 'fixed',
        how: 'Aim higher if you like, in another file.',
        watch:
          'If you keep a low contrast on purpose, record it as an exception in the colors ADR. The rule stays as it is.',
        files: ['governance/rules/foundation.md'],
      },
      {
        name: 'Rule 2: a person has the final word',
        level: 'fixed',
        how: 'Choose who approves, not whether someone does.',
        watch: 'Agents propose. A person stays responsible.',
        files: ['governance/rules/foundation.md'],
      },
      {
        name: 'Rule 3: no hard-coded style',
        level: 'fixed',
        how: 'Use a token for every color, size and space.',
        watch: 'The token audit stops hard-coded colors in components.',
        files: ['governance/rules/foundation.md'],
        tried: 'A test fails if one of the four rules is renamed or removed.',
      },
      {
        name: 'Rule 4: no primitive token in a component',
        level: 'fixed',
        how: 'Read semantic or component tokens.',
        watch: 'The token audit stops any primitive read by a component.',
        files: ['governance/rules/foundation.md'],
      },
      {
        name: 'Language of the repository',
        level: 'adr',
        how: 'Pick one language, adapt the language check, and translate AGENTS.md, DESIGN.md and governance/ first.',
        watch: 'A half-translated repository is harder to read for people and for agents.',
        files: [
          'scripts/audit-language.js',
          '.github/workflows/lang-audit.yml',
          '.claude/skills/pipelines/language-audit.md',
        ],
        adrs: ['ADR-070', 'ADR-071'],
        tried: 'A French text fails the language check.',
      },
      {
        name: 'Work tracking',
        level: 'adr',
        how: 'Replace the link, the statuses and the commands with those of your own board.',
        watch: 'Until then, agents are told to use Agentica’s own board.',
        files: [
          'governance/rules/project-overview.md',
          '.claude/skills/pipelines/backlog.md',
          'AGENTS.md',
        ],
        adrs: ['ADR-069'],
        tried:
          'An agent moved it to another tool, in more than 30 files. No test checks this rule.',
      },
      {
        name: 'Branches, approvals and commits',
        level: 'free',
        how: 'Protect your main branch in GitHub, then describe your setup in the workflow rule.',
        watch:
          'Copying the repository does not copy its protection. Another commit convention needs an ADR.',
        files: [
          'governance/rules/git-workflow.md',
          'scripts/check-commit-messages.js',
          'CONTRIBUTING.md',
        ],
      },
      {
        name: 'Quality gate and its checklists',
        level: 'avoid',
        how: 'Keep the gate and the approval. Adapt the checklists to your ADRs, and add your own.',
        watch:
          'Removing a checklist can remove the only check of its kind. Contrast is measured by axe alone.',
        files: ['.claude/skills/quality-gate/', '.claude/skills/pipelines/', '.github/workflows/'],
        adrs: ['ADR-027', 'ADR-029'],
        tried: 'On three pages, only axe found unreadable text.',
      },
      {
        name: 'UX sources and reference systems',
        level: 'free',
        how: 'Change the list. Keep one source on usability and one on accessibility.',
        watch:
          'The skills that quote these sources must follow. Dropping the review itself needs an ADR.',
        files: [
          'governance/rules/ux-patterns-sources.md',
          'governance/rules/design-systems-benchmark.md',
          '.claude/skills/ux-pattern-review/',
        ],
      },
      {
        name: 'Roles and approvers',
        level: 'free',
        how: 'Put a person or a team on each role.',
        watch:
          'A role with nobody in it stops changes, or lets them through without a real approval.',
        files: ['governance/rules/tokens-system.md', 'DESIGN.md', 'scripts/continuity/'],
      },
      {
        name: 'Interface rules',
        level: 'adr',
        how: 'Review visited links, emojis, page layout and performance one by one.',
        watch:
          'Some protect accessibility too. The rule on visited links holds fixed colors for Safari: change them with your palette.',
        files: [
          'governance/rules/no-visited-nav.md',
          'governance/rules/no-emoji-icons.md',
          'governance/rules/layout-pattern.md',
          'governance/rules/performance.md',
        ],
        adrs: ['ADR-047'],
      },
      {
        name: 'Code and prototype conventions',
        level: 'free',
        how: 'Adapt them to your team, as long as rules 3 and 4 hold.',
        watch: 'Some examples still use a former prefix, “ds-”. Correct them in your copy.',
        files: [
          'governance/rules/code-style.md',
          'governance/rules/development.md',
          'governance/rules/prototyping.md',
        ],
      },
      {
        name: 'Versions and support',
        level: 'free',
        how: 'Rewrite the support section with what your team can commit to. Keep version numbers and a notice period.',
        watch:
          'The current text commits Agentica’s author, not you. Changing the 90 days needs an ADR.',
        files: ['VERSIONING.md', '.changeset/', 'component-versions.json'],
      },
    ],
  },
  {
    name: 'Instructions for agents',
    items: [
      {
        name: 'Identity in DESIGN.md',
        level: 'free',
        how: 'Replace the name, organization, site, owner and mission. Keep the token rules and the change process.',
        watch: 'Agents read this file first. A name left behind shows up in their answers.',
        files: ['DESIGN.md'],
      },
      {
        name: 'Roles and prohibitions in AGENTS.md',
        level: 'avoid',
        how: 'Change the name, author and links. Add agents or prohibitions.',
        watch: 'Do not widen a right: merging without approval would break rule 2.',
        files: ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md'],
        adrs: ['ADR-004'],
      },
      {
        name: 'Session and verification instructions',
        level: 'free',
        how: 'Write the session summary again after the customization. Keep the verification standards.',
        watch: 'An outdated summary makes the agent work with former values.',
        files: ['governance/instructions/', 'governance/rules/project-overview.md'],
      },
      {
        name: 'Skills and AI tools',
        level: 'free',
        how: 'Keep the skill folder of your tool. For another tool, fill in the parity form and have a person sign each line.',
        watch: 'The two skill folders must stay aligned.',
        files: [
          '.claude/skills/',
          '.agents/skills/',
          'governance/tool-parity/',
          'governance/ai-skills-reference.md',
        ],
      },
      {
        name: 'Audit scripts',
        level: 'avoid',
        how: 'Change the prefix and the expected values when an ADR justifies it.',
        watch: 'Never turn an error into a warning: nobody sees the gaps any more.',
        files: ['scripts/', 'tests/governance/'],
        adrs: ['ADR-012', 'ADR-098'],
      },
    ],
  },
  {
    name: 'Figma',
    items: [
      {
        name: 'Code decides, Figma follows',
        level: 'avoid',
        how: 'Keep this direction. To reverse it, write an ADR that says who settles differences.',
        watch: 'With two sources, differences pile up and nobody owns them.',
        files: ['governance/rules/figma-library-governance.md'],
      },
      {
        name: 'Figma variables and text styles',
        level: 'free',
        how: 'Generate them from the tokens once the code is approved.',
        watch:
          'Agentica’s Figma variables still hold colors from before ADR-114. Do not use them as a source.',
        files: ['tokens/figma-text-styles.json', 'scripts/figma/'],
      },
      {
        name: 'How Figma components are built and audited',
        level: 'avoid',
        how: 'Keep the review page, the 10-point list and the rule never to delete. Adapt the presentation.',
        watch:
          'These rules come from real incidents, including a main component deleted by mistake.',
        files: [
          'governance/rules/figma-components.md',
          'governance/instructions/figma-components.md',
        ],
        adrs: ['ADR-090'],
      },
      {
        name: 'Figma files, keys and routines',
        level: 'free',
        how: 'Create your own files, replace the keys, and set up the weekly audit in your own account.',
        watch: 'A key left behind points the agent at Agentica’s file.',
        files: ['governance/rules/figma-library-governance.md', 'scripts/figma/'],
      },
    ],
  },
  {
    name: 'Name, brand and distribution',
    items: [
      {
        name: 'Agentica’s name and logo',
        level: 'fixed',
        step: 'Organization',
        how: 'Use your own name and logo. You may write “based on Agentica”.',
        watch: 'A substantially modified version may not be distributed under the name Agentica.',
        files: ['TRADEMARK.md', 'Brand/'],
      },
      {
        name: 'Apache 2.0 license and notices',
        level: 'fixed',
        how: 'Keep LICENSE and NOTICE, say which files you changed, and add your own copyright line.',
        watch: 'Leave both files out of any automatic replacement of the name.',
        files: ['LICENSE', 'NOTICE'],
      },
      {
        name: 'Illustrations and brand images',
        level: 'free',
        how: 'Use your own, or none.',
        watch: 'Agentica’s images belong to its brand and are not covered by the license.',
        files: [
          'Brand/',
          'guidelines/foundations/illustration.md',
          'governance/rules/illustrations-source.md',
        ],
        adrs: ['ADR-118'],
      },
      {
        name: 'npm packages',
        level: 'free',
        how: 'Keep the files in your repository, or publish packages: choose your own scope or a private registry, and set up your own access.',
        watch: 'The imports in your products change.',
        files: [
          'package.json',
          'packages/',
          'framework-examples/',
          '.github/workflows/release.yml',
        ],
      },
      {
        name: 'Documentation site and Storybook',
        level: 'free',
        how: 'Decide whether you want a site, and whether to host it or keep it in your repository. Use your own words and images.',
        watch:
          'Remove or replace CNAME before any deployment. Without the site, the accessibility check must run elsewhere, such as on Storybook.',
        files: ['site/', 'CNAME', '.storybook/', 'README.md'],
      },
    ],
  },
];

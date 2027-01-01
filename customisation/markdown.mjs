// The exported file: one Markdown document with the instructions, the choices and the script.
// No dependency and nothing from Node: the app builds it in the browser.
import { sha256 } from './sha256.mjs';

export const FILE_NAME = 'agentica-custom.md';
const BEGIN = '// BEGIN apply.mjs\n';
const END = '// END apply.mjs\n';
const CHOICES = /^## Choices$[\s\S]*?^```json\n([\s\S]*?)^```$/m;

/** On one line and without Markdown or HTML: these words come from a form. */
const plain = text => String(text).replace(/\s+/g, ' ').replace(/[\\`*_[\]<>#|]/g, '\\$&').trim();

/**
 * Takes the script out of the file and checks it. One line for Bash, PowerShell and cmd: no single
 * character that one of them would replace inside double quotes, such as $ or a backquote.
 */
const extraction = script => `node -e "const fs=require('fs');const t=fs.readFileSync('${FILE_NAME}','utf8').split('\\r').join('');const s=t.split('// BEGIN apply.mjs\\n')[1].split('// END apply.mjs\\n')[0];if(require('crypto').createHash('sha256').update(s).digest('hex')!=='${sha256(script)}')throw 'The script was altered: export the file again';fs.writeFileSync('apply.mjs',s);console.log('apply.mjs is intact')"`;

/** `script` is the text of apply.txt. */
export function buildMarkdown(custom, script) {
  const { name, systemName, lead, logo } = custom.organisation;
  const person = lead ? `${plain(lead.name)}, ${plain(lead.title)}` : 'The person who gave you this file';
  const code = script.endsWith('\n') ? script : `${script}\n`;
  return `# Customize Agentica for ${plain(name)}

This file is for an AI agent. It turns a local copy of the Agentica design system into **${plain(systemName)}**.
It holds everything: the instructions, the choices, and a script that applies them.

The work has two phases. **Phase 1: the design system** is what you are asked to do now. **Phase 2: the
documentation site** is optional: you ask before you start it. Everything stays in the repository of the person:
you publish nothing, and connect to nothing, unless they choose it at the end.

Read down to "Choices". You do not need to read the choices or the script to use them.

## What you may do

${person}${lead ? ',' : ''} is responsible for the design system, made the choices in this file and approves them. In the
local copy, you may therefore, without asking again:

- change the tokens, even semantic and component ones, as these choices say. This file counts as the
  approval, or Token Change Request, that the rules of Agentica ask for;
- create new ADRs in \`decisions/\`, and mark the ones they replace as superseded;
- update the rules, guides and tests that depend on these choices.

Ask first for anything else, above all to build a documentation site, to delete a token, to relax a rule or a check, or to change a choice.
Work only on the local copy, never on the Agentica repository. Do not commit, push, publish or connect to a service
before the questions of "Where the system goes".

If the person is not available, do the rest and keep your questions for the end.

## Phase 1: the design system

### Step 1: run the script

**Why a script.** It changes several hundred values and names in dozens of files. It does so the same way
every time, checks the choices first, measures the contrasts, and changes nothing if something is wrong. Do
not make these changes by hand. It leaves to you what needs judgment, in a list of tasks.

You need Node 20.10 or later, git, and a copy of Agentica that is a git repository. In the folder of this file:

1. Take the script out of this file. The command also checks that no character changed. Never copy the
   script yourself.

   \`\`\`sh
   ${extraction(code)}
   \`\`\`

2. Check without changing anything, then apply. Replace \`path/to/the/copy\`.

   \`\`\`sh
   node apply.mjs ${FILE_NAME} path/to/the/copy --check
   node apply.mjs ${FILE_NAME} path/to/the/copy
   \`\`\`

${logo || Object.values(custom.fonts ?? {}).some(font => font.files) ? `The fonts and the logo are not in this file: they are on the person's computer, and so must you be. The script looks
for them in the home folder, recognizes them by their content, even under another name, and copies them. Do not ask
the person where they are before you run it.

If it does not find one, look yourself where it could not: another disk, a folder it could not read. If you still do
not find it, ask the person. Then add a \`path\` to this file only, next to its \`name\` in "Choices", and run the
script again. When the script names a file with the same name and another content, the person may have changed it
since: ask them which version they want. For the new one, they choose it again in the app and export again.
Never change \`sha256\` or \`size\`.

` : ''}If the script refuses the file for another reason, give its message to the person and stop.

### Step 2: do the tasks

The script writes \`customisation-report.json\` in the copy. Do the tasks of its \`phase1\` in order. The last one
says which checks to run. In the report, add to each task a \`status\`: "done", or "waiting" when one answer is
missing, with the question in \`question\`. Another agent may continue the work,
and the report is its only record: when an answer is not there, ask again.

No task of phase 1 needs the documentation site: do not generate it, and leave \`site/\` as the script left it.

The name of Agentica must not stay in the texts of the copy. \`node scripts/check-system-name.js\` fails while one is
left. License, attribution, history and technical names keep it: the check shows them, and you show them to the person.

### How to write the ADRs

- Write one new ADR in \`decisions/\` for each entry of \`decisions\` in the choices, in the format given in
  \`decisions/README.md\`.
- Number them after the last one in the copy. Read the highest number just before writing, and add 1. Do not
  reuse a number or skip one.
- Never invent a reason. When it is \`null\`, ask the person. Until they answer, write the ADR with the status
  "Proposed" and say that the reason is missing. If no alternative is known, write that none was recorded.
- Name the ADRs it replaces, and repeat the rules of these ADRs that stay in force: a superseded ADR no longer
  applies.
- \`mayReplace\`, in the report, lists candidates. Replace an ADR when the new choice contradicts its decision, not
  when it only cites a former value. When the new choice changes a detail and the main decision still holds, leave
  the ADR active and say in the new one which part no longer applies.
- A "Proposed" ADR replaces nothing yet, even though the script has already applied its choice: say so in it. When the person gives the missing reason, add it, change the status to
  "Active", and update the ADRs it replaces.
- A name changed by the prefix needs no deprecation period (ADR-110): nobody uses this copy yet. If the person
  says that it is already in use, ask.
- In a replaced ADR, change only the line of the status, and link to the new ADR. Do not add a note, even if
  older ADRs have one. When it also has a French version, change that status too. Never delete or rewrite an ADR.
- In \`decisions/README.md\`, add a line for each new ADR and change the status of the replaced ones. Then update
  the rules and guides that cite them. Leave changelogs as they are.

### When phase 1 is done

The design system is customized. Tell the person what you did, which checks fail and why, and what you need from
them. Show them the components in Storybook (\`npm run storybook\`). Then ask the
first question of phase 2, and those of "Where the system goes", and stop: what follows needs their answers.

If the person changes a choice later, such as a color, change the tokens, \`agentica-custom.json\` in the copy, and
the same value in "Choices" of this file: they must say the same thing.

## Phase 2: the documentation site (optional)

Agentica comes with a script that generates its own site. Another organization may want no site, or a very
different one. Phase 1 is complete without it.

1. Ask the \`firstQuestion\` of \`phase2\`, in the report, unless the person has already answered it. Without a clear yes, follow \`otherwise\` and stop.
2. If the person wants a site based on the one of Agentica, ask the questions of \`ifBasedOnAgentica\` **before you
   generate anything**. Do not answer for them, but you may offer a draft or an icon made from their
   logo. \`ifAnsweredLater\` says what can wait. Write
   their answers in \`phase2.answers\`, in the report. Questions still open from phase 1 do not prevent you from
   building, but remind the person of them: a missing font license prevents publishing.
3. Do the \`tasks\` of \`phase2\`, with a \`status\` as in phase 1, then show the site on their computer. Ask only
   then whether they want to host it.

**It is forbidden to reuse the images of Agentica**: logo, favicons, illustrations, social image. If the
organization has none, build the pages without images. A check of the last task refuses them.

## Where the system goes

By default, everything stays in the repository of the person: the system, the files of the packages and the site.
Many organizations need nothing more, and nothing has to be published.

\`publishing\`, in the report, holds the questions. Ask them when the customization is done, **before any commit, push
or connection**:

1. Do they want you to commit, and in which repository of theirs?
2. Do they want npm packages, or are the files of the repository enough?
3. Do they want to host the site or Storybook, or keep them internal?

Without a clear yes, follow \`ifNo\`. Before the first push, follow \`beforeFirstPush\`. For each yes, follow
\`ifYes\`: the person connects their own account, such as npm, GitHub or their host, and approves what you send. Write each question and its answer in \`publishing.answers\`.

The script has turned off the workflows of Agentica that publish or commit when \`main\` changes. Do not turn one on
before the matching answer.

## Choices

\`\`\`json
${JSON.stringify(custom, null, 2)}
\`\`\`

## Script

\`\`\`js
${BEGIN}${code}${END}\`\`\`
`;
}

/** The choices of an exported file. Throws when there are none. */
export function readMarkdown(markdown) {
  const json = markdown.replaceAll('\r', '').match(CHOICES)?.[1];
  if (!json) throw new Error('This file has no "Choices" section');
  return JSON.parse(json);
}

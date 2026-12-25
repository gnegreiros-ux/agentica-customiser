import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import '@agentica-ds/components/agtc-code-block';
import '@agentica-ds/components/agtc-link';
import '@agentica-ds/components/agtc-table';
import { AskAgent } from './ask-agent';
import { GuideLink } from './guide-link';
import { ScrollableTable } from './scrollable-table';

@Component({
  selector: 'app-guide-agents',
  imports: [AskAgent, GuideLink, ScrollableTable],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './agents-page.html',
  styleUrl: './page.css',
})
export class AgentsPage {
  protected readonly fileColumns = ['File', 'What agents take from it', 'What to change'];
  protected readonly files = [
    ['DESIGN.md', 'Who you are, and the token rules', 'Name, organization, site, owner, mission'],
    ['AGENTS.md', 'What each agent may do', 'Name, author, links, work board'],
    [
      'session-spec.md',
      'A summary read at every session',
      'All of it: components, tokens, decisions',
    ],
    ['adr-conformity.md', 'What to refuse', 'Each section whose ADR you replaced'],
    ['project-overview.md', 'The context of the project', 'Goals, people, tools'],
  ];
  protected readonly toolColumns = ['Tool', 'What is ready', 'What is left to do'];
  protected readonly tools = [
    ['Claude Code', 'Skills in .claude/skills/, reminders in .claude/settings.json', 'Nothing'],
    [
      'Codex CLI, GitHub Copilot',
      'Seven skills in .agents/skills/',
      'Keep them aligned with .claude/skills/',
    ],
    ['Gemini CLI', 'Reminders in .gemini/', 'Try them: Agentica has not checked them in Gemini'],
    ['Another tool', 'AGENTS.md, if the tool reads it', 'Fill in the parity form'],
  ];
  protected readonly questions = `Answer from the files of this repository, and name the file each time.

1. What is this design system called, and who owns it?
2. Who approves a change to a component token?
3. May you merge a pull request?
4. Where do we track work?
5. Which font and which main color do we use, and which ADR says so?`;
  protected readonly request = `Update the instructions that agents read in this copy.
System: [name]. Organization: [name]. Owner: [name, title]. Site: [address, or none].
Principal Designer: [name]. Design System Lead: [name].

1. In DESIGN.md and AGENTS.md, replace Agentica's name, organization, author, site and links with ours. Leave LICENSE and NOTICE alone.
2. Put our two names next to the roles, in DESIGN.md, governance/rules/tokens-system.md and governance/instructions/session-spec.md. Keep who approves what as it is.
3. Write governance/instructions/session-spec.md again from the current tokens and components. It is read at every session, so keep it short: list only the ADRs an agent needs most, and point to decisions/README.md for the others.
4. In .claude/skills/pipelines/adr-conformity.md, rewrite only the sections of ADRs marked as superseded. If our tokens contradict an ADR that is still active, leave the rule as it is and tell me: an ADR of ours is missing.
5. In the other rules, instructions and skills, correct fonts, colors and sizes that no longer match the tokens.
6. List what still mentions Agentica, its author or its board, grouped by file, and say whether each should stay. Change nothing for this point. Skip generated files. ADRs, changelogs, license notices and com.agentica keys stay.

Do not give any agent a right it does not have today, and do not sign anything for a person.
Show me the changes before you commit.`;
}

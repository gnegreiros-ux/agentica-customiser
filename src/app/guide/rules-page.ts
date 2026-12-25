import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import '@agentica-ds/components/agtc-link';
import '@agentica-ds/components/agtc-table';
import { AskAgent } from './ask-agent';
import { GuideLink } from './guide-link';
import { ScrollableTable } from './scrollable-table';

@Component({
  selector: 'app-guide-rules',
  imports: [AskAgent, GuideLink, ScrollableTable],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './rules-page.html',
  styleUrl: './page.css',
})
export class RulesPage {
  protected readonly approvalColumns = ['Change', 'Who may propose it', 'Who approves'];
  protected readonly approvals = [
    ['Value of a primitive token', 'A developer or an agent', 'Principal Designer'],
    ['New semantic token', 'A developer or an agent', 'Design System Lead'],
    ['Component token', 'A person only', 'Principal Designer'],
    ['Token removed', 'A person only', 'Principal Designer, after an impact audit'],
    ['New component', 'A developer or an agent', 'Both'],
  ];
  protected readonly ruleColumns = ['Rule', 'What to change', 'ADR'];
  protected readonly rules = [
    ['Work tracking', 'The link, statuses and commands of the board', 'Yes, replaces ADR-069'],
    [
      'Versions and support',
      'What your team commits to, and for how long',
      'Only if the 90 days of notice change',
    ],
    [
      'Language',
      'The language of the files, and the check that enforces it',
      'Yes, replaces ADR-070 and ADR-071',
    ],
    ['UX sources', 'The sources to consult before a new component', 'Only to drop the review'],
    ['Interface rules', 'Visited links, emojis, layout, performance', 'Yes, for each rule removed'],
    ['Code conventions', 'File structure, examples, environments', 'No'],
  ];
  protected readonly request = `Adapt this rule to our organization: [rule and what we want instead].
Reason: [why]. Decided by: [name, title].

1. Find the rule by its subject. It can be a section of a file in governance/rules/, and be repeated in AGENTS.md, skills and checklists. Read the ADR it quotes.
2. Tell me what enforces it: scripts, tests, checklists, reminders. If nothing does, say so.
3. If it departs from an active ADR, draft the ADR that amends or replaces it, with the status Proposed. Answer the reasons the former ADR gave.
4. Change the rule, every copy of it and what enforces it together, so that they agree.
5. Run lang-audit, validate:contracts, tokens-audit, tool-parity and the tests in tests/governance. Say which failures were already there before your change.
6. Before any commit, ask me to approve the ADR. Then set it to Active, and the former one to Superseded if it is replaced as a whole.

Never relax the four rules of governance/rules/foundation.md.
Never turn an error into a warning. Show me the changes before you commit.`;
}

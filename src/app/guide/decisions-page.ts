import { Component, computed, CUSTOM_ELEMENTS_SCHEMA, inject, signal } from '@angular/core';
import '@agentica-ds/components/agtc-checkbox';
import '@agentica-ds/components/agtc-code-block';
import { detailOf } from '../core/detail';
import { Customisation } from '../steps/customisation';
import { AskAgent } from './ask-agent';

type Question = 'new' | 'shared' | 'lasting' | 'alternatives';

/** Same sections as decisions/README.md of Agentica. */
const template = (decidedBy: string) => `# ADR-[number]: [short title]

> **Date:** [YYYY-MM-DD]
> **Status:** Active
> **Decision-makers:** ${decidedBy}

## Context

[The problem or need behind this decision.]

## Decision

[What you decided, in one sentence.]

## Rejected alternatives

| Alternative | Reason for rejection |
|-------------|----------------------|
| [Option]    | [Why not]            |

## Consequences

[What changes for designers, developers and agents.]`;

const example = (
  decidedBy: string,
) => `# ADR-[number]: Track work in our own board (supersedes ADR-069)

> **Date:** [YYYY-MM-DD]
> **Status:** Active
> **Decision-makers:** ${decidedBy}

## Context

ADR-069 sends all work to Agentica's own GitHub board. Our team cannot write there, and already plans its work in [your tool].

## Decision

We track design system work in [your tool].

## Rules of ADR-069 that stay in force

- No work log in the repository.

## Rejected alternatives

| Alternative | Reason for rejection |
|-------------|----------------------|
| A new GitHub board for this system only | Two places to check each week |

## Consequences

- Agents read and update [your tool], or ask a person to do it.
- project-overview.md, backlog.md and AGENTS.md give the new link.`;

@Component({
  selector: 'app-guide-decisions',
  imports: [AskAgent],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './decisions-page.html',
  styleUrl: './page.css',
})
export class DecisionsPage {
  private readonly data = inject(Customisation);

  /** The four questions of adr-triggers.md. */
  protected readonly questions: readonly { id: Question; label: string }[] = [
    { id: 'new', label: 'No existing ADR covers this decision' },
    { id: 'shared', label: 'It affects several teams, or your agents' },
    { id: 'lasting', label: 'It would be hard to undo' },
    { id: 'alternatives', label: 'You rejected other options' },
  ];
  private readonly answers = signal<ReadonlySet<Question>>(new Set());
  protected readonly answered = computed(() => this.answers().size > 0);
  protected readonly needed = computed(
    () => this.answers().has('alternatives') || this.answers().size >= 2,
  );

  private readonly decidedBy =
    this.data.organisation() && this.data.isValid('organization')
      ? this.data.decidedBy()
      : '[Name], [title]';
  protected readonly filled = !this.decidedBy.startsWith('[');
  protected readonly template = template(this.decidedBy);
  protected readonly example = example(this.decidedBy);
  protected readonly before = '> **Status:** Active';
  protected readonly after = '> **Status:** Superseded by ADR-[number] ([YYYY-MM-DD])';
  protected readonly request = `Write an ADR for this decision: [what we decided].
Reason: [why]. Options we rejected: [options, and why not].

1. Read decisions/README.md, then the ADRs that touch the same subject.
2. Take the number that follows the last one in decisions/.
3. Name ${this.filled ? this.decidedBy : '[name, title]'} as decision-maker, never yourself.
4. If it contradicts an active ADR, supersede that one: change only its status, and repeat in the new one the rules that stay in force.
5. Update the index in decisions/README.md, the matching section of .claude/skills/pipelines/adr-conformity.md, and the rules and guides that quote the former ADR.

If a reason is missing, ask me. Do not invent one.
Show me the changes before you commit.`;

  protected answer(id: Question, event: Event): void {
    const { checked } = detailOf<{ checked: boolean }>(event);
    this.answers.update((answers) => {
      const next = new Set(answers);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }
}

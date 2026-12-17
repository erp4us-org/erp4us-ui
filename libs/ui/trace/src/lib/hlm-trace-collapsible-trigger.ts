import { ChangeDetectionStrategy, Component } from '@angular/core';
import { LucideChevronRight } from '@lucide/angular';
import { BrnCollapsibleTrigger } from '@spartan-ng/brain/collapsible';
import { classes } from '@spartan-ng/helm/utils';

@Component({
	// eslint-disable-next-line @angular-eslint/component-selector
	selector: 'button[hlmTraceCollapsibleTrigger]',
	exportAs: 'hlmTraceCollapsibleTrigger',
	imports: [LucideChevronRight],
	changeDetection: ChangeDetectionStrategy.OnPush,
	hostDirectives: [{ directive: BrnCollapsibleTrigger, inputs: ['type'] }],
	host: { 'data-slot': 'trace-collapsible-trigger' },
	template: `
		<ng-content />
		<svg lucideChevronRight aria-hidden="true"
			class="transition-transform group-aria-expanded/trace-collapsible-trigger:rotate-90 motion-reduce:transition-none"
		></svg>
	`,
})
export class HlmTraceCollapsibleTrigger {
	constructor() {
		classes(
			() =>
				'spartan-trace-collapsible-trigger group/trace-collapsible-trigger text-muted-foreground hover:text-foreground has-[[data-status=error]]:text-destructive flex w-fit max-w-full min-w-0 cursor-pointer items-center text-left transition-colors outline-none',
		);
	}
}

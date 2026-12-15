import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { classes } from '@spartan-ng/helm/utils';
import { LucideLoader2 } from '@lucide/angular';

@Component({
	selector: 'hlm-spinner',
	exportAs: 'hlmSpinner',
	imports: [LucideLoader2],
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		'data-slot': 'spinner',
		role: 'status',
		'[attr.aria-label]': 'ariaLabel()',
	},
	template: `
		<svg lucideLoader2 aria-hidden="true"></svg>
	`,
})
export class HlmSpinner {
	/** Aria label for the spinner for accessibility. */
	public readonly ariaLabel = input<string>('Loading', { alias: 'aria-label' });

	constructor() {
		classes(() => 'inline-flex size-4 motion-safe:animate-spin');
	}
}

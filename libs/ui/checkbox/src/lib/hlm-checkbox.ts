import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { LucideCheck } from '@lucide/angular';
import { BrnCheckbox } from '@spartan-ng/brain/checkbox';

/** Boolean selection with the Workspace Lucide icon and theme tokens. */
@Component({
	selector: 'hlm-checkbox',
	imports: [BrnCheckbox, LucideCheck],
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: { class: 'contents', 'data-slot': 'checkbox' },
	template: `
		<brn-checkbox
			class="inline-flex size-4 min-h-0 shrink-0 items-center justify-center rounded-sm border border-input bg-background p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground"
			[checked]="checked()"
			[disabled]="disabled()"
			(checkedChange)="checkedChange.emit($event)"
		>
			@if (checked()) {
				<svg lucideCheck class="size-3.5" aria-hidden="true"></svg>
			}
		</brn-checkbox>
	`,
})
export class HlmCheckbox {
	readonly checked = input.required<boolean>();
	readonly disabled = input(false);
	readonly checkedChange = output<boolean>();
}

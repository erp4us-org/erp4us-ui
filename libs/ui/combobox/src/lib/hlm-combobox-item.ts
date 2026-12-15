import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { BrnComboboxItem } from '@spartan-ng/brain/combobox';
import { classes } from '@spartan-ng/helm/utils';
import { LucideCheck } from '@lucide/angular';

@Component({
	selector: 'hlm-combobox-item',
	exportAs: 'hlmComboboxItem',
	imports: [LucideCheck],
	changeDetection: ChangeDetectionStrategy.OnPush,
	hostDirectives: [{ directive: BrnComboboxItem, inputs: ['id', 'disabled', 'value'] }],
	host: { 'data-slot': 'combobox-item' },
	template: `
		<ng-content />
		@if (_active()) {
			<svg lucideCheck class="pointer-events-none absolute end-2 flex items-center justify-center size-4" aria-hidden="true"></svg>
		}
	`,
})
export class HlmComboboxItem {
	private readonly _brnComboboxItem = inject(BrnComboboxItem);

	protected readonly _active = this._brnComboboxItem.active;

	constructor() {
		classes(
			() =>
				'data-highlighted:bg-accent data-highlighted:text-accent-foreground not-data-[variant=destructive]:data-highlighted:**:text-accent-foreground gap-2 rounded-md py-1 ps-1.5 pe-8 text-sm relative flex w-full cursor-default items-center outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-hidden:hidden [&_svg]:pointer-events-none [&_svg]:shrink-0',
		);
	}
}

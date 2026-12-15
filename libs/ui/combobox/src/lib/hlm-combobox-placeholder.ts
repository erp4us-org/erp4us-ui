import { Directive } from '@angular/core';
import { BrnComboboxPlaceholder } from '@spartan-ng/brain/combobox';
import { classes } from '@spartan-ng/helm/utils';

@Directive({
	selector: '[hlmComboboxPlaceholder],hlm-combobox-placeholder',
	exportAs: 'hlmComboboxPlaceholder',
	hostDirectives: [BrnComboboxPlaceholder],
	host: { 'data-slot': 'combobox-placeholder' },
})
export class HlmComboboxPlaceholder {
	constructor() {
		classes(
			() =>
				"gap-2 [&_svg:not([class*='size-'])]:size-4 flex items-center data-hidden:hidden [&_svg]:pointer-events-none [&_svg]:shrink-0",
		);
	}
}

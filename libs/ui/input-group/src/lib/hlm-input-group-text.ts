import { Directive } from '@angular/core';
import { classes } from '@spartan-ng/helm/utils';

@Directive({
	selector: '[hlmInputGroupText],hlm-input-group-text',
	exportAs: 'hlmInputGroupText',
})
export class HlmInputGroupText {
	constructor() {
		classes(() => "text-muted-foreground gap-2 text-sm [&_svg:not([class*='size-'])]:size-4 flex items-center [&_svg]:pointer-events-none");
	}
}

import { Directive } from '@angular/core';
import { classes } from '@spartan-ng/helm/utils';

@Directive({
	selector: '[hlmItemGroup],hlm-item-group',
	host: { 'data-slot': 'item-group', role: 'list' },
})
export class HlmItemGroup {
	constructor() {
		classes(() => 'group/item-group flex flex-col');
	}
}

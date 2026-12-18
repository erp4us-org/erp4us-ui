import { Directive, input } from '@angular/core';
import { classes } from '@spartan-ng/helm/utils';
import { cva, type VariantProps } from 'class-variance-authority';

const itemMediaVariants = cva(
	'flex shrink-0 items-center justify-center gap-2 [&_svg]:pointer-events-none group-has-[[data-slot=item-description]]/item:translate-y-0.5 group-has-[[data-slot=item-description]]/item:self-start',
	{
		variants: {
			variant: {
				default: 'bg-transparent',
				icon: "size-8 rounded-sm border bg-muted [&_svg:not([class*='size-'])]:size-4",
			},
		},
		defaultVariants: {
			variant: 'default',
		},
	},
);

export type ItemMediaVariants = VariantProps<typeof itemMediaVariants>;

@Directive({
	selector: '[hlmItemMedia],hlm-item-media',
	host: {
		'data-slot': 'item-media',
		'[attr.data-variant]': 'variant()',
	},
})
export class HlmItemMedia {
	public readonly variant = input<ItemMediaVariants['variant']>('default');

	constructor() {
		classes(() => itemMediaVariants({ variant: this.variant() }));
	}
}

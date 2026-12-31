import { createSocketsWpRoot } from '@andreilupu/wp-sockets-js';

const currencies = [
	{ value: 'EUR', label: 'Euro' },
	{ value: 'USD', label: 'US dollar' },
];

createSocketsWpRoot( 'my_shop', {
	title: 'My Shop',
	withSaveButton: true,
	savedMessage: 'The shop is up to date.',
	sockets: [
		// Fields outside a group.
		{
			id: 'name',
			type: 'text',
			label: 'Shop name',
			placeholder: 'Corner shop',
			maxLength: 60,
		},
		{
			id: 'about',
			type: 'textarea',
			label: 'About',
			description: 'Shown under the shop name.',
		},
		{
			type: 'group',
			id: 'contact',
			label: 'Contact',
			description: 'How customers reach you.',
			layout: { type: 'card', isCollapsible: false },
			children: [
				{ id: 'email', type: 'email', label: 'Email' },
				{ id: 'website', type: 'url', label: 'Website' },
				{ id: 'map_key', type: 'password', label: 'Map key' },
			],
		},
		{
			type: 'group',
			id: 'orders',
			label: 'Orders',
			children: [
				{ id: 'open', type: 'toggle', label: 'Take orders' },
				{ id: 'guests', type: 'checkbox', label: 'Allow guests' },
				{ id: 'gifts', type: 'boolean', label: 'Offer gift wrap' },
				{
					id: 'currency',
					type: 'select',
					label: 'Currency',
					choices: currencies,
					default: 'EUR',
				},
				{
					id: 'per_page',
					type: 'radio',
					label: 'Products per page',
					choices: [ 12, 24, 48 ],
					default: 24,
				},
				{
					id: 'size',
					type: 'toggleGroup',
					label: 'Picture size',
					choices: [ 'small', 'large' ],
				},
				{
					type: 'group',
					id: 'amounts',
					layout: 'row',
					children: [
						{
							id: 'tax',
							type: 'number',
							label: 'Tax rate',
							min: 0,
							max: 100,
							step: 0.1,
						},
						{
							id: 'max_items',
							type: 'integer',
							label: 'Items per order',
							min: 1,
						},
					],
				},
			],
		},
		{
			type: 'group',
			id: 'sale',
			label: 'Sale',
			children: [
				{ id: 'sale_color', type: 'color', label: 'Badge color' },
				{ id: 'sale_day', type: 'date', label: 'Sale day' },
				{ id: 'sale_end', type: 'datetime', label: 'Sale ends' },
			],
		},
		{
			id: 'links',
			type: 'repeater',
			label: 'Links',
			children: [
				{ id: 'text', type: 'text', label: 'Link text' },
				{ id: 'target', type: 'url', label: 'Link address' },
			],
		},
	],
} );

import {
	createSocketsWpRoot,
	registerFieldType,
} from '@andreilupu/wp-sockets-js';
import { BaseControl, ColorPalette } from '@wordpress/components';

const BRAND_COLORS = [
	{ name: 'Ink', color: '#1d2327' },
	{ name: 'Sea', color: '#2271b1' },
];

function BrandColorEdit( { socket, value, onChange } ) {
	return (
		<BaseControl __nextHasNoMarginBottom>
			<BaseControl.VisualLabel>{ socket.label }</BaseControl.VisualLabel>
			<ColorPalette
				aria-label={ socket.label }
				colors={ BRAND_COLORS }
				value={ value }
				// The palette gives `undefined` when the color is cleared.
				onChange={ ( color ) => onChange( color ?? '' ) }
				disableCustomColors
			/>
		</BaseControl>
	);
}

// A component of your own in place of the color control.
registerFieldType( 'my_theme', 'color', {
	edit: BrandColorEdit,
	type: 'color',
} );

// Another control of DataForms in place of the select.
registerFieldType( 'my_theme', 'select', { control: 'radio' } );

createSocketsWpRoot( 'my_theme', {
	title: 'My Theme',
	withSaveButton: true,
	sockets: [
		{ id: 'accent', type: 'color', label: 'Accent color' },
		{
			id: 'columns',
			type: 'select',
			label: 'Columns',
			choices: [ 1, 2, 3 ],
			default: 2,
		},
	],
} );

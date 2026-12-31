import {
	createSocketsWpRoot,
	registerFieldType,
} from '@andreilupu/wp-sockets-js';
import { RangeControl } from '@wordpress/components';

function PercentEdit( { socket, value, onChange, validity } ) {
	const problem = Object.values( validity ?? {} ).find(
		( { type } ) => type === 'invalid'
	);

	return (
		<RangeControl
			label={ socket.label }
			help={ problem?.message ?? socket.description }
			value={ value }
			onChange={ onChange }
			min={ 0 }
			max={ 100 }
			__next40pxDefaultSize
			__nextHasNoMarginBottom
		/>
	);
}

registerFieldType( 'my_gallery', 'percent', {
	edit: PercentEdit,
	type: 'number',
} );

createSocketsWpRoot( 'my_gallery', {
	title: 'My Gallery',
	withSaveButton: true,
	sockets: [
		{
			id: 'quality',
			type: 'percent',
			label: 'Picture quality',
			min: 0,
			max: 100,
			default: 80,
		},
	],
} );

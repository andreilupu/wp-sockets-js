import { AnglePickerControl } from '@wordpress/components';

const { registerFieldType } = window.WPSockets;

function AngleEdit( { socket, value, onChange } ) {
	return (
		<AnglePickerControl
			label={ socket.label }
			// It is `null` when nothing is stored.
			value={ value ?? 0 }
			onChange={ onChange }
		/>
	);
}

registerFieldType( 'my_slider', 'angle', { edit: AngleEdit, type: 'integer' } );

import { AnglePickerControl } from '@wordpress/components';

const { registerFieldType } = window.WPSockets;

function AngleEdit( { socket, value = 0, onChange } ) {
	return (
		<AnglePickerControl
			label={ socket.label }
			value={ value }
			onChange={ onChange }
		/>
	);
}

registerFieldType( 'my_slider', 'angle', { edit: AngleEdit, type: 'integer' } );

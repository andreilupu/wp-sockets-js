import {
	createSocketsWpRoot,
	registerFieldType,
} from '@andreilupu/wp-sockets-js';
import { CheckboxControl } from '@wordpress/components';

const DAYS = { fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };

function DaysEdit( { socket, value = [], onChange } ) {
	return (
		<fieldset>
			<legend>{ socket.label }</legend>
			{ Object.entries( DAYS ).map( ( [ day, name ] ) => (
				<CheckboxControl
					key={ day }
					label={ name }
					checked={ value.includes( day ) }
					onChange={ ( isChecked ) =>
						onChange(
							isChecked
								? [ ...value, day ]
								: value.filter( ( other ) => other !== day )
						)
					}
					__nextHasNoMarginBottom
				/>
			) ) }
		</fieldset>
	);
}

function DaysRender( { value = [] } ) {
	return <span>{ value.map( ( day ) => DAYS[ day ] ).join( ' and ' ) }</span>;
}

registerFieldType( 'my_events', 'days', {
	edit: DaysEdit,
	render: DaysRender,
} );

createSocketsWpRoot( 'my_events', {
	title: 'My Events',
	withSaveButton: true,
	sockets: [
		{ id: 'event_days', type: 'days', label: 'Event days' },
		{
			id: 'office_days',
			type: 'days',
			label: 'Office days',
			default: [ 'fri', 'sat' ],
			readOnly: true,
		},
	],
} );

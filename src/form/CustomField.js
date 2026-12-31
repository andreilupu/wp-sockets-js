/**
 * DataForms components for a field type registered with an `edit` or `render`.
 *
 * They are module-level so that their identity never changes: a new function
 * per compile would remount the control and lose focus. They find the plugin's
 * component through the form context, and give it this package's props rather
 * than those of DataForms.
 */

/**
 * WordPress dependencies.
 */
import { DataForm } from '@wordpress/dataviews';
import { useContext } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';

/**
 * Internal dependencies.
 */
import { toRows } from '../fields/values';
import { FormContext } from './context';
import { ErrorBoundary } from './ErrorBoundary';
import { createFieldStore } from './fieldStore';
import { useItem } from './useItem';

/**
 * The form as a field in a panel modal sees it: the ids of the form are read
 * and written on the modal's draft, and any other id where the form does.
 *
 * @param {Object} form The form the field is in.
 * @param {Object} item The draft, as `useItem` gives it.
 * @return {Object} The value for the form context.
 */
const toDraftForm = ( form, item ) => ( {
	...form,
	...item,
	fieldStore: createFieldStore( {
		compiled: form.compiled,
		getItem: item.getItem,
		store: { setSettings: item.onChange },
		parent: form.fieldStore,
	} ),
} );

/**
 * Edits a field with the plugin's `edit`.
 *
 * @param {Object}   props          The props DataForms gives.
 * @param {Object}   props.data     The item to edit.
 * @param {Object}   props.field    The DataForms field.
 * @param {Function} props.onChange Takes the edited part of the item.
 * @param {Object}   props.validity The field's validity.
 * @return {Object} The rendered field.
 */
export function CustomEdit( { data, field, onChange, validity } ) {
	const form = useContext( FormContext );
	const { socket, definition } = form.compiled.byId[ field.id ];
	const Edit = definition.edit;

	const item = useItem( form, data, onChange );

	// `data` is as old as this render, and would undo a sibling written earlier
	// in the same handler.
	const setValue = ( value ) =>
		item.onChange( field.setValue( { item: item.getItem(), value } ) );

	return (
		<FormContext.Provider
			value={ data === form.data ? form : toDraftForm( form, item ) }
		>
			<ErrorBoundary>
				<Edit
					socket={ socket }
					value={ field.getValue( { item: data } ) }
					onChange={ setValue }
					validity={ validity }
				/>
			</ErrorBoundary>
		</FormContext.Provider>
	);
}

// DataForms shows nothing for a simple value of these types.
const TYPES_WITHOUT_SIMPLE_VALUE = [ 'array', 'media' ];

// One length for every value, so that it tells nothing about it.
const PASSWORD_MASK = '••••••••';

const isSimple = ( value ) =>
	[ 'string', 'number', 'boolean' ].includes( typeof value );

const summarize = ( value, isPassword = false ) => {
	if ( isPassword && isSimple( value ) && value !== '' ) {
		return PASSWORD_MASK;
	}
	if ( typeof value === 'boolean' ) {
		return value ? __( 'Yes', 'wp-sockets' ) : __( 'No', 'wp-sockets' );
	}
	if ( value === undefined || value === null ) {
		return null;
	}
	if ( typeof value !== 'object' ) {
		return String( value );
	}

	const rows = toRows( value );

	// The values of a password are never shown, only counted.
	if ( ! isPassword && rows?.length && rows.every( isSimple ) ) {
		return rows.map( ( row ) => summarize( row ) ).join( ', ' );
	}

	const count = ( rows ?? Object.keys( value ) ).length;

	if ( ! count ) {
		return null;
	}
	return rows
		? sprintf(
				// translators: %d: Number of rows in a list.
				_n( '%d row', '%d rows', count, 'wp-sockets' ),
				count
		  )
		: sprintf(
				// translators: %d: Number of values in a setting.
				_n( '%d value', '%d values', count, 'wp-sockets' ),
				count
		  );
};

/**
 * Shows a value as DataForms does for the field's type: a masked password, a
 * formatted date, a choice's label. DataForms does not export those renders, so
 * a form of this one read-only field draws it.
 *
 * @param {Object} props       The component props.
 * @param {Object} props.item  The item to show.
 * @param {Object} props.field The compiled field.
 * @return {Object} The rendered value.
 */
function TypeRender( { item, field } ) {
	return (
		<DataForm
			data={ item }
			fields={ [ { ...field, readOnly: true, render: undefined } ] }
			form={ {
				layout: { type: 'regular', labelPosition: 'none' },
				fields: [ field.id ],
			} }
			onChange={ () => {} }
		/>
	);
}

/**
 * Shows a field without editing it: with the plugin's `render`, else as its
 * declared type does for a simple value, else with a summary.
 *
 * @param {Object} props       The props DataForms gives.
 * @param {Object} props.item  The item to show.
 * @param {Object} props.field The DataForms field.
 * @return {?Object} The rendered value.
 */
export function CustomRender( { item, field } ) {
	const compiled = useContext( FormContext ).compiled.byId[ field.id ];
	const { socket, definition } = compiled;
	const { render: Render, type } = definition;
	const value = field.getValue( { item } );

	if ( Render ) {
		return (
			<ErrorBoundary>
				<Render socket={ socket } value={ value } />
			</ErrorBoundary>
		);
	}

	// An app can draw the built-in `password` itself and declare no type, or
	// one that DataForms would show in plain text.
	const isPassword = type === 'password' || socket.type === 'password';
	const hasTypeRender =
		type &&
		( type === 'password' || ! isPassword ) &&
		! TYPES_WITHOUT_SIMPLE_VALUE.includes( type ) &&
		typeof value !== 'object';

	return hasTypeRender ? (
		<TypeRender item={ item } field={ compiled.field } />
	) : (
		summarize( value, isPassword )
	);
}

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
import { useContext } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';

/**
 * Internal dependencies.
 */
import { toRows } from '../fields/values';
import { FormContext } from './context';
import { ErrorBoundary } from './ErrorBoundary';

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

	const setValue = ( value ) => {
		// `data` is as old as this render, and would undo a sibling written
		// earlier in the same handler. A panel modal gives a draft instead,
		// which only `data` holds.
		const item = data === form.data ? form.getItem() : data;

		onChange( field.setValue( { item, value } ) );
	};

	return (
		<ErrorBoundary>
			<Edit
				socket={ socket }
				value={ field.getValue( { item: data } ) }
				onChange={ setValue }
				validity={ validity }
			/>
		</ErrorBoundary>
	);
}

const summarize = ( value ) => {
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
 * Shows a field without editing it, with the plugin's `render` or a summary.
 *
 * @param {Object} props       The props DataForms gives.
 * @param {Object} props.item  The item to show.
 * @param {Object} props.field The DataForms field.
 * @return {?Object} The rendered value.
 */
export function CustomRender( { item, field } ) {
	const { socket, definition } =
		useContext( FormContext ).compiled.byId[ field.id ];
	const value = field.getValue( { item } );
	const Render = definition.render;

	return Render ? (
		<ErrorBoundary>
			<Render socket={ socket } value={ value } />
		</ErrorBoundary>
	) : (
		summarize( value )
	);
}

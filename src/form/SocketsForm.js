/**
 * WordPress dependencies.
 */
import { DataForm } from '@wordpress/dataviews';
import { useMemo } from '@wordpress/element';

/**
 * Internal dependencies.
 */
import { ErrorBoundary } from './ErrorBoundary';

/**
 * Draws compiled sockets with one DataForm.
 *
 * @param {Object}   props           The component props.
 * @param {Object}   props.compiled  The compiled form.
 * @param {Array}    [props.entries] The form entries to draw; all by default.
 * @param {Object}   props.data      The item to edit.
 * @param {Function} props.onChange  Takes the edited part of the item.
 * @param {Object}   props.validity  The validity of the whole compiled form.
 * @return {Object} The rendered form.
 */
export function SocketsForm( {
	compiled,
	entries = compiled.form.fields,
	data,
	onChange,
	validity,
} ) {
	const form = useMemo(
		() => ( { ...compiled.form, fields: entries } ),
		[ compiled, entries ]
	);

	return (
		<ErrorBoundary>
			<DataForm
				data={ data }
				fields={ compiled.fields }
				form={ form }
				onChange={ onChange }
				validity={ validity }
			/>
		</ErrorBoundary>
	);
}

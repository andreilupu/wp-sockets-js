/**
 * WordPress dependencies.
 */
import { createInterpolateElement, useContext } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

/**
 * Internal dependencies.
 */
import { FormContext } from './context';

/**
 * Stands in for a field whose type nobody registered, both as its `Edit` and as
 * its `render`. Module-level so that its identity never changes.
 *
 * @param {Object} props       The props DataForms gives.
 * @param {Object} props.field The DataForms field.
 * @return {Object} The rendered notice.
 */
export function UnknownField( { field } ) {
	const { socket } = useContext( FormContext ).compiled.byId[ field.id ];

	return (
		<div className="notice notice-warning inline">
			<p>
				{ createInterpolateElement(
					// translators: <type /> is the name of the type.
					__( 'Unknown socket type: <type />', 'wp-sockets' ),
					{ type: <code>{ String( socket.type ) }</code> }
				) }
			</p>
		</div>
	);
}

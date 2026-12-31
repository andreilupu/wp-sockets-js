/**
 * WordPress dependencies.
 */
import { useContext } from '@wordpress/element';

/**
 * Internal dependencies.
 */
import { FormContext } from './context';

const noop = () => {};

/**
 * Reads and writes a setting from inside a custom field, normally that of
 * another field: a field's own value comes in its props.
 *
 * @example
 * const [ size, setSize ] = useSocketValue( 'size' );
 *
 * @param {string} id Setting id.
 * @return {[*, Function, ?Object]} The value as the screen shows it, a function that writes it, and the form's `getSetting`, `setSetting` and `setSettings`. Outside a form there is no value and nothing is written.
 */
export function useSocketValue( id ) {
	const fieldStore = useContext( FormContext )?.fieldStore;

	if ( ! fieldStore ) {
		return [ undefined, noop, null ];
	}

	return [
		fieldStore.getSetting( id ),
		( value ) => fieldStore.setSetting( id, value ),
		fieldStore,
	];
}

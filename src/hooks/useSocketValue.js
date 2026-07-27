/**
 * WordPress dependencies.
 */
import { useContext } from '@wordpress/element';

/**
 * Internal dependencies.
 */
import { DataHelperContext } from './../contexts';

/**
 * Read and write one setting from inside a socket component.
 *
 * This is the missing half of the custom socket API. Socket types are registered
 * through the `{appId}Sockets.socketType{Type}` filter, but the value itself lives
 * in the active data helper — not on the socket config — so without access to
 * that helper a custom socket can only display, never edit.
 *
 * Works for any registered data helper (options, user meta, a custom one), and
 * inside a `dataform` socket as well, since the helper is provided by the app
 * rather than by the renderer.
 *
 * @example
 * const [ value, setValue ] = useSocketValue( socket.id );
 *
 * @param {string} id Setting id, normally the socket's `id`.
 * @return {[*, Function, Object|null]} Current value, a setter, and the helper
 *                                     itself for less common needs such as
 *                                     `setSettings` or `isSaving`.
 */
export const useSocketValue = ( id ) => {
	const dataHelper = useContext( DataHelperContext );

	const setValue = ( value ) => {
		if ( dataHelper ) {
			dataHelper.setSetting( id, value );
		}
	};

	return [
		dataHelper ? dataHelper.getSetting( id ) : undefined,
		setValue,
		dataHelper,
	];
};

const warned = new Set();

/**
 * Logs a console warning, once for each pair of app and message.
 *
 * @param {string} appId   The app the warning is about.
 * @param {string} message What to tell the developer.
 */
export function warnOnce( appId, message ) {
	const key = JSON.stringify( [ appId, message ] );

	if ( warned.has( key ) ) {
		return;
	}
	warned.add( key );

	// eslint-disable-next-line no-console
	console.warn( `WP Sockets (${ appId }): ${ message }` );
}

/**
 * WordPress dependencies.
 */
import { createRoot } from '@wordpress/element';

/**
 * Internal dependencies.
 */
import { SocketsWpApp } from './SocketsWpApp';

/**
 * Mounts a settings page. It does nothing when its element is not on the page.
 *
 * @param {string} id                 App id.
 * @param {Object} [options]          The options of `SocketsWpApp`, `sockets` included.
 * @param {string} [options.selector] Where to mount; `#wp-sockets-root-{id}` by default.
 */
export function createSocketsWpRoot( id, options = {} ) {
	const element = document.querySelector(
		options.selector || `#wp-sockets-root-${ id }`
	);

	if ( element ) {
		createRoot( element ).render(
			<SocketsWpApp id={ id } options={ options } />
		);
	}
}

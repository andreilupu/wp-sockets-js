/**
 * Browser globals the WordPress components use and jsdom does not provide.
 */

const { TextDecoder, TextEncoder } = require( 'util' );

if ( ! global.ResizeObserver ) {
	global.ResizeObserver = class {
		observe() {}
		unobserve() {}
		disconnect() {}
	};
}

if ( ! global.TextEncoder ) {
	global.TextEncoder = TextEncoder;
}

if ( ! global.TextDecoder ) {
	global.TextDecoder = TextDecoder;
}

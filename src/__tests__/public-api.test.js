/**
 * Internal dependencies.
 */
import * as api from '../index';

describe( 'public API', () => {
	it( 'exports exactly the public API', () => {
		expect( Object.keys( api ).sort() ).toEqual( [
			'SocketsWpApp',
			'createSocketsWpRoot',
			'registerFieldType',
			'registerSectionLayout',
			'registerStore',
			'useOptionStore',
			'useRestStore',
			'useSocketValue',
			'useUserStore',
		] );
	} );

	it( 'writes nothing to window', () => {
		expect( window.WPSockets ).toBeUndefined();
	} );
} );

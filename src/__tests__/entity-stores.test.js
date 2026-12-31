/**
 * External dependencies.
 */
import { act, waitFor } from '@testing-library/react';

/**
 * WordPress dependencies.
 */
import { store as coreStore } from '@wordpress/core-data';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import { createElement } from '@wordpress/element';

/**
 * Internal dependencies.
 */
import { useOptionStore } from '../stores/useOptionStore';
import { useUserStore } from '../stores/useUserStore';
import { mockApi } from './helpers/api-mock';
import { renderAsync } from './helpers/render';
import { describeStoreContract } from './helpers/store-contract';

jest.mock( '@wordpress/api-fetch' );

const APP = 'test_app';
const SETTINGS = '/wp/v2/settings';
const ME = '/wp/v2/users/me';
const USER = '/wp/v2/users/7';

const fail = () => {
	throw { code: 'rest_error', message: 'The server said no.' };
};

/**
 * Mounts a store in a registry of its own, on a mocked server.
 *
 * @param {Function} useStore The store.
 * @param {string}   path     Route of the record that holds the settings.
 * @param {Object}   options  The contract's options, plus `routes`: handlers for other requests, keyed by method and path, that replace the server's own, and `unregistered`: the record has no key for the app.
 * @return {Promise<Object>} The contract's `store`, `requests` and `release`, plus `calls`, every request as method and path, and `renders`, the store object of every render.
 */
async function setup( useStore, path, options ) {
	const {
		stored,
		failLoad,
		failSave,
		holdLoad,
		holdSave,
		answer = ( values ) => values,
		routes,
		unregistered,
	} = options;
	const calls = [];
	const requests = [];
	// The site's record has no id, a user's has.
	const record = {
		...( path === USER && { id: 7 } ),
		title: 'Not ours',
		...( ! unregistered && { [ APP ]: stored } ),
	};
	const handlers = {
		[ `OPTIONS ${ SETTINGS }` ]: () => ( {} ),
		[ `GET ${ ME }` ]: () => ( { id: 7 } ),
		...routes,
	};
	let letGo;
	const held = new Promise( ( resolve ) => {
		letGo = resolve;
	} );

	mockApi( async ( { path: requested, method, data } ) => {
		const call = `${ method } ${ requested.split( '?' )[ 0 ] }`;
		calls.push( call );

		if ( handlers[ call ] ) {
			return handlers[ call ]();
		}
		if ( call === `GET ${ path }` ) {
			await ( holdLoad && held );
			return failLoad ? fail() : { ...record };
		}
		if ( method !== 'GET' && call.endsWith( ` ${ path }` ) ) {
			requests.push( { method, data } );
			await ( holdSave && held );
			if ( failSave ) {
				fail();
			}
			record[ APP ] = answer( data[ APP ] );
			return { ...record };
		}
		throw new Error( `Unexpected request: ${ call }` );
	} );

	const registry = createRegistry();
	registry.register( coreStore );

	const renders = [];
	let current;
	const Page = () => {
		current = useStore( APP );
		renders.push( current );
		return null;
	};

	await renderAsync(
		createElement(
			RegistryProvider,
			{ value: registry },
			createElement( Page )
		)
	);
	await waitFor( () =>
		holdLoad
			? expect( calls ).toContain( `GET ${ path }` )
			: expect( current.isLoading ).toBe( false )
	);

	return {
		store: () => current,
		requests,
		calls,
		renders,
		release: () =>
			act( async () => {
				letGo();
				await new Promise( ( resolve ) => setTimeout( resolve ) );
			} ),
	};
}

const setupOption = ( options ) => setup( useOptionStore, SETTINGS, options );
const setupUser = ( options ) => setup( useUserStore, USER, options );

describeStoreContract( 'option', { setup: setupOption } );
describeStoreContract( 'user', { setup: setupUser } );

describe.each( [
	[ 'option', setupOption, 'show_in_rest' ],
	[ 'user', setupUser, 'register_rest_field' ],
] )( '%s', ( name, mount, howToRegister ) => {
	it( 'sends nothing when nothing was edited, and says it is saved', async () => {
		const { store, requests } = await mount( { stored: { a: 'one' } } );
		let result;

		await act( async () => {
			result = await store().saveSettings();
		} );
		expect( result ).toBe( true );

		// Put back, so there is nothing to save either.
		act( () => store().setSetting( 'a', 'two' ) );
		act( () => store().setSetting( 'a', 'one' ) );
		await act( async () => {
			result = await store().saveSettings();
		} );
		expect( result ).toBe( true );
		expect( requests ).toEqual( [] );
	} );

	it( 'reports a record that has no key for the app', async () => {
		const { store, requests } = await mount( { unregistered: true } );
		let result;

		expect( store().isLoading ).toBe( false );
		expect( store().loadError.message ).toContain( `"${ APP }"` );
		expect( store().loadError.message ).toContain( howToRegister );

		await act( async () => {
			store().setSetting( 'a', 'edited' );
			result = await store().saveSettings();
		} );
		expect( result ).toBe( false );
		expect( requests ).toEqual( [] );
		expect( store().getSetting( 'a' ) ).toBeUndefined();
	} );

	it( 'takes null for a record without values', async () => {
		const { store } = await mount( { stored: null } );

		expect( store().loadError ).toBeFalsy();
		act( () => store().setSetting( 'a', 'edited' ) );
		expect( store().getSetting( 'a' ) ).toBe( 'edited' );
	} );
} );

describe( 'option', () => {
	it( 'reports a load that failed before the settings were asked for', async () => {
		const { store, calls } = await setupOption( {
			routes: { [ `OPTIONS ${ SETTINGS }` ]: fail },
		} );

		expect( store().isLoading ).toBe( false );
		expect( store().loadError ).toBeInstanceOf( Error );
		expect( calls ).not.toContain( `GET ${ SETTINGS }` );
	} );

	it( 'sends the whole object', async () => {
		const { store, requests } = await setupOption( {
			stored: { a: 'one', b: 'two' },
		} );

		await act( async () => {
			const { setSetting, saveSettings } = store();

			setSetting( 'a', 'edited' );
			await saveSettings();
		} );

		expect( requests ).toEqual( [
			{ method: 'POST', data: { [ APP ]: { a: 'edited', b: 'two' } } },
		] );
	} );

	it( 'shows what the server stored next to an edit made during the save', async () => {
		const { store, release } = await setupOption( {
			stored: { a: 'one', b: 'two' },
			holdSave: true,
			answer: ( values ) => ( { ...values, a: 'cleaned' } ),
		} );
		let saving;

		act( () => store().setSetting( 'a', ' x ' ) );
		await act( async () => {
			saving = store().saveSettings();
		} );
		act( () => store().setSetting( 'b', 'y' ) );
		await release();
		await act( async () => {
			await saving;
		} );

		expect( store().getSetting( 'a' ) ).toBe( 'cleaned' );
		expect( store().getSetting( 'b' ) ).toBe( 'y' );
		expect( store().hasUnsavedEdits ).toBe( true );
	} );

	it( 'sends a second save at once, with the values of its own call', async () => {
		const { store, requests, release } = await setupOption( {
			stored: { a: 'one', b: 'two' },
			holdSave: true,
			answer: ( { a, b } ) => ( { a: a.trim(), b: b.trim() } ),
		} );
		let saves;

		await act( async () => {
			const { setSetting, saveSettings } = store();

			setSetting( 'a', ' x ' );
			const first = saveSettings();
			setSetting( 'b', ' y ' );
			saves = Promise.all( [ first, saveSettings() ] );
		} );
		expect( requests ).toHaveLength( 2 );

		await release();
		await act( async () => {
			await saves;
		} );

		expect( requests.map( ( { data } ) => data[ APP ] ) ).toEqual( [
			{ a: ' x ', b: 'two' },
			{ a: ' x ', b: ' y ' },
		] );
		expect( store().getSetting( 'a' ) ).toBe( 'x' );
		expect( store().getSetting( 'b' ) ).toBe( 'y' );
		expect( store().hasUnsavedEdits ).toBe( false );
	} );

	it( 'keeps what another component wrote while a save is pending', async () => {
		let other;
		const { store, release } = await setup(
			( appId ) => {
				other = useOptionStore( appId );
				return useOptionStore( appId );
			},
			SETTINGS,
			{ stored: { a: false }, holdSave: true }
		);
		let saving;

		act( () => store().setSetting( 'a', true ) );
		await act( async () => {
			saving = store().saveSettings();
		} );
		act( () => other.setSetting( 'a', false ) );
		await release();
		await act( async () => {
			await saving;
		} );

		expect( store().getSetting( 'a' ) ).toBe( false );
		expect( store().hasUnsavedEdits ).toBe( true );
	} );

	it( 'has no unsaved edits when the server answers with an empty PHP array', async () => {
		const { store } = await setupOption( {
			stored: [],
			answer: () => [],
		} );

		act( () => store().setSetting( 'a', 'one' ) );
		await act( async () => {
			await store().saveSettings();
		} );

		expect( store().hasUnsavedEdits ).toBe( false );
	} );

	it( 'never replaces values it has not read', async () => {
		const { store, requests, release } = await setupOption( {
			stored: { a: 'one', b: 'two' },
			holdLoad: true,
		} );
		let result;

		await act( async () => {
			store().setSetting( 'a', 'edited' );
			result = await store().saveSettings();
		} );
		await release();

		expect( result ).toBe( false );
		expect( requests ).toEqual( [] );
		expect( store().getSetting( 'a' ) ).toBe( 'one' );
		expect( store().getSetting( 'b' ) ).toBe( 'two' );
	} );
} );

describe( 'user', () => {
	it( 'is loading from the first render until the values arrive', async () => {
		const { renders } = await setupUser( { stored: { a: 'one' } } );
		const states = renders.map( ( { isLoading, loadError, getSetting } ) =>
			isLoading ? 'loading' : loadError ?? getSetting( 'a' )
		);

		expect( states[ 0 ] ).toBe( 'loading' );
		expect( [ ...new Set( states ) ] ).toEqual( [ 'loading', 'one' ] );
	} );

	it( "saves under the current user's id", async () => {
		const { store, requests } = await setupUser( {
			stored: { a: 'one', b: 'two' },
		} );

		act( () => store().setSetting( 'a', 'edited' ) );
		await act( async () => {
			await store().saveSettings();
		} );

		expect( requests ).toEqual( [
			{
				method: 'PUT',
				data: { id: 7, [ APP ]: { a: 'edited', b: 'two' } },
			},
		] );
	} );

	it.each( [
		[ 'the request failed', fail ],
		[ 'the answer has no id', () => ( {} ) ],
	] )(
		'reports that the current user could not be loaded: %s',
		async ( reason, answerMe ) => {
			const { store, calls } = await setupUser( {
				routes: { [ `GET ${ ME }` ]: answerMe },
			} );

			expect( store().isLoading ).toBe( false );
			expect( store().loadError ).toBeTruthy();
			expect( store().getSetting( 'a' ) ).toBeUndefined();
			// Without an id, core-data would ask for the list of users.
			expect( calls ).toEqual( [ `GET ${ ME }` ] );
		}
	);
} );

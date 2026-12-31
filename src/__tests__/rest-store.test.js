/**
 * External dependencies.
 */
import { act, waitFor } from '@testing-library/react';

/**
 * WordPress dependencies.
 */
import { createElement, Fragment, StrictMode } from '@wordpress/element';

/**
 * Internal dependencies.
 */
import { useRestStore } from '../stores/useRestStore';
import { mockApi } from './helpers/api-mock';
import { renderAsync } from './helpers/render';
import { describeStoreContract } from './helpers/store-contract';

jest.mock( '@wordpress/api-fetch' );

const PATH = '/test/v1/settings';

const fail = () => {
	throw { code: 'rest_error', message: 'The server said no.' };
};

/**
 * A promise and the function that resolves it.
 *
 * @return {Object} `{ held, letGo }`.
 */
function createGate() {
	let letGo;
	const held = new Promise( ( resolve ) => {
		letGo = resolve;
	} );
	return { held, letGo };
}

/**
 * Lets a held request go on, and the updates that follow settle.
 *
 * @param {Function} letGo Resolves what holds the request.
 * @return {Promise<void>} Resolves when settled.
 */
const releaseWith = ( letGo ) =>
	act( async () => {
		letGo();
		await new Promise( ( resolve ) => setTimeout( resolve ) );
	} );

/**
 * Mounts the store for a path.
 *
 * @param {Object} storeOptions The store's options.
 * @param {*}      [Wrapper]    What to render the page in.
 * @return {Promise<Object>} `store()`, the current store object, and `setPath( path )`.
 */
async function mount( storeOptions, Wrapper = Fragment ) {
	let current;
	const Page = ( props ) => {
		current = useRestStore( 'test_app', props.storeOptions );
		return null;
	};
	const toPage = ( options ) =>
		createElement(
			Wrapper,
			null,
			createElement( Page, { storeOptions: options } )
		);
	const { rerender } = await renderAsync( toPage( storeOptions ) );

	return {
		store: () => current,
		setPath: ( path ) => act( async () => rerender( toPage( { path } ) ) ),
	};
}

/**
 * Mounts the store on a mocked server that changes the values it is sent and
 * answers with all of them.
 *
 * @param {Object} options The options `describeStoreContract` lists.
 * @return {Promise<Object>} The contract's `store`, `requests` and `release`.
 */
async function setup( options ) {
	const {
		stored,
		failLoad,
		failSave,
		holdLoad,
		holdSave,
		answer = ( values ) => values,
	} = options;
	const requests = [];
	const { held, letGo } = createGate();
	let values = stored;

	mockApi( async ( { path, method, data } ) => {
		if ( path !== PATH ) {
			throw new Error( `Unexpected request: ${ method } ${ path }` );
		}
		if ( method === 'GET' ) {
			await ( holdLoad && held );
			return failLoad ? fail() : values;
		}
		requests.push( { method, data } );
		await ( holdSave && held );
		if ( failSave ) {
			fail();
		}
		values = answer( { ...values, ...data } );
		return values;
	} );

	const { store } = await mount( { path: PATH } );
	await waitFor( () =>
		expect( store().isLoading ).toBe( Boolean( holdLoad ) )
	);

	return { store, requests, release: () => releaseWith( letGo ) };
}

const save = async ( store ) => {
	let result;
	await act( async () => {
		result = await store().saveSettings();
	} );
	return result;
};

describeStoreContract( 'rest', { setup } );

describe( 'rest', () => {
	it( 'sends only what changed', async () => {
		const { store, requests } = await setup( { stored: { a: 1, b: 2 } } );

		act( () => store().setSetting( 'b', 3 ) );
		await save( store );

		expect( requests ).toEqual( [ { method: 'POST', data: { b: 3 } } ] );
	} );

	it( 'sends a cleared number as null', async () => {
		const { store, requests } = await setup( { stored: { n: 5 } } );

		act( () => store().setSetting( 'n', null ) );
		await save( store );

		expect( requests[ 0 ].data ).toEqual( { n: null } );
	} );

	it( 'drops an edit that was undone', async () => {
		const { store } = await setup( {
			stored: { a: 'one', rows: [ { b: 'two' } ] },
		} );

		act( () =>
			store().setSettings( { a: 'x', rows: [ { b: 'two' }, {} ] } )
		);
		act( () =>
			store().setSettings( { a: 'one', rows: [ { b: 'two' } ] } )
		);

		expect( store().hasUnsavedEdits ).toBe( false );
	} );

	it( 'takes over what another client changed', async () => {
		const { store } = await setup( {
			stored: { a: 'one', b: 'two' },
			answer: ( values ) => ( { ...values, a: 'theirs' } ),
		} );

		act( () => store().setSetting( 'b', 'mine' ) );
		await save( store );

		expect( store().getSetting( 'a' ) ).toBe( 'theirs' );
		expect( store().getSetting( 'b' ) ).toBe( 'mine' );
	} );

	it( 'keeps an edit made while saving', async () => {
		const { store, requests, release } = await setup( {
			stored: { a: false, b: 'two' },
			holdSave: true,
		} );
		let saving;

		act( () => store().setSetting( 'a', true ) );
		await act( async () => {
			saving = store().saveSettings();
		} );
		// Puts back what is stored now, which is not what will be stored.
		act( () => store().setSetting( 'a', false ) );
		await release();
		await act( async () => {
			await saving;
		} );
		await save( store );

		expect( requests.map( ( { data } ) => data ) ).toEqual( [
			{ a: true },
			{ a: false },
		] );
		expect( store().hasUnsavedEdits ).toBe( false );
	} );

	it.each( [
		[ 'null', null ],
		[ 'a string', '<html></html>' ],
	] )(
		'treats an answer that is not an object as a failure: %s',
		async ( name, body ) => {
			const { store } = await setup( {
				stored: { a: 'one' },
				answer: () => body,
			} );

			act( () => store().setSetting( 'a', 'edited' ) );

			await act( async () => {
				await expect( store().saveSettings() ).rejects.toThrow();
			} );
			expect( store().isSaving ).toBe( false );
			expect( store().hasUnsavedEdits ).toBe( true );
			expect( store().getSetting( 'a' ) ).toBe( 'edited' );

			const loaded = await setup( { stored: body } );

			expect( loaded.store().loadError ).toBeInstanceOf( Error );
		}
	);

	it.each( [
		[ 'no options', undefined ],
		[ 'no path', {} ],
	] )( 'needs a path: %s', async ( name, storeOptions ) => {
		const handler = jest.fn();
		mockApi( handler );

		const { store } = await mount( storeOptions );
		act( () => store().setSetting( 'a', 'one' ) );

		expect( store().isLoading ).toBe( false );
		expect( store().loadError ).toBeInstanceOf( Error );
		expect( store().getSetting( 'a' ) ).toBeUndefined();
		expect( await save( store ) ).toBe( false );
		expect( handler ).not.toHaveBeenCalled();
	} );

	it( 'recovers when a failed load is followed by a successful one', async () => {
		const requests = [];
		let loads = 0;

		mockApi( async ( { method, data } ) => {
			if ( method === 'GET' ) {
				loads++;
				return loads === 1 ? fail() : { a: 'one' };
			}
			requests.push( data );
			return data;
		} );

		// React runs the effect of a new component twice in strict mode.
		const { store } = await mount( { path: PATH }, StrictMode );
		await waitFor( () =>
			expect( store().getSetting( 'a' ) ).toBe( 'one' )
		);

		expect( loads ).toBe( 2 );
		expect( store().isLoading ).toBe( false );
		expect( store().loadError ).toBeNull();

		act( () => store().setSetting( 'a', 'edited' ) );

		expect( await save( store ) ).toBe( true );
		expect( requests ).toEqual( [ { a: 'edited' } ] );
	} );

	describe( 'with two loads of one path under way', () => {
		const superseded = () => ( { a: 'superseded' } );
		const latest = () => ( { a: 'latest' } );

		/**
		 * Mounts the store in strict mode, which starts two loads, and answers
		 * them one after the other.
		 *
		 * @param {Array<Function>} answers What the first and the second load answer.
		 * @param {Array<number>}   order   Which load is answered first, and which next.
		 * @return {Promise<Object>} `store()` and `requests`, the values sent by saves.
		 */
		const loadTwice = async ( answers, order ) => {
			const gates = [];
			const requests = [];

			mockApi( async ( { method, data } ) => {
				if ( method === 'GET' ) {
					const gate = createGate();
					const answer = answers[ gates.length ];

					gates.push( gate );
					await gate.held;
					return answer();
				}
				requests.push( data );
				return { ...latest(), ...data };
			} );

			const { store } = await mount( { path: PATH }, StrictMode );

			expect( gates ).toHaveLength( 2 );
			for ( const index of order ) {
				await releaseWith( gates[ index ].letGo );
			}
			expect( store().isLoading ).toBe( false );
			return { store, requests };
		};

		it.each( [
			[ 'the superseded one fails last', fail, [ 1, 0 ] ],
			[ 'the superseded one fails first', fail, [ 0, 1 ] ],
			[ 'the superseded one succeeds last', superseded, [ 1, 0 ] ],
			[ 'the superseded one succeeds first', superseded, [ 0, 1 ] ],
		] )(
			'shows the values of the latest: %s',
			async ( name, first, order ) => {
				const { store, requests } = await loadTwice(
					[ first, latest ],
					order
				);

				expect( store().loadError ).toBeNull();
				expect( store().getSetting( 'a' ) ).toBe( 'latest' );

				act( () => store().setSetting( 'b', 'edited' ) );

				expect( await save( store ) ).toBe( true );
				expect( requests ).toEqual( [ { b: 'edited' } ] );
				expect( store().getSetting( 'b' ) ).toBe( 'edited' );
			}
		);

		it.each( [
			[ 'last', [ 1, 0 ] ],
			[ 'first', [ 0, 1 ] ],
		] )(
			'reports that the latest failed when the superseded one succeeds %s',
			async ( name, order ) => {
				const { store } = await loadTwice(
					[ superseded, fail ],
					order
				);

				expect( store().loadError ).toBeTruthy();
				expect( store().getSetting( 'a' ) ).toBeUndefined();
			}
		);

		it( 'is loading until the latest answers', async () => {
			const { held } = createGate();
			let loads = 0;

			mockApi( async () => {
				loads++;
				await ( loads === 2 && held );
				return superseded();
			} );

			const { store } = await mount( { path: PATH }, StrictMode );

			expect( loads ).toBe( 2 );
			expect( store().isLoading ).toBe( true );
			expect( store().getSetting( 'a' ) ).toBeUndefined();
		} );
	} );

	it( 'ignores a late answer for an old path', async () => {
		const { held, letGo } = createGate();

		mockApi( async ( { path } ) => {
			if ( path === '/old' ) {
				await held;
			}
			return { a: path };
		} );

		const { store, setPath } = await mount( { path: '/old' } );
		await setPath( '/new' );
		await waitFor( () =>
			expect( store().getSetting( 'a' ) ).toBe( '/new' )
		);
		await releaseWith( letGo );

		expect( store().getSetting( 'a' ) ).toBe( '/new' );
	} );

	it( 'loads again for a new path, without the edits of the old one', async () => {
		const { held, letGo } = createGate();

		mockApi( async ( { path } ) => {
			if ( path === '/new' ) {
				await held;
			}
			return { a: path };
		} );

		const { store, setPath } = await mount( { path: '/old' } );
		act( () => store().setSetting( 'a', 'edited' ) );
		await setPath( '/new' );

		expect( store().isLoading ).toBe( true );
		expect( store().getSetting( 'a' ) ).toBeUndefined();
		expect( store().hasUnsavedEdits ).toBe( false );

		await releaseWith( letGo );

		expect( store().getSetting( 'a' ) ).toBe( '/new' );
	} );

	it( 'does not send anything when nothing changed', async () => {
		const { store, requests } = await setup( { stored: { a: 'one' } } );

		expect( await save( store ) ).toBe( true );
		expect( requests ).toEqual( [] );
	} );
} );

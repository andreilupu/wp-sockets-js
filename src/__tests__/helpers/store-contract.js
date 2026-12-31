/**
 * External dependencies.
 */
import { act, waitFor } from '@testing-library/react';

/**
 * Saves, and lets the updates that follow settle.
 *
 * @param {Object} store The store object.
 * @return {Promise<*>} What the save resolved to, or `false` when it was rejected.
 */
async function save( store ) {
	let result;

	await act( async () => {
		result = await store.saveSettings().catch( () => false );
	} );
	return result;
}

/**
 * Edits, saves, writes again while that save is pending, and lets it end.
 *
 * @param {Object}   mounted What `setup` gave, with `holdSave`.
 * @param {Object}   edits   Values edited before the save.
 * @param {Object}   later   Values written while the save is pending.
 * @param {Function} [check] Called while the save is pending, after the write.
 */
async function writeDuringSave( mounted, edits, later, check ) {
	const { store, release } = mounted;
	let saving;

	act( () => store().setSettings( edits ) );
	await act( async () => {
		saving = store()
			.saveSettings()
			.catch( () => false );
	} );
	await waitFor( () => expect( store().isSaving ).toBe( true ) );
	act( () => store().setSettings( later ) );
	check?.();

	await release();
	await act( async () => {
		await saving;
	} );
	expect( store().isSaving ).toBe( false );
}

/**
 * Checks a store against the contract every page relies on.
 *
 * `setup( options )` mounts the store on a mocked server and resolves to
 * `{ store(), requests, release() }`: the current store object, the write
 * requests as `{ method, data }`, and an async function that lets the held
 * request go on. It resolves once loading ended, or with `holdLoad` while the
 * store is still loading. Its options:
 *
 * - `stored`: the values on the server;
 * - `failLoad`, `failSave`: that request fails;
 * - `holdLoad`, `holdSave`: that request stays pending until `release()`;
 * - `answer( values )`: the values the server stores and returns for a save, by default the ones it was sent.
 *
 * @param {string}   name          The store's name.
 * @param {Object}   options       Options.
 * @param {Function} options.setup Mounts the store.
 */
// eslint-disable-next-line jest/no-export -- shared by the tests of several stores.
export function describeStoreContract( name, { setup } ) {
	describe( `${ name }: store contract`, () => {
		it( 'is loading until the values arrive', async () => {
			const { store, release } = await setup( {
				stored: { a: 'one' },
				holdLoad: true,
			} );

			expect( store().isLoading ).toBe( true );
			expect( store().loadError ).toBeFalsy();

			await release();

			expect( store().isLoading ).toBe( false );
			expect( store().getSetting( 'a' ) ).toBe( 'one' );
		} );

		it( 'reads stored values, and undefined for what is not stored', async () => {
			const { store } = await setup( {
				stored: { a: 'one', off: false, cleared: null },
			} );

			expect( store().loadError ).toBeFalsy();
			expect( store().isSaving ).toBe( false );
			expect( store().hasUnsavedEdits ).toBe( false );
			expect( store().getSetting( 'a' ) ).toBe( 'one' );
			expect( store().getSetting( 'off' ) ).toBe( false );
			expect( store().getSetting( 'cleared' ) ).toBeNull();
			expect( store().getSetting( 'missing' ) ).toBeUndefined();
		} );

		it( 'reads an empty PHP array as no values', async () => {
			const { store } = await setup( { stored: [] } );

			expect( store().loadError ).toBeFalsy();
			expect( store().getSetting( 'a' ) ).toBeUndefined();

			act( () => store().setSetting( 'a', 'one' ) );

			expect( store().getSetting( 'a' ) ).toBe( 'one' );
		} );

		it( 'edits one value', async () => {
			const { store, requests } = await setup( {
				stored: { a: 'one', b: 'two' },
			} );

			act( () => store().setSetting( 'a', 'edited' ) );

			expect( store().getSetting( 'a' ) ).toBe( 'edited' );
			expect( store().getSetting( 'b' ) ).toBe( 'two' );
			expect( store().hasUnsavedEdits ).toBe( true );
			expect( requests ).toEqual( [] );
		} );

		it( 'edits several in one step', async () => {
			const { store } = await setup( {
				stored: { a: 'one', b: 'two', c: 'three' },
			} );

			act( () => store().setSettings( { a: 'x', b: 'y' } ) );

			expect( store().getSetting( 'a' ) ).toBe( 'x' );
			expect( store().getSetting( 'b' ) ).toBe( 'y' );
			expect( store().getSetting( 'c' ) ).toBe( 'three' );
			expect( store().hasUnsavedEdits ).toBe( true );
		} );

		it( 'replaces a list as a whole', async () => {
			const { store } = await setup( {
				stored: { rows: [ { a: '1', b: '2' }, { a: '3' } ] },
			} );

			act( () => store().setSetting( 'rows', [ { a: 'x' } ] ) );

			expect( store().getSetting( 'rows' ) ).toEqual( [ { a: 'x' } ] );
		} );

		it( 'keeps both of two edits in one handler', async () => {
			const { store } = await setup( { stored: { a: 'one', b: 'two' } } );
			const read = [];

			// One store object for the whole handler, as a component has.
			act( () => {
				const { getSetting, setSetting, setSettings } = store();

				setSettings( { a: 'x' } );
				read.push( getSetting( 'a' ) );
				setSettings( { b: 'y' } );
				read.push( getSetting( 'a' ), getSetting( 'b' ) );
				setSetting( 'a', 'z' );
				read.push( getSetting( 'a' ), getSetting( 'b' ) );
			} );

			expect( read ).toEqual( [ 'x', 'x', 'y', 'z', 'y' ] );
			expect( store().getSetting( 'a' ) ).toBe( 'z' );
			expect( store().getSetting( 'b' ) ).toBe( 'y' );
		} );

		it( 'keeps reading values while saving', async () => {
			const { store, release } = await setup( {
				stored: { a: 'one', b: 'two' },
				holdSave: true,
			} );
			let saving;

			act( () => store().setSetting( 'a', 'edited' ) );
			await act( async () => {
				saving = store().saveSettings();
			} );
			await waitFor( () => expect( store().isSaving ).toBe( true ) );

			expect( store().getSetting( 'a' ) ).toBe( 'edited' );
			expect( store().getSetting( 'b' ) ).toBe( 'two' );

			await release();
			await act( async () => {
				await saving;
			} );

			expect( store().isSaving ).toBe( false );
			expect( store().getSetting( 'a' ) ).toBe( 'edited' );
		} );

		it( 'keeps an edit made while a save is pending', async () => {
			const mounted = await setup( {
				stored: { a: 'one', b: 'two' },
				holdSave: true,
			} );
			const { store, requests } = mounted;

			await writeDuringSave( mounted, { a: 'x' }, { b: 'y' }, () =>
				expect( store().getSetting( 'b' ) ).toBe( 'y' )
			);

			expect( requests ).toHaveLength( 1 );
			expect( store().getSetting( 'a' ) ).toBe( 'x' );
			expect( store().getSetting( 'b' ) ).toBe( 'y' );
			expect( store().hasUnsavedEdits ).toBe( true );
		} );

		it( 'keeps an edit that puts back the stored value while a save is pending', async () => {
			const mounted = await setup( {
				stored: { a: false },
				holdSave: true,
			} );
			const { store } = mounted;

			await writeDuringSave( mounted, { a: true }, { a: false }, () =>
				expect( store().getSetting( 'a' ) ).toBe( false )
			);

			expect( store().getSetting( 'a' ) ).toBe( false );
			expect( store().hasUnsavedEdits ).toBe( true );
		} );

		it( 'keeps an edit that puts back the stored value while a save that fails is pending, with no unsaved edits left', async () => {
			const mounted = await setup( {
				stored: { a: false },
				holdSave: true,
				failSave: true,
			} );
			const { store } = mounted;

			await writeDuringSave( mounted, { a: true }, { a: false }, () =>
				expect( store().getSetting( 'a' ) ).toBe( false )
			);

			expect( store().getSetting( 'a' ) ).toBe( false );
			expect( store().hasUnsavedEdits ).toBe( false );
		} );

		it( 'keeps the edits of a failed save, with those made meanwhile on top', async () => {
			const mounted = await setup( {
				stored: { a: 'one', b: 'two' },
				holdSave: true,
				failSave: true,
			} );
			const { store } = mounted;

			await writeDuringSave( mounted, { a: 'x', b: 'y' }, { b: 'z' } );

			expect( store().getSetting( 'a' ) ).toBe( 'x' );
			expect( store().getSetting( 'b' ) ).toBe( 'z' );
			expect( store().hasUnsavedEdits ).toBe( true );
		} );

		it( 'has no unsaved edits when what was written during a save is what the server stored', async () => {
			const mounted = await setup( {
				stored: { a: 'one' },
				holdSave: true,
				answer: () => ( { a: 'cleaned' } ),
			} );
			const { store } = mounted;

			await writeDuringSave( mounted, { a: ' x ' }, { a: 'cleaned' } );

			expect( store().getSetting( 'a' ) ).toBe( 'cleaned' );
			expect( store().hasUnsavedEdits ).toBe( false );
		} );

		it( 'resolves truthy, clears the edits and shows what the server stored', async () => {
			const { store, requests } = await setup( {
				stored: { a: 'one', b: 'two' },
				answer: ( values ) => ( { ...values, a: 'cleaned' } ),
			} );

			act( () => store().setSetting( 'a', ' edited ' ) );

			expect( await save( store() ) ).toBeTruthy();
			expect( requests ).toHaveLength( 1 );
			expect( store().hasUnsavedEdits ).toBe( false );
			expect( store().getSetting( 'a' ) ).toBe( 'cleaned' );
			expect( store().getSetting( 'b' ) ).toBe( 'two' );
		} );

		it( 'rejects or resolves falsy when the save fails, and keeps the edits', async () => {
			const { store, requests } = await setup( {
				stored: { a: 'one' },
				failSave: true,
			} );

			act( () => store().setSetting( 'a', 'edited' ) );

			expect( await save( store() ) ).toBeFalsy();
			expect( requests ).toHaveLength( 1 );
			expect( store().isSaving ).toBe( false );
			expect( store().hasUnsavedEdits ).toBe( true );
			expect( store().getSetting( 'a' ) ).toBe( 'edited' );
		} );

		it( 'resolves falsy and sends nothing while the values are loading', async () => {
			const { store, requests, release } = await setup( {
				stored: { a: 'one' },
				holdLoad: true,
			} );

			act( () => store().setSetting( 'a', 'edited' ) );

			expect( await save( store() ) ).toBeFalsy();
			await release();

			expect( requests ).toEqual( [] );
			expect( store().getSetting( 'a' ) ).toBe( 'one' );
		} );

		it( 'resolves falsy and sends nothing after a failed load', async () => {
			const { store, requests } = await setup( { failLoad: true } );

			act( () => store().setSetting( 'a', 'edited' ) );

			expect( await save( store() ) ).toBeFalsy();
			expect( requests ).toEqual( [] );
		} );

		it( 'reports a failed load', async () => {
			const { store } = await setup( { failLoad: true } );

			expect( store().isLoading ).toBe( false );
			expect( store().loadError ).toBeTruthy();
			expect( store().getSetting( 'a' ) ).toBeUndefined();
		} );
	} );
}

/**
 * The page: loading, sections, saving and its outcome, autosave.
 */

/**
 * External dependencies.
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react';

/**
 * WordPress dependencies.
 */
import { store as coreStore } from '@wordpress/core-data';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import { useState } from '@wordpress/element';

/**
 * Internal dependencies.
 */
import { createSocketsWpRoot } from '../app/createSocketsWpRoot';
import { SocketsWpApp } from '../app/SocketsWpApp';
import { registerSectionLayout, registerStore } from '../registry';
import { mockApi } from './helpers/api-mock';
import { createMemoryStore } from './helpers/memory-store';
import { renderAsync } from './helpers/render';

jest.mock( '@wordpress/api-fetch' );

const APP_ID = 'demo';

const TOO_LONG = 'Value is too long.';

const name = { id: 'name', type: 'text', label: 'Name' };
const code = { id: 'code', type: 'text', label: 'Code', maxLength: 3 };

const group = ( id, label, children ) => ( {
	type: 'group',
	id,
	label,
	children,
} );

const renderApp = ( {
	id = APP_ID,
	sockets = [ name ],
	memory = createMemoryStore(),
	...options
} = {} ) =>
	renderAsync(
		<SocketsWpApp
			id={ id }
			sockets={ sockets }
			options={ {
				title: 'Demo',
				withSaveButton: true,
				store: memory.useStore,
				...options,
			} }
		/>
	);

// The notice text is also copied into the `a11y-speak` live region, so look for
// it in the notice itself.
const queryNotice = () => document.querySelector( '.components-notice' );

const querySave = () => screen.queryByRole( 'button', { name: 'Save' } );

const clickSave = () =>
	act( async () => {
		fireEvent.click( querySave() );
	} );

const type = ( label, value ) =>
	act( async () => {
		fireEvent.change( screen.getByLabelText( label ), {
			target: { value },
		} );
	} );

describe( 'SocketsWpApp', () => {
	it( 'works without a list renderer', async () => {
		const memory = createMemoryStore( { name: 'Ada' } );
		await renderAsync(
			<SocketsWpApp
				id={ APP_ID }
				options={ { sockets: [ name ], store: memory.useStore } }
			/>
		);

		expect( screen.getByLabelText( 'Name' ) ).toHaveValue( 'Ada' );
		expect( querySave() ).toBeNull();
	} );

	it.each( [
		[ 'the page', {} ],
		[ 'an unknown store', { store: 'nowhere' } ],
	] )(
		'has a heading only when it has a title: %s',
		async ( what, options ) => {
			const { unmount } = await renderApp( options );
			expect(
				screen.getByRole( 'heading', { level: 1 } )
			).toHaveTextContent( 'Demo' );
			unmount();

			const { container } = await renderApp( {
				...options,
				title: undefined,
			} );
			expect( container.querySelector( 'h1' ) ).toBeNull();
		}
	);

	it( 'warns once about mode', async () => {
		await renderApp( { id: 'old_mode', mode: 'panel' } );
		await renderApp( { id: 'old_mode', mode: 'panel' } );

		expect( console ).toHaveWarned();
		// eslint-disable-next-line no-console
		expect( console.warn.mock.calls ).toEqual( [
			[
				expect.stringContaining(
					'use sections; panel is now called stack'
				),
			],
		] );
	} );
} );

describe( 'store', () => {
	it( 'uses a hook passed as the store', async () => {
		const memory = createMemoryStore( { name: 'Ada' } );
		await renderApp( { memory } );

		await type( 'Name', 'Grace' );

		expect( memory.getValues() ).toEqual( { name: 'Grace' } );
	} );

	it( 'uses a registered store by name, for that app only', async () => {
		const { useStore } = createMemoryStore( { name: 'Ada' } );
		registerStore( 'with_store', 'memory', useStore );

		const { unmount } = await renderApp( {
			id: 'with_store',
			store: 'memory',
		} );
		expect( screen.getByLabelText( 'Name' ) ).toHaveValue( 'Ada' );
		unmount();

		await renderApp( { id: 'without_store', store: 'memory' } );
		expect( screen.queryByLabelText( 'Name' ) ).toBeNull();
		expect( queryNotice() ).toHaveClass( 'is-error' );
	} );

	it( 'passes the app id and storeOptions to the store', async () => {
		const useStore = jest.fn( createMemoryStore().useStore );
		const storeOptions = { path: '/demo' };

		const { unmount } = await renderApp( {
			store: useStore,
			storeOptions,
		} );
		expect( useStore ).toHaveBeenLastCalledWith( APP_ID, storeOptions );
		unmount();

		await renderApp( { store: useStore } );
		expect( useStore ).toHaveBeenLastCalledWith( APP_ID, {} );
	} );

	it( 'shows an error for an unknown store', async () => {
		await renderApp( { store: 'nowhere' } );

		expect( queryNotice() ).toHaveClass( 'is-error' );
		expect( queryNotice() ).toHaveTextContent( 'nowhere' );
		expect( screen.queryByLabelText( 'Name' ) ).toBeNull();
		expect( querySave() ).toBeNull();
	} );

	it( 'can change to another store', async () => {
		mockApi( () => ( { name: 'from rest' } ) );
		registerStore(
			'two_stores',
			'memory',
			createMemoryStore( { name: 'from memory' } ).useStore
		);
		const page = ( options ) => (
			<SocketsWpApp
				id="two_stores"
				sockets={ [ name ] }
				options={ options }
			/>
		);
		const { rerender } = await renderAsync( page( { store: 'memory' } ) );

		await act( async () =>
			rerender(
				page( { store: 'rest', storeOptions: { path: '/demo' } } )
			)
		);

		expect( screen.getByLabelText( 'Name' ) ).toHaveValue( 'from rest' );
	} );

	it( 'saves in the site settings by default', async () => {
		const posts = [];
		let stored = { name: 'Ada' };
		mockApi( ( { path, method, data } ) => {
			if ( method === 'GET' && ! path.includes( 'settings' ) ) {
				return {};
			}
			if ( data ) {
				posts.push( data );
				stored = data[ APP_ID ];
			}
			return { [ APP_ID ]: stored };
		} );
		await renderApp( { store: undefined } );
		await waitFor( () =>
			expect( screen.getByLabelText( 'Name' ) ).toHaveValue( 'Ada' )
		);

		const input = screen.getByLabelText( 'Name' );
		await type( 'Name', 'Grace' );
		await clickSave();

		await waitFor( () =>
			expect( queryNotice() ).toHaveTextContent( 'Settings saved.' )
		);
		expect( posts ).toEqual( [ { [ APP_ID ]: { name: 'Grace' } } ] );
		// The form stays on screen, with the focus and the open tab.
		expect( screen.getByLabelText( 'Name' ) ).toBe( input );
	} );
} );

describe( 'loading', () => {
	it( 'shows a spinner and no save button while loading', async () => {
		const { container } = await renderApp( {
			memory: createMemoryStore( {}, { isLoading: true } ),
		} );

		expect(
			container.querySelector( '.components-spinner' )
		).toBeInTheDocument();
		expect( screen.queryByLabelText( 'Name' ) ).toBeNull();
		expect( querySave() ).toBeNull();
	} );

	const LOAD_FAILED = 'The settings could not be loaded.';

	const expectLogged = ( ...errors ) => {
		expect( console ).toHaveErrored();
		// eslint-disable-next-line no-console
		expect( console.error.mock.calls ).toEqual(
			errors.map( ( error ) => [
				`WP Sockets (${ APP_ID }): the settings could not be loaded.`,
				error,
			] )
		);
	};

	it( 'shows an error and no form when loading failed', async () => {
		const loadError = new Error( 'No route.' );
		await renderApp( {
			memory: createMemoryStore( {}, { loadError } ),
		} );

		expect( queryNotice() ).toHaveClass( 'is-error' );
		expect( queryNotice() ).toHaveTextContent( LOAD_FAILED );
		expect( queryNotice() ).toHaveTextContent( 'No route.' );
		expect( screen.queryByLabelText( 'Name' ) ).toBeNull();
		expect( querySave() ).toBeNull();
		expectLogged( loadError );
	} );

	it.each( [
		[ 'true', true ],
		[ 'an error with the same message', new Error( LOAD_FAILED ) ],
		[ 'an error without a message', new Error( '' ) ],
	] )( 'shows only its own sentence for %s', async ( what, loadError ) => {
		await renderApp( {
			memory: createMemoryStore( {}, { loadError } ),
		} );

		expect(
			queryNotice().querySelector( '.components-notice__content' )
				.textContent
		).toBe( LOAD_FAILED );
		expectLogged( loadError );
	} );

	it( 'logs an error once, though the store makes a new one each time', async () => {
		const { useStore } = createMemoryStore();
		const useFailing = ( ...args ) => ( {
			...useStore( ...args ),
			loadError: { code: 'no', message: 'No.' },
		} );
		const page = () => (
			<SocketsWpApp id={ APP_ID } options={ { store: useFailing } } />
		);
		const { rerender } = await renderAsync( page() );
		await act( async () => rerender( page() ) );

		expect( queryNotice() ).toHaveTextContent( 'No.' );
		expectLogged( { code: 'no', message: 'No.' } );
	} );

	it( 'says what to do about an option that is not registered', async () => {
		await renderOnSite(
			<SocketsWpApp id={ APP_ID } sockets={ [ name ] } />,
			{}
		);

		expect( queryNotice() ).toHaveTextContent( 'show_in_rest' );
		expect( screen.queryByLabelText( 'Name' ) ).toBeNull();
		expect( console ).toHaveErrored();
	} );
} );

describe( 'sections', () => {
	const sockets = [
		name,
		group( 'one', 'One', [ { ...name, id: 'one_name' } ] ),
		group( 'two', 'Two', [ code ] ),
	];

	it( 'uses a registered section layout', async () => {
		registerSectionLayout(
			'with_layout',
			'last',
			( { sections, renderSection } ) => (
				<div data-testid="layout">
					{ sections.map( ( { id } ) => id ).join() }
					{ renderSection( sections[ 2 ] ) }
				</div>
			)
		);
		await renderApp( { id: 'with_layout', sockets, sections: 'last' } );

		expect( screen.getByTestId( 'layout' ) ).toHaveTextContent(
			'fields-1,one,two'
		);
		expect( screen.getByLabelText( 'Code' ) ).toBeInTheDocument();
		expect( screen.queryByLabelText( 'Name' ) ).toBeNull();
	} );

	it( 'draws loose fields and groups in tabs', async () => {
		await renderApp( { sockets, sections: 'tabs' } );

		expect(
			screen.getAllByRole( 'tab' ).map( ( tab ) => tab.textContent )
		).toEqual( [ 'Demo', 'One', 'Two' ] );
		expect( screen.getByLabelText( 'Name' ) ).toBeInTheDocument();
		expect( screen.queryByLabelText( 'Code' ) ).toBeNull();
	} );

	it( 'warns about an unknown layout and stacks the sections', async () => {
		await renderApp( { id: 'no_layout', sockets, sections: 'grid' } );

		expect( console ).toHaveWarned();
		expect( screen.getAllByLabelText( 'Name' ) ).toHaveLength( 2 );
		expect( screen.getByLabelText( 'Code' ) ).toBeInTheDocument();
	} );
} );

describe( 'saving an invalid page', () => {
	const invalid = () => createMemoryStore( { code: 'long' } );

	it( 'does not save an invalid page', async () => {
		const memory = invalid();
		await renderApp( { memory, sockets: [ name, code ] } );
		await clickSave();

		expect( memory.calls.saveSettings ).toBe( 0 );
		expect( queryNotice() ).toHaveClass( 'is-error' );
		expect( queryNotice() ).toHaveTextContent(
			'Some fields need attention: Code'
		);
		expect( queryNotice() ).not.toHaveTextContent( 'Name' );
	} );

	it( 'names an invalid field in a tab that is not open', async () => {
		const memory = invalid();
		await renderApp( {
			memory,
			sections: 'tabs',
			sockets: [
				group( 'one', 'One', [ name ] ),
				group( 'two', 'Two', [ code ] ),
			],
		} );
		await clickSave();

		expect( screen.queryByLabelText( 'Code' ) ).toBeNull();
		expect( memory.calls.saveSettings ).toBe( 0 );
		expect( queryNotice() ).toHaveTextContent( 'Code' );
	} );

	it( 'shows the message of a stored invalid value after a blocked save', async () => {
		await renderApp( { memory: invalid(), sockets: [ code ] } );
		expect( screen.queryByText( TOO_LONG ) ).toBeNull();

		await clickSave();

		expect( await screen.findByText( TOO_LONG ) ).toBeVisible();
	} );

	it( 'does not save when a repeater row is invalid', async () => {
		const memory = createMemoryStore( {
			rows: [ { code: 'ok' }, { code: 'long' } ],
		} );
		await renderApp( {
			memory,
			sockets: [
				{
					id: 'rows',
					type: 'repeater',
					label: 'Rows',
					children: [ code ],
				},
			],
		} );
		await clickSave();

		expect( memory.calls.saveSettings ).toBe( 0 );
		expect( queryNotice() ).toHaveTextContent( 'Rows' );
	} );

	it( 'saves again once the value is fixed', async () => {
		const memory = invalid();
		await renderApp( { memory, sockets: [ code ] } );
		await clickSave();

		await type( 'Code', 'ok' );
		expect( queryNotice() ).toBeNull();
		// The notice belongs to the blocked save, not to the next bad value.
		await type( 'Code', 'long' );
		expect( queryNotice() ).toBeNull();

		await type( 'Code', 'ok' );
		await clickSave();
		expect( memory.calls.saveSettings ).toBe( 1 );
		expect( queryNotice() ).toHaveClass( 'is-success' );
	} );
} );

describe( 'save notice', () => {
	it( 'confirms a save with nothing edited, which sends nothing', async () => {
		const { posts } = await renderOnSite(
			<SocketsWpApp
				id={ APP_ID }
				sockets={ [ name ] }
				options={ { withSaveButton: true } }
			/>,
			{ [ APP_ID ]: { name: 'Ada' } }
		);
		await clickSave();

		expect( queryNotice() ).toHaveTextContent( SAVED );
		expect( posts ).toEqual( [] );
	} );

	const saving = ( saveSettings ) =>
		createMemoryStore( {}, { saveSettings } );

	it( 'shows nothing before a save', async () => {
		await renderApp();

		expect( queryNotice() ).toBeNull();
	} );

	it( 'confirms a successful save', async () => {
		await renderApp();
		await clickSave();

		expect( queryNotice() ).toHaveTextContent( 'Settings saved.' );
		expect( queryNotice() ).toHaveClass( 'is-success' );
	} );

	it( 'reports a save that resolved with nothing', async () => {
		await renderApp( { memory: saving( async () => undefined ) } );
		await clickSave();

		expect( queryNotice() ).toHaveTextContent( 'could not be saved' );
		expect( queryNotice() ).toHaveClass( 'is-error' );
	} );

	it( 'reports a save that threw', async () => {
		await renderApp( {
			memory: saving( () => Promise.reject( new Error( 'offline' ) ) ),
		} );
		await clickSave();

		expect( queryNotice() ).toHaveClass( 'is-error' );
	} );

	it( 'uses the messages passed in the options', async () => {
		const { unmount } = await renderApp( { savedMessage: 'All good.' } );
		await clickSave();
		expect( queryNotice() ).toHaveTextContent( 'All good.' );
		unmount();

		await renderApp( {
			memory: saving( async () => false ),
			saveErrorMessage: 'All bad.',
		} );
		await clickSave();
		expect( queryNotice() ).toHaveTextContent( 'All bad.' );
	} );

	it( 'can be dismissed', async () => {
		await renderApp();
		await clickSave();
		fireEvent.click( screen.getByRole( 'button', { name: 'Close' } ) );

		expect( queryNotice() ).toBeNull();
	} );

	it( 'drops the confirmation once something is edited again', async () => {
		await renderApp();
		await clickSave();
		expect( queryNotice() ).not.toBeNull();

		await type( 'Name', 'Grace' );

		expect( queryNotice() ).toBeNull();
	} );
} );

/**
 * Renders the app on the `rest` store, with a server that holds each save until
 * `release()` and trims what it stores.
 *
 * @param {Object} [options] Page options.
 * @return {Promise<Object>} `posts`, the values sent, and `release()`.
 */
async function renderWithHeldSaves( options ) {
	const posts = [];
	const held = [];
	let stored = { name: 'Ada', code: 'a' };

	mockApi( async ( { data } ) => {
		if ( data ) {
			posts.push( data );
			await new Promise( ( resolve ) => held.push( resolve ) );
			stored = { ...stored, ...data };
			stored.name = stored.name.trim();
		}
		return stored;
	} );
	const { container } = await renderApp( {
		sockets: [ name, code ],
		store: 'rest',
		storeOptions: { path: '/demo' },
		...options,
	} );

	return {
		container,
		posts,
		release: () => act( async () => held.shift()() ),
	};
}

/**
 * Renders pages on the `option` store, in a registry of their own, with a server
 * that holds each save until `release()`.
 *
 * @param {Object} ui     What to render.
 * @param {Object} stored The values of each app, by app id.
 * @return {Promise<Object>} `posts`, the values sent, and `release()`.
 */
async function renderOnSite( ui, stored ) {
	const posts = [];
	const held = [];
	let site = stored;

	mockApi( async ( { path, method, data } ) => {
		if ( method === 'GET' && ! path.includes( 'settings' ) ) {
			return {};
		}
		if ( data ) {
			posts.push( data );
			await new Promise( ( resolve ) => held.push( resolve ) );
			site = { ...site, ...data };
		}
		return site;
	} );

	const registry = createRegistry();
	registry.register( coreStore );
	await renderAsync(
		<RegistryProvider value={ registry }>{ ui }</RegistryProvider>
	);
	await waitFor( () =>
		expect( screen.queryByText( 'Loading…' ) ).toBeNull()
	);

	return { posts, release: () => act( async () => held.shift()() ) };
}

const SAVED = 'Settings saved.';

// The live region keeps what the last test announced.
const clearLiveRegions = () =>
	document
		.querySelectorAll( '.a11y-speak-region' )
		.forEach( ( region ) => ( region.textContent = '' ) );

describe( 'while saving', () => {
	it( 'covers the content and disables the button', async () => {
		const { container, release } = await renderWithHeldSaves();
		const query = ( part ) =>
			container.querySelector( `.wp-sockets-app__${ part }` );

		expect( query( 'loader' ) ).toBeNull();
		await type( 'Name', 'Grace' );
		await clickSave();

		expect( query( 'loader' ) ).toContainElement(
			query( 'loader-spinner' )
		);
		expect( query( 'content' ) ).toHaveClass(
			'wp-sockets-app__content--saving'
		);
		expect(
			screen.getByRole( 'button', { name: /Saving/ } )
		).toBeDisabled();

		await release();

		expect( query( 'loader' ) ).toBeNull();
		expect( querySave() ).toBeEnabled();
	} );

	it( 'sends nothing for a second click, whatever the store reports', async () => {
		let settle;
		const memory = createMemoryStore(
			{},
			{
				saveSettings: () =>
					new Promise( ( resolve ) => {
						settle = resolve;
					} ),
			}
		);
		await renderApp( { memory } );

		await clickSave();
		await clickSave();
		expect( memory.calls.saveSettings ).toBe( 1 );

		await act( async () => settle( true ) );
		await clickSave();
		expect( memory.calls.saveSettings ).toBe( 2 );
	} );

	it( 'does not confirm a save while an edit made during it is unsaved', async () => {
		const { release } = await renderWithHeldSaves();
		await type( 'Name', 'Grace' );
		await clickSave();
		await type( 'Code', 'b' );
		await release();

		expect( queryNotice() ).toBeNull();

		await clickSave();
		await release();
		expect( queryNotice() ).toHaveTextContent( 'Settings saved.' );
	} );

	it( 'does not confirm that save later, when the edit is put back', async () => {
		clearLiveRegions();
		const { release } = await renderWithHeldSaves();
		await type( 'Name', 'Grace' );
		await clickSave();
		await type( 'Code', 'b' );
		await release();
		await type( 'Code', 'a' );

		expect( screen.getByLabelText( 'Code' ) ).toHaveValue( 'a' );
		expect( document.body ).not.toHaveTextContent( SAVED );
	} );

	it( 'confirms a save when nothing else was edited, and says so', async () => {
		clearLiveRegions();
		const { release } = await renderWithHeldSaves();
		// The server trims the name, which is not an edit.
		await type( 'Name', ' Grace ' );
		await clickSave();
		await release();

		expect( queryNotice() ).toHaveTextContent( SAVED );
		expect(
			document.querySelector( '#a11y-speak-polite' )
		).toHaveTextContent( SAVED );
	} );

	it( 'confirms a save when the store is slow to drop its edits', async () => {
		let setUnsaved;
		const { useStore } = createMemoryStore();
		const useSlowStore = () => {
			const [ hasUnsavedEdits, set ] = useState( true );
			setUnsaved = set;
			return { ...useStore(), hasUnsavedEdits };
		};
		await renderApp( { store: useSlowStore } );
		await clickSave();
		await act( async () => setUnsaved( false ) );

		expect( queryNotice() ).toHaveTextContent( SAVED );
	} );

	it( 'shows what the server stored, also after another edit', async () => {
		const { release } = await renderWithHeldSaves();
		await type( 'Name', ' Grace ' );
		await clickSave();
		await type( 'Code', 'b' );
		await release();

		expect( screen.getByLabelText( 'Name' ) ).toHaveValue( 'Grace' );
		expect( screen.getByLabelText( 'Code' ) ).toHaveValue( 'b' );
	} );
} );

describe( 'autosave', () => {
	beforeEach( () => {
		jest.useFakeTimers();
	} );

	afterEach( () => {
		jest.useRealTimers();
	} );

	const wait = ( time ) =>
		act( async () => {
			jest.advanceTimersByTime( time );
		} );

	it( 'autosaves once, one second after the last change', async () => {
		const memory = createMemoryStore();
		await renderApp( { memory, autosave: true } );
		await wait( 5000 );
		expect( memory.calls.saveSettings ).toBe( 0 );

		await type( 'Name', 'G' );
		await wait( 600 );
		await type( 'Name', 'Gr' );
		await wait( 999 );
		expect( memory.calls.saveSettings ).toBe( 0 );

		await wait( 1 );
		expect( memory.calls.saveSettings ).toBe( 1 );
		expect( queryNotice() ).toBeNull();

		await wait( 5000 );
		expect( memory.calls.saveSettings ).toBe( 1 );
	} );

	it( 'does not autosave unless asked to', async () => {
		const memory = createMemoryStore();
		await renderApp( { memory } );
		await type( 'Name', 'G' );
		await wait( 5000 );

		expect( memory.calls.saveSettings ).toBe( 0 );
	} );

	it( 'waits while the page is invalid', async () => {
		const memory = createMemoryStore();
		await renderApp( { memory, sockets: [ code ], autosave: true } );

		await type( 'Code', 'long' );
		await wait( 999 );
		expect( queryNotice() ).toBeNull();
		await wait( 5000 );
		expect( memory.calls.saveSettings ).toBe( 0 );

		await type( 'Code', 'ok' );
		expect( queryNotice() ).toBeNull();
		await wait( 1000 );
		expect( memory.calls.saveSettings ).toBe( 1 );
	} );

	const currency = {
		id: 'currency',
		type: 'select',
		label: 'Currency',
		choices: [ 'EUR', 'USD' ],
	};
	const NOT_LISTED = 'Choose one of the listed options.';

	const dismiss = () =>
		act( async () => {
			fireEvent.click( queryNotice().querySelector( 'button' ) );
		} );

	it( 'says which field a waiting save is held by', async () => {
		const memory = createMemoryStore( { currency: 'GBP' } );
		await renderApp( {
			memory,
			sockets: [ name, currency ],
			autosave: true,
			withSaveButton: false,
		} );
		await wait( 5000 );
		// Nothing was edited, so no save is waiting.
		expect( queryNotice() ).toBeNull();

		await type( 'Name', 'G' );
		await wait( 1000 );

		expect( memory.calls.saveSettings ).toBe( 0 );
		expect( queryNotice() ).toHaveClass( 'is-error' );
		expect( queryNotice() ).toHaveTextContent(
			'Some fields need attention: Currency'
		);
		expect( screen.getByText( NOT_LISTED ) ).toBeVisible();

		await type( 'Currency', 'EUR' );
		expect( queryNotice() ).toBeNull();
		await wait( 1000 );
		expect( memory.calls.saveSettings ).toBe( 1 );
	} );

	it( 'says so once for the same invalid fields', async () => {
		await renderApp( {
			memory: createMemoryStore( { currency: 'GBP' } ),
			sockets: [ name, currency, code ],
			autosave: true,
		} );
		await type( 'Name', 'G' );
		await wait( 1000 );
		await dismiss();

		await type( 'Name', 'Gr' );
		await wait( 5000 );
		expect( queryNotice() ).toBeNull();

		await type( 'Code', 'long' );
		await wait( 1000 );
		expect( queryNotice() ).toHaveTextContent( 'Currency, Code' );
		expect( screen.getByText( TOO_LONG ) ).toBeVisible();

		// Valid in between, so the same fields are news again.
		await dismiss();
		await type( 'Currency', 'EUR' );
		await type( 'Code', 'ok' );
		await wait( 1000 );
		await type( 'Code', 'long' );
		await wait( 1000 );
		expect( queryNotice() ).toHaveTextContent( 'Code' );
	} );

	it( 'does not repeat what a click on Save already said', async () => {
		await renderApp( {
			memory: createMemoryStore( { currency: 'GBP' } ),
			sockets: [ name, currency ],
			autosave: true,
		} );
		await type( 'Name', 'G' );
		await clickSave();
		await dismiss();
		await wait( 5000 );

		expect( queryNotice() ).toBeNull();
	} );

	it( 'does not repeat a failed autosave until the next edit', async () => {
		const memory = createMemoryStore(
			{},
			{ saveSettings: async () => false }
		);
		await renderApp( { memory, autosave: true } );

		await type( 'Name', 'G' );
		await wait( 1000 );
		expect( queryNotice() ).toHaveClass( 'is-error' );
		await wait( 10000 );
		expect( memory.calls.saveSettings ).toBe( 1 );

		await type( 'Name', 'Gr' );
		await wait( 1000 );
		expect( memory.calls.saveSettings ).toBe( 2 );
	} );

	it( 'does not repeat a failed click on Save either', async () => {
		const memory = createMemoryStore(
			{},
			{ saveSettings: async () => false }
		);
		await renderApp( { memory, autosave: true } );

		await type( 'Name', 'G' );
		await clickSave();
		await wait( 10000 );

		expect( memory.calls.saveSettings ).toBe( 1 );
	} );

	it( 'autosaves an edit made during a save, after that save settles', async () => {
		const { posts, release } = await renderWithHeldSaves( {
			autosave: true,
		} );
		await type( 'Name', 'Grace' );
		await wait( 1000 );
		expect( posts ).toEqual( [ { name: 'Grace' } ] );

		await type( 'Code', 'b' );
		await wait( 5000 );
		expect( posts ).toHaveLength( 1 );

		await release();
		await wait( 1000 );
		expect( posts.slice( 1 ) ).toEqual( [ { code: 'b' } ] );

		await release();
		await wait( 5000 );
		expect( posts ).toHaveLength( 2 );
	} );

	it( 'autosaves a value put back during a save', async () => {
		const { posts, release } = await renderWithHeldSaves( {
			autosave: true,
		} );
		await type( 'Name', 'Grace' );
		await wait( 1000 );
		await type( 'Name', 'Ada' );
		await wait( 5000 );
		await release();
		await wait( 1000 );

		expect( posts ).toEqual( [ { name: 'Grace' }, { name: 'Ada' } ] );
	} );

	it( 'autosaves an edit that had to wait for the save of another app', async () => {
		const page = ( id, label ) => (
			<SocketsWpApp
				id={ id }
				sockets={ [ { id: label, type: 'text', label } ] }
				options={ { autosave: true } }
			/>
		);
		const { posts, release } = await renderOnSite(
			<>
				{ page( 'app_a', 'a' ) }
				{ page( 'app_b', 'b' ) }
			</>,
			{ app_a: { a: '1' }, app_b: { b: '1' } }
		);

		await type( 'a', '2' );
		await wait( 1000 );
		await type( 'b', '2' );
		await wait( 5000 );
		expect( posts ).toEqual( [ { app_a: { a: '2' } } ] );

		await release();
		await wait( 1000 );
		expect( posts.slice( 1 ) ).toEqual( [ { app_b: { b: '2' } } ] );

		await release();
		await wait( 20000 );
		expect( posts ).toHaveLength( 2 );
	} );

	it( 'stays silent when it sends an edit made during a click on Save', async () => {
		clearLiveRegions();
		const { posts, release } = await renderOnSite(
			<SocketsWpApp
				id={ APP_ID }
				sockets={ [ name ] }
				options={ { withSaveButton: true, autosave: true } }
			/>,
			{ [ APP_ID ]: { name: 'Ada' } }
		);

		await type( 'Name', 'Grace' );
		await clickSave();
		await type( 'Name', 'Grace H' );
		await release();
		await wait( 1000 );
		expect( posts ).toHaveLength( 2 );
		await release();
		await wait( 1000 );

		expect( querySave() ).toBeEnabled();
		expect( document.body ).not.toHaveTextContent( SAVED );
	} );

	it( 'sends nothing after the page is gone', async () => {
		const memory = createMemoryStore();
		const { unmount } = await renderApp( { memory, autosave: true } );
		await type( 'Name', 'G' );
		unmount();
		await wait( 5000 );

		expect( memory.calls.saveSettings ).toBe( 0 );
	} );
} );

describe( 'createSocketsWpRoot', () => {
	afterEach( () => {
		document.body.innerHTML = '';
	} );

	const options = ( extra ) => ( {
		title: 'Demo',
		sockets: [ name ],
		store: createMemoryStore().useStore,
		...extra,
	} );

	it.each( [
		[ 'the element named after the app', 'wp-sockets-root-demo', {} ],
		[ 'the selector', 'elsewhere', { selector: '#elsewhere' } ],
	] )( 'mounts into %s', async ( where, elementId, extra ) => {
		const element = document.createElement( 'div' );
		element.id = elementId;
		document.body.append( element );

		await act( async () =>
			createSocketsWpRoot( APP_ID, options( extra ) )
		);

		expect( element ).toContainElement( screen.getByLabelText( 'Name' ) );
	} );

	it( 'does nothing without such an element', () => {
		expect( () => createSocketsWpRoot( APP_ID, options() ) ).not.toThrow();
	} );
} );

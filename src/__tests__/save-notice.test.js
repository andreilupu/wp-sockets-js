/**
 * The app shell reports the outcome of a save.
 *
 * `saveEntityRecord` resolves with the saved record on success and with nothing
 * when the request failed, so the shell has to turn that into something the
 * person can see: without it a failed save looks exactly like a successful one.
 */

/**
 * External dependencies.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';

/**
 * WordPress dependencies.
 */
import { createElement } from '@wordpress/element';

/**
 * Internal dependencies.
 */
import { SocketsWpApp } from '../components/SocketsWpApp';
import { useOptionDataHelper } from '../hooks';

// The real hooks module pulls in `@wordpress/core-data`, which the shell only
// reaches through `useOptionDataHelper`; both are replaced here.
jest.mock( '../hooks', () => ( {
	useOptionDataHelper: jest.fn(),
	useSocketSetup: () => true,
} ) );

jest.mock( '../renders', () => ( {
	renderSocketsWpMode: () => null,
} ) );

const helper = ( overrides = {} ) => ( {
	saveSettings: jest.fn( () => Promise.resolve( { saved: true } ) ),
	getSetting: () => null,
	setSetting: () => {},
	setSettings: () => {},
	hasUnsavedEdits: false,
	isSaving: false,
	isResolving: false,
	...overrides,
} );

const renderApp = ( options = {} ) =>
	render(
		createElement( SocketsWpApp, {
			id: 'demo',
			sockets: [],
			options: { title: 'Demo', withSaveButton: true, ...options },
			RenderSocketList: () => null,
		} )
	);

// The notice text is also copied into the `a11y-speak` live region, so look for
// it in the notice itself.
const queryNotice = () => document.querySelector( '.components-notice' );

const clickSave = async () => {
	await act( async () => {
		fireEvent.click( screen.getByRole( 'button', { name: 'Save' } ) );
	} );
};

describe( 'save notice', () => {
	it( 'shows nothing before a save', () => {
		useOptionDataHelper.mockReturnValue( helper() );
		renderApp();

		expect( queryNotice() ).toBeNull();
	} );

	it( 'confirms a successful save', async () => {
		useOptionDataHelper.mockReturnValue( helper() );
		renderApp();
		await clickSave();

		expect( queryNotice() ).toHaveTextContent( 'Settings saved.' );
		expect( queryNotice() ).toHaveClass( 'is-success' );
	} );

	it( 'reports a save that resolved with nothing', async () => {
		useOptionDataHelper.mockReturnValue(
			helper( { saveSettings: () => Promise.resolve( undefined ) } )
		);
		renderApp();
		await clickSave();

		expect( queryNotice() ).toHaveTextContent( 'could not be saved' );
		expect( queryNotice() ).toHaveClass( 'is-error' );
	} );

	it( 'reports a save that threw', async () => {
		useOptionDataHelper.mockReturnValue(
			helper( {
				saveSettings: () => Promise.reject( new Error( 'offline' ) ),
			} )
		);
		renderApp();
		await clickSave();

		expect( queryNotice() ).toHaveClass( 'is-error' );
	} );

	it( 'uses the messages passed in the options', async () => {
		useOptionDataHelper.mockReturnValue( helper() );
		renderApp( { savedMessage: 'All good.' } );
		await clickSave();

		expect( queryNotice() ).toHaveTextContent( 'All good.' );
	} );

	it( 'can be dismissed', async () => {
		useOptionDataHelper.mockReturnValue( helper() );
		renderApp();
		await clickSave();
		fireEvent.click( screen.getByRole( 'button', { name: 'Close' } ) );

		expect( queryNotice() ).toBeNull();
	} );

	it( 'drops the confirmation once something is edited again', async () => {
		useOptionDataHelper.mockReturnValue( helper() );
		const { rerender } = renderApp();
		await clickSave();
		expect( queryNotice() ).not.toBeNull();

		useOptionDataHelper.mockReturnValue(
			helper( { hasUnsavedEdits: true } )
		);
		rerender(
			createElement( SocketsWpApp, {
				id: 'demo',
				sockets: [],
				options: { title: 'Demo', withSaveButton: true },
				RenderSocketList: () => null,
			} )
		);

		expect( queryNotice() ).toBeNull();
	} );
} );

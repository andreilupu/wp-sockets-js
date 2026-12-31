/**
 * The two documents: they show only code that is in `docs/examples/`, and each
 * of those examples does what its text says.
 */

/**
 * External dependencies.
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react';

/**
 * WordPress dependencies.
 */
import { createElement } from '@wordpress/element';

/**
 * Internal dependencies.
 */
import * as api from '../index';
import { mockApi } from './helpers/api-mock';
import { renderAsync } from './helpers/render';
import { describeStoreContract } from './helpers/store-contract';

const fs = require( 'fs' );
const path = require( 'path' );

jest.mock( '@wordpress/api-fetch' );

// Still mounts the page, and lets a test see the options an example gives.
jest.mock( '../index', () => {
	const actual = jest.requireActual( '../index' );

	return {
		...actual,
		createSocketsWpRoot: jest.fn( actual.createSocketsWpRoot ),
	};
} );

const ROOT = path.resolve( __dirname, '../..' );
const EXAMPLES = path.join( ROOT, 'docs/examples' );
const DOCUMENTS = [ 'Readme.md', 'EXTENSIBILITY.md' ];

const read = ( ...parts ) =>
	fs.readFileSync( path.join( ...parts ), 'utf8' ).trim();

const codeBlocks = ( document ) =>
	Array.from(
		read( ROOT, document ).matchAll( /^```(\S*)\n([\s\S]*?)^```$/gm ),
		( [ , language, code ] ) => ( { language, code: code.trim() } )
	);

const waitForValues = () =>
	waitFor( () => expect( screen.queryByText( 'Loading…' ) ).toBeNull() );

/**
 * Runs an example on a page that has its root element.
 *
 * @param {string} name    The example's file name, without the extension.
 * @param {string} [appId] The app id of the page it mounts.
 */
async function runExample( name, appId ) {
	if ( appId ) {
		const root = document.createElement( 'div' );

		root.id = `wp-sockets-root-${ appId }`;
		document.body.append( root );
	}
	await act( async () => {
		await import( `../../docs/examples/${ name }.js` );
	} );
	await waitForValues();
}

// The site settings, where the default store keeps the values. WordPress loads
// them once for all apps, so every example's values are here from the start. An
// option without values is there too, as PHP sends it.
const site = {
	my_banner: [],
	my_events: [],
	my_forum: [],
	my_gallery: { quality: 120 },
	my_shop: [],
	my_slider: { tilt: 30 },
	my_theme: [],
};

/**
 * Answers for the site settings.
 *
 * @param {string} appId The app id.
 * @return {Array} The app's values in each save.
 */
function mockSiteSettings( appId ) {
	const saves = [];

	mockApi( ( { method, data } ) => {
		if ( method === 'OPTIONS' ) {
			return {};
		}
		if ( data ) {
			saves.push( data[ appId ] );
			Object.assign( site, data );
		}
		return { ...site };
	} );
	return saves;
}

/**
 * Answers for a REST path that merges what it is sent.
 *
 * @param {string} route  The path.
 * @param {Object} stored The stored values.
 * @return {Array} The data of each `POST`.
 */
function mockRoute( route, stored ) {
	const posts = [];
	let values = stored;

	mockApi( ( { path: requested, method, data } ) => {
		if ( requested !== route ) {
			throw new Error( `Unexpected request: ${ method } ${ requested }` );
		}
		if ( method === 'POST' ) {
			posts.push( data );
			values = { ...values, ...data };
		}
		return values;
	} );
	return posts;
}

const type = ( label, value ) =>
	act( async () => {
		fireEvent.change( screen.getByLabelText( label ), {
			target: { value },
		} );
	} );

const click = ( role, name ) =>
	act( async () => {
		fireEvent.click( screen.getByRole( role, { name } ) );
	} );

const save = async () => {
	await click( 'button', 'Save' );
	await waitFor( () =>
		expect(
			document.querySelector( '.components-notice.is-success' )
		).toBeInTheDocument()
	);
};

afterEach( () => {
	document.body.replaceChildren();
} );

describe( 'the documents', () => {
	it( 'shows only code that is tested', () => {
		const examples = Object.fromEntries(
			fs
				.readdirSync( EXAMPLES )
				.map( ( file ) => [ file, read( EXAMPLES, file ) ] )
		);
		const blocks = DOCUMENTS.flatMap( codeBlocks );
		const shown = blocks
			.filter( ( { language } ) => language === 'js' )
			.map( ( { code } ) => code );

		// Any other name for JavaScript would escape the check.
		expect(
			blocks
				.map( ( { language } ) => language )
				.filter(
					( name ) => ! [ 'js', 'php', 'bash' ].includes( name )
				)
		).toEqual( [] );
		expect(
			shown.filter(
				( code ) => ! Object.values( examples ).includes( code )
			)
		).toEqual( [] );
		expect(
			Object.keys( examples ).filter(
				( file ) => ! shown.includes( examples[ file ] )
			)
		).toEqual( [] );
	} );

	it.each( DOCUMENTS )( 'names the published package: %s', ( document ) => {
		expect( read( ROOT, document ) ).toContain(
			'@andreilupu/wp-sockets-js'
		);
		expect( read( ROOT, document ) ).not.toContain( '@wp-sockets/js' );
	} );
} );

/**
 * A server for the store of `standalone.js`, in place of `window.fetch`.
 *
 * @param {Object} options The options `describeStoreContract` lists.
 * @return {{requests: Array, letGo: Function}} The saves, and what resolves a held request.
 */
function mockServer( options ) {
	const {
		stored,
		failLoad,
		failSave,
		holdLoad,
		holdSave,
		answer = ( values ) => values,
	} = options;
	const requests = [];
	let values = stored;
	let letGo;
	const held = new Promise( ( resolve ) => {
		letGo = resolve;
	} );
	const respond = ( isFailure ) => ( {
		ok: ! isFailure,
		status: isFailure ? 500 : 200,
		json: async () => values,
	} );

	window.fetch = jest.fn( async ( url, { method = 'GET', body } = {} ) => {
		if ( method === 'GET' ) {
			await ( holdLoad && held );
			return respond( failLoad );
		}

		const data = JSON.parse( body );

		requests.push( { method, data } );
		await ( holdSave && held );
		if ( ! failSave ) {
			values = answer( { ...values, ...data } );
		}
		return respond( failSave );
	} );
	return { requests, letGo };
}

describe( 'standalone.js', () => {
	const { fetch } = window;

	beforeEach( () => {
		window.myPluginSettingsUrl = '/settings';
	} );

	afterEach( () => {
		window.fetch = fetch;
		delete window.myPluginSettingsUrl;
	} );

	it( 'edits a value and saves it through its own store', async () => {
		const { requests } = mockServer( {
			stored: { shop_name: 'Old', low_stock: 5 },
		} );
		await runExample( 'standalone', 'my_plugin' );

		expect( window.fetch ).toHaveBeenCalledWith( '/settings' );
		expect( screen.getByLabelText( 'Shop name' ) ).toHaveValue( 'Old' );
		expect( screen.getByLabelText( 'Low stock at' ) ).toHaveValue( 5 );

		await type( 'Shop name', 'New' );
		await save();

		expect( requests ).toEqual( [
			{ method: 'POST', data: { shop_name: 'New' } },
		] );
		expect( screen.getByLabelText( 'Shop name' ) ).toHaveValue( 'New' );
	} );

	const mountStore = async ( options ) => {
		const { requests, letGo } = mockServer( options );
		// Without a root element the example mounts nothing.
		await runExample( 'standalone' );
		const [ , { store: useStore } ] =
			api.createSocketsWpRoot.mock.calls.find(
				( [ id ] ) => id === 'my_plugin'
			);
		let current;
		const Page = () => {
			current = useStore( 'my_plugin', { url: '/settings' } );
			return null;
		};

		await renderAsync( createElement( Page ) );
		await waitFor( () =>
			expect( current.isLoading ).toBe( Boolean( options.holdLoad ) )
		);
		return {
			store: () => current,
			requests,
			release: () =>
				act( async () => {
					letGo();
					await new Promise( ( resolve ) => setTimeout( resolve ) );
				} ),
		};
	};

	describeStoreContract( 'useMyStore', { setup: mountStore } );

	it( 'does not send a second save while one is pending', async () => {
		const { store, requests, release } = await mountStore( {
			stored: { a: 'one' },
			holdSave: true,
		} );
		let first;
		let second;

		act( () => store().setSetting( 'a', 'two' ) );
		await act( async () => {
			const { saveSettings } = store();

			first = saveSettings();
			second = saveSettings();
		} );

		expect( await second ).toBeFalsy();
		await release();
		expect( await first ).toBeTruthy();
		expect( requests ).toHaveLength( 1 );
	} );
} );

describe( 'the examples', () => {
	it( 'config.js shows a control for every field type', async () => {
		mockSiteSettings( 'my_shop' );
		await runExample( 'config', 'my_shop' );

		[
			'Shop name',
			'About',
			'Email',
			'Website',
			'Map key',
			'Take orders',
			'Allow guests',
			'Offer gift wrap',
			'Currency',
			'Tax rate',
			'Items per order',
			'Badge color',
		].forEach( ( label ) =>
			expect( screen.getByLabelText( label ) ).toBeEnabled()
		);
		[ 'Products per page', 'Picture size' ].forEach( ( name ) =>
			expect(
				screen.getByRole( 'radiogroup', { name } )
			).toBeInTheDocument()
		);
		// The labels of the two date controls are not tied to their inputs.
		[
			[ 'Sale day', 'date' ],
			[ 'Sale ends', 'datetime-local' ],
		].forEach( ( [ label, inputType ] ) => {
			expect( screen.getByText( label ) ).toBeInTheDocument();
			expect(
				document.querySelectorAll( `input[type="${ inputType }"]` )
			).toHaveLength( 1 );
		} );
		expect( screen.getByRole( 'group', { name: 'Links' } ) ).toBeVisible();
		expect( screen.queryByText( /Unknown socket type/ ) ).toBeNull();

		await click( 'button', 'Add row' );

		expect( screen.getByLabelText( 'Link text' ) ).toBeInTheDocument();
		expect( screen.getByLabelText( 'Link address' ) ).toBeInTheDocument();
	} );

	it( 'config.js uses each built-in type once', async () => {
		mockSiteSettings( 'my_shop' );
		await runExample( 'config' );
		const [ , { sockets } ] = api.createSocketsWpRoot.mock.calls.find(
			( [ id ] ) => id === 'my_shop'
		);
		const typesOf = ( list ) =>
			list.flatMap( ( { type: name, children } ) =>
				name === 'group' ? typesOf( children ) : [ name ]
			);
		const page = typesOf( sockets );

		expect( new Set( page ).size ).toBe( page.length );
		expect( page.sort() ).toEqual( [
			'boolean',
			'checkbox',
			'color',
			'date',
			'datetime',
			'email',
			'integer',
			'number',
			'password',
			'radio',
			'repeater',
			'select',
			'text',
			'textarea',
			'toggle',
			'toggleGroup',
			'url',
		] );
	} );

	it( 'field-type.js writes a value, and shows what is wrong with one', async () => {
		const saves = mockSiteSettings( 'my_gallery' );
		await runExample( 'field-type', 'my_gallery' );

		expect(
			screen.getByText( 'Value is above the maximum.' )
		).toBeInTheDocument();

		await act( async () => {
			fireEvent.change( screen.getByRole( 'slider' ), {
				target: { value: 55 },
			} );
		} );
		expect(
			screen.queryByText( 'Value is above the maximum.' )
		).toBeNull();
		await save();

		expect( saves ).toEqual( [ { quality: 55 } ] );
	} );

	it( 'field-type-render.js shows its render for a read-only field', async () => {
		const saves = mockSiteSettings( 'my_events' );
		await runExample( 'field-type-render', 'my_events' );

		expect( screen.getByText( 'Friday and Saturday' ) ).toBeInTheDocument();
		expect( screen.getAllByRole( 'checkbox' ) ).toHaveLength( 3 );

		await click( 'checkbox', 'Sunday' );
		await save();

		expect( saves ).toEqual( [ { event_days: [ 'sun' ] } ] );
	} );

	it( 'replace-built-in.js replaces the controls', async () => {
		const saves = mockSiteSettings( 'my_theme' );
		await runExample( 'replace-built-in', 'my_theme' );

		expect( screen.queryByRole( 'combobox' ) ).toBeNull();
		expect( screen.getByRole( 'radio', { name: '2' } ) ).toBeChecked();

		await click( 'option', 'Sea' );
		await click( 'radio', '3' );
		await save();

		expect( saves ).toEqual( [ { accent: '#2271b1', columns: 3 } ] );

		// The palette clears a color that is chosen again.
		await click( 'option', 'Sea' );
		await save();

		expect( saves[ 1 ] ).toEqual( { accent: '', columns: 3 } );
	} );

	it( 'other-field.js changes the other fields', async () => {
		const saves = mockSiteSettings( 'my_banner' );
		await runExample( 'other-field', 'my_banner' );

		expect( screen.getByText( 'Now 800 by 200 pixels' ) ).toBeVisible();

		await click( 'button', 'Square' );

		expect( screen.getByText( 'Now 600 by 600 pixels' ) ).toBeVisible();
		expect( screen.getByLabelText( 'Width' ) ).toHaveValue( 600 );
		expect( screen.getByLabelText( 'Height' ) ).toHaveValue( 600 );

		await save();

		expect( saves ).toEqual( [
			{ preset: 'Square', width: 600, height: 600 },
		] );
	} );

	it( 'store.js loads, edits and saves', async () => {
		const posts = mockRoute( '/my-forms/v1/forms/7/settings', {
			recipient: 'ada@example.com',
			thanks: 'Thanks',
		} );
		await runExample( 'store', 'my_forms' );

		expect( screen.getByLabelText( 'Send answers to' ) ).toHaveValue(
			'ada@example.com'
		);

		await type( 'Thank-you message', 'Thank you' );
		await save();

		expect( posts ).toEqual( [ { thanks: 'Thank you' } ] );
	} );

	it( 'rest-store.js posts only the changed value', async () => {
		const posts = mockRoute( '/my-newsletter/v1/settings', {
			sender: 'Ada',
			subject: 'News',
		} );
		await runExample( 'rest-store', 'my_newsletter' );

		await type( 'Subject', 'Good news' );
		await save();

		expect( posts ).toEqual( [ { subject: 'Good news' } ] );
	} );

	it( 'section-layout.js shows its own arrangement', async () => {
		mockSiteSettings( 'my_forum' );
		await runExample( 'section-layout', 'my_forum' );

		expect(
			screen
				.getAllByRole( 'link' )
				.map( ( link ) => link.getAttribute( 'href' ) )
		).toEqual( [
			'#fields-1',
			'#posting',
			'https://example.com/help/posting',
		] );
		// The layout shows the label, so the form does not.
		expect(
			screen.getAllByRole( 'heading', { name: 'Posting' } )
		).toHaveLength( 1 );
		expect( document.getElementById( 'posting' ) ).toContainElement(
			screen.getByLabelText( 'Links per post' )
		);
		expect( screen.getByLabelText( 'Forum name' ) ).toBeInTheDocument();
	} );

	describe( 'extend-php-page.js', () => {
		beforeEach( () => {
			window.WPSockets = api;
		} );

		afterEach( () => {
			delete window.WPSockets;
		} );

		it( 'draws its field on a page mounted through the global', async () => {
			mockSiteSettings( 'my_slider' );
			await runExample( 'extend-php-page', 'my_slider' );
			// What the script of the PHP package does once the page is ready.
			await act( async () => {
				window.WPSockets.createSocketsWpRoot( 'my_slider', {
					sockets: [ { id: 'tilt', type: 'angle', label: 'Tilt' } ],
				} );
			} );
			await waitForValues();

			expect( screen.getByLabelText( 'Tilt' ) ).toHaveValue( 30 );
		} );
	} );
} );

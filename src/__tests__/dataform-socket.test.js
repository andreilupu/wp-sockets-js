/**
 * Tests for the `dataform` socket's behaviour and its fallbacks.
 *
 * The socket's value is that one configuration renders either through core's
 * DataForms or through the standard socket controls, writing the same settings
 * either way. These tests pin the three routes into the fallback — an
 * unsupported WordPress, a DataViews failure at runtime, and children DataForms
 * cannot express — because each is a silent-degradation path where a regression
 * would be easy to miss.
 *
 * `@wordpress/dataviews` is mocked: it is bundled rather than provided by
 * WordPress, its own rendering is upstream's concern, and mocking lets these
 * tests assert exactly what the socket hands it.
 */

/**
 * External dependencies.
 */
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * WordPress dependencies.
 */
import { createElement } from '@wordpress/element';
import { addFilter, removeFilter } from '@wordpress/hooks';

/**
 * Internal dependencies.
 */
import { renderSocket } from './helpers/render-socket';

// Capture what the socket passes to DataForm, and expose a way to make it throw.
const mockDataFormCalls = [];
let mockDataFormShouldThrow = false;

jest.mock( '@wordpress/dataviews', () => ( {
	DataForm: ( props ) => {
		if ( mockDataFormShouldThrow ) {
			throw new Error( 'DataViews exploded' );
		}

		mockDataFormCalls.push( props );

		const { createElement: h } = require( '@wordpress/element' );

		return h(
			'div',
			{ 'data-testid': 'dataform' },
			props.fields.map( ( field ) =>
				h(
					'label',
					{ key: field.id },
					field.label,
					h( 'input', {
						value: props.data[ field.id ] ?? '',
						onChange: ( event ) =>
							props.onChange( {
								[ field.id ]: event.target.value,
							} ),
					} )
				)
			)
		);
	},
} ) );

// eslint-disable-next-line import/first -- must follow the mock above.
import { DataFormSocket } from '../components/sockets/dataform';
// eslint-disable-next-line import/first
import { DataFormLegacySocket } from '../components/sockets/dataform-legacy';

/**
 * A stand-in for the framework's own list renderer.
 *
 * @param {Object} props         Props.
 * @param {Array}  props.sockets Sockets to render.
 * @return {Object} Element.
 */
const RenderSocketList = ( { sockets } ) =>
	createElement(
		'div',
		{ 'data-testid': 'legacy-renderer' },
		( sockets || [] ).map( ( s ) =>
			createElement( 'span', { key: s.id }, `legacy:${ s.id }` )
		)
	);

const CHILDREN = [
	{ id: 'name', type: 'text', label: 'Name' },
	{ id: 'enabled', type: 'checkbox', label: 'Enabled' },
];

const originalWp = window.wp;

beforeEach( () => {
	mockDataFormCalls.length = 0;
	mockDataFormShouldThrow = false;
	// A WordPress new enough for DataViews: capability detection looks for these.
	window.wp = {
		components: {},
		element: {},
		data: {},
		privateApis: {},
		theme: {},
		hooks: originalWp?.hooks,
	};
} );

afterEach( () => {
	window.wp = originalWp;
	removeFilter( 'wpSockets.canUseDataForms', 'test' );
} );

describe( 'DataFormSocket', () => {
	it( 'renders a DataForm when the host supports it', () => {
		renderSocket(
			createElement( DataFormSocket, {
				options: { id: 'sec', label: 'Section', children: CHILDREN },
			} ),
			{ RenderSocketList, initial: { name: 'stored' } }
		);

		expect( screen.getByTestId( 'dataform' ) ).toBeVisible();
		expect( screen.getByText( 'Section' ) ).toBeVisible();
		expect( screen.queryByTestId( 'legacy-renderer' ) ).toBeNull();
	} );

	it( 'passes the stored values in, coercing booleans', () => {
		renderSocket(
			createElement( DataFormSocket, {
				options: { id: 'sec', children: CHILDREN },
			} ),
			// "0" is truthy in JavaScript; a boolean field must still read false.
			{ RenderSocketList, initial: { name: 'n', enabled: '0' } }
		);

		expect( mockDataFormCalls[ 0 ].data ).toEqual( {
			name: 'n',
			enabled: false,
		} );
	} );

	it( 'writes an edit back through the data helper', async () => {
		const user = userEvent.setup();
		const { getStore } = renderSocket(
			createElement( DataFormSocket, {
				options: { id: 'sec', children: CHILDREN },
			} ),
			{ RenderSocketList, initial: { name: '' } }
		);

		await user.type( screen.getByLabelText( 'Name' ), 'x' );

		expect( getStore().name ).toBe( 'x' );
	} );

	it( 'applies a multi-field edit as one batch, not one write per field', () => {
		const { getStore, getCalls } = renderSocket(
			createElement( DataFormSocket, {
				options: { id: 'sec', children: CHILDREN },
			} ),
			{ RenderSocketList, initial: { name: '', enabled: false } }
		);

		// DataForms can report several fields at once. Writing them one at a time
		// loses all but the last, because each write spreads a render-time
		// snapshot of the settings.
		// Wrapped in act(): this simulates DataForms committing a batch, and the
		// resulting state update must flush before asserting.
		act( () => {
			mockDataFormCalls[ 0 ].onChange( { name: 'a', enabled: true } );
		} );

		expect( getStore() ).toMatchObject( { name: 'a', enabled: true } );
		expect( getCalls().setSettings ).toBe( 1 );
		expect( getCalls().setSetting ).toBe( 0 );
	} );

	it( 'falls back to the socket renderer on an unsupported WordPress', () => {
		// No `wp.theme`: WordPress 6.8 and older.
		delete window.wp.theme;

		renderSocket(
			createElement( DataFormSocket, {
				options: { id: 'sec', children: CHILDREN },
			} ),
			{ RenderSocketList }
		);

		expect( screen.getByTestId( 'legacy-renderer' ) ).toBeVisible();
		expect( screen.queryByTestId( 'dataform' ) ).toBeNull();
		expect( screen.getByText( 'legacy:name' ) ).toBeVisible();
	} );

	it( 'honours the capability filter', () => {
		addFilter( 'wpSockets.canUseDataForms', 'test', () => false );

		renderSocket(
			createElement( DataFormSocket, {
				options: { id: 'sec', children: CHILDREN },
			} ),
			{ RenderSocketList }
		);

		expect( screen.getByTestId( 'legacy-renderer' ) ).toBeVisible();
	} );

	it( 'degrades to the socket renderer if DataViews throws', () => {
		mockDataFormShouldThrow = true;
		// React logs the caught error; keep the test output readable.
		const spy = jest
			.spyOn( console, 'error' )
			.mockImplementation( () => {} );

		renderSocket(
			createElement( DataFormSocket, {
				options: { id: 'sec', children: CHILDREN },
			} ),
			{ RenderSocketList }
		);

		// The error boundary renders the working form rather than a dead panel.
		expect( screen.getByTestId( 'legacy-renderer' ) ).toBeVisible();

		spy.mockRestore();
	} );

	it( 'renders children DataForms cannot express below the form', () => {
		renderSocket(
			createElement( DataFormSocket, {
				options: {
					id: 'sec',
					children: [
						...CHILDREN,
						{ id: 'rows', type: 'repeater', label: 'Rows' },
					],
				},
			} ),
			{ RenderSocketList }
		);

		// Both: the DataForm for what it can render, the socket renderer for the
		// repeater.
		expect( screen.getByTestId( 'dataform' ) ).toBeVisible();
		expect( screen.getByText( 'legacy:rows' ) ).toBeVisible();
		// The repeater is not smuggled into the form.
		expect( mockDataFormCalls[ 0 ].fields.map( ( f ) => f.id ) ).toEqual( [
			'name',
			'enabled',
		] );
	} );

	it( 'renders nothing without a data helper rather than crashing', () => {
		expect( () =>
			renderSocket(
				createElement( DataFormSocket, {
					options: { id: 'sec', children: CHILDREN },
				} ),
				{ RenderSocketList }
			)
		).not.toThrow();
	} );
} );

describe( 'DataFormLegacySocket', () => {
	it( 'renders its children through the socket renderer', () => {
		renderSocket(
			createElement( DataFormLegacySocket, {
				options: { id: 'sec', label: 'Section', children: CHILDREN },
			} ),
			{ RenderSocketList }
		);

		expect( screen.getByTestId( 'legacy-renderer' ) ).toBeVisible();
		expect( screen.getByText( 'Section' ) ).toBeVisible();
		expect( screen.queryByTestId( 'dataform' ) ).toBeNull();
	} );

	it( 'does not require DataViews at all', () => {
		// The legacy build must not depend on the mocked module being present.
		expect( () =>
			renderSocket(
				createElement( DataFormLegacySocket, {
					options: { id: 'sec', children: CHILDREN },
				} ),
				{ RenderSocketList: null }
			)
		).not.toThrow();
	} );
} );

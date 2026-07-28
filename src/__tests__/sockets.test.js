/**
 * Behaviour tests for the built-in socket types.
 *
 * These cover the framework's core promise: a socket renders a control, shows the
 * stored value, and writes edits back through the data helper. The checkbox
 * coercion cases are regression tests for a bug found by migrating a real plugin.
 */

/**
 * External dependencies.
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * WordPress dependencies.
 */
import { createElement } from '@wordpress/element';

/**
 * Internal dependencies.
 */
import { CheckboxSocket } from '../components/sockets/checkbox';
import { NumberSocket } from '../components/sockets/number';
import { SelectSocket } from '../components/sockets/select';
import { TextSocket } from '../components/sockets/text';
import { TextareaSocket } from '../components/sockets/textarea';
import { renderSocket } from './helpers/render-socket';

const socket = ( Component, options, initial ) =>
	renderSocket( createElement( Component, { options } ), { initial } );

describe( 'TextSocket', () => {
	it( 'shows the stored value', () => {
		socket(
			TextSocket,
			{ id: 'title', label: 'Title' },
			{ title: 'Stored' }
		);

		expect( screen.getByLabelText( 'Title' ) ).toHaveValue( 'Stored' );
	} );

	it( 'writes edits through the data helper', async () => {
		const user = userEvent.setup();
		const { getStore } = socket(
			TextSocket,
			{ id: 'title', label: 'Title' },
			{ title: '' }
		);

		await user.type( screen.getByLabelText( 'Title' ), 'abc' );

		expect( getStore().title ).toBe( 'abc' );
	} );

	it( 'renders an empty control when nothing is stored', () => {
		socket( TextSocket, { id: 'missing', label: 'Missing' } );

		expect( screen.getByLabelText( 'Missing' ) ).toHaveValue( '' );
	} );
} );

describe( 'TextareaSocket', () => {
	it( 'renders a multiline control bound to the setting', async () => {
		const user = userEvent.setup();
		const { getStore } = socket(
			TextareaSocket,
			{ id: 'body', label: 'Body' },
			{ body: 'one' }
		);

		const field = screen.getByLabelText( 'Body' );
		expect( field.tagName ).toBe( 'TEXTAREA' );
		expect( field ).toHaveValue( 'one' );

		await user.clear( field );
		await user.type( field, 'two' );

		expect( getStore().body ).toBe( 'two' );
	} );
} );

describe( 'NumberSocket', () => {
	it( 'renders the stored number and writes changes', async () => {
		const user = userEvent.setup();
		const { getStore } = socket(
			NumberSocket,
			{ id: 'count', label: 'Count' },
			{ count: 3 }
		);

		const field = screen.getByLabelText( 'Count' );
		expect( field ).toHaveAttribute( 'type', 'number' );

		await user.clear( field );
		await user.type( field, '7' );

		expect( String( getStore().count ) ).toBe( '7' );
	} );
} );

describe( 'CheckboxSocket', () => {
	it( 'stores a real boolean', async () => {
		const user = userEvent.setup();
		const { getStore } = socket(
			CheckboxSocket,
			{ id: 'enabled', label: 'Enabled' },
			{ enabled: false }
		);

		await user.click( screen.getByLabelText( 'Enabled' ) );

		expect( getStore().enabled ).toBe( true );
	} );

	/*
	 * Regression: WordPress options commonly hold "1"/"0" strings, and "0" is
	 * falsy in PHP but truthy in JavaScript. Bound directly, a stored "0"
	 * rendered as checked — a setting that is off appearing on. Found on a real
	 * install, where `admins_only` was "0" and the box was ticked.
	 */
	it.each( [
		[ '1', true ],
		[ '0', false ],
		[ 'on', true ],
		[ 'off', false ],
		[ '', false ],
		[ true, true ],
		[ false, false ],
		[ undefined, false ],
	] )( 'reads %p as checked=%p', ( stored, expected ) => {
		socket(
			CheckboxSocket,
			{ id: 'flag', label: 'Flag' },
			{ flag: stored }
		);

		expect( screen.getByLabelText( 'Flag' ).checked ).toBe( expected );
	} );
} );

describe( 'SelectSocket', () => {
	const CHOICES = [
		{ value: 'left', label: 'Left' },
		{ value: 'right', label: 'Right' },
	];

	it( 'renders the choices and marks the stored one', () => {
		socket(
			SelectSocket,
			{ id: 'pos', label: 'Position', choices: CHOICES },
			{ pos: 'right' }
		);

		expect( screen.getByLabelText( 'Position' ) ).toHaveValue( 'right' );
		expect( screen.getByRole( 'option', { name: 'Left' } ) ).toBeVisible();
	} );

	it( 'accepts plain values as well as objects', () => {
		socket(
			SelectSocket,
			{ id: 'pos', label: 'Position', choices: [ 'a', 'b' ] },
			{ pos: 'b' }
		);

		expect( screen.getByRole( 'option', { name: 'a' } ) ).toBeVisible();
		expect( screen.getByLabelText( 'Position' ) ).toHaveValue( 'b' );
	} );

	it( 'writes the selected value', async () => {
		const user = userEvent.setup();
		const { getStore } = socket(
			SelectSocket,
			{ id: 'pos', label: 'Position', choices: CHOICES },
			{ pos: 'left' }
		);

		await user.selectOptions(
			screen.getByLabelText( 'Position' ),
			'right'
		);

		expect( getStore().pos ).toBe( 'right' );
	} );

	it( 'renders without choices rather than failing', () => {
		socket( SelectSocket, { id: 'pos', label: 'Position' } );

		expect( screen.getByLabelText( 'Position' ) ).toBeVisible();
	} );
} );

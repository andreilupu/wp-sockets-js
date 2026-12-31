/**
 * External dependencies.
 */
import { fireEvent, screen, within } from '@testing-library/react';

/**
 * Internal dependencies.
 */
import { invalidLabels } from '../form/validation';
import { renderForm } from './helpers/render-form';

const TOO_LONG = 'Value is too long.';

const title = { id: 'title', type: 'text', label: 'Title', maxLength: 3 };

const repeater = ( children, extra ) => ( {
	id: 'rows',
	type: 'repeater',
	label: 'Rows',
	children,
	...extra,
} );

const inner = {
	id: 'inner',
	type: 'repeater',
	label: 'Inner',
	children: [ title ],
};

const change = ( input, value ) =>
	fireEvent.change( input, { target: { value } } );

describe( 'validation', () => {
	it( 'shows the message next to the field', async () => {
		const { getForm } = await renderForm( [ title ] );
		const input = screen.getByLabelText( 'Title' );
		expect( getForm().isValid ).toBe( true );

		change( input, 'long' );
		fireEvent.blur( input );

		expect( await screen.findByText( TOO_LONG ) ).toBeVisible();
		expect( getForm().isValid ).toBe( false );
	} );

	it( 'checks min and max', async () => {
		const { getForm } = await renderForm( [
			{ id: 'n', type: 'number', label: 'N', min: 2, max: 5 },
		] );
		const input = screen.getByLabelText( 'N' );

		change( input, '1' );
		expect( getForm().validity ).toHaveProperty(
			'n.custom.message',
			'Value is below the minimum.'
		);
		change( input, '6' );
		expect( getForm().validity ).toHaveProperty(
			'n.custom.message',
			'Value is above the maximum.'
		);
		expect( getForm().isValid ).toBe( false );
		change( input, '5' );
		expect( getForm().isValid ).toBe( true );
	} );

	it( 'accepts an empty choice', async () => {
		const { getForm } = await renderForm( [
			{ id: 's', type: 'select', label: 'S', choices: [ 'a', 'b' ] },
		] );

		expect( getForm().isValid ).toBe( true );
	} );

	it( 'is invalid when one row is', async () => {
		const { getForm } = await renderForm( [ repeater( [ title ] ) ], {
			initial: { rows: [ { title: 'ok' }, { title: 'long' } ] },
		} );
		expect( getForm().isValid ).toBe( false );

		change( screen.getAllByLabelText( 'Title' )[ 1 ], 'ok' );
		expect( getForm().isValid ).toBe( true );
	} );

	it( 'checks the choices of a row against its own value', async () => {
		const { getForm } = await renderForm(
			[
				repeater( [
					{ id: 's', type: 'select', label: 'S', choices: [ 'a' ] },
				] ),
			],
			{ initial: { rows: [ { s: 'a' }, { s: 'gone' }, {} ] } }
		);

		expect( Object.keys( getForm().validity.rows.children ) ).toEqual( [
			'rows/1',
		] );
	} );

	it( 'is invalid when a row of a nested repeater is', async () => {
		const { getForm } = await renderForm(
			[
				{
					type: 'group',
					label: 'Card',
					layout: 'card',
					children: [ repeater( [ inner ] ) ],
				},
			],
			{
				initial: {
					rows: [
						{},
						{ inner: [ { title: 'ok' }, { title: 'long' } ] },
					],
				},
			}
		);
		expect( getForm().isValid ).toBe( false );
		const inputs = screen.getAllByLabelText( 'Title' );

		inputs.forEach( ( input ) => fireEvent.blur( input ) );
		const row = ( await screen.findByText( TOO_LONG ) ).closest(
			'.wp-sockets-repeater__row'
		);
		expect( within( row ).getByLabelText( 'Title' ) ).toBe( inputs[ 1 ] );

		change( inputs[ 1 ], 'ok' );
		expect( getForm().isValid ).toBe( true );
	} );

	it( 'becomes valid when that row is removed', async () => {
		const { getForm } = await renderForm( [ repeater( [ title ] ) ], {
			initial: { rows: [ { title: 'ok' }, { title: 'long' } ] },
		} );

		fireEvent.click( screen.getAllByText( 'Remove row' )[ 1 ] );

		expect( getForm().isValid ).toBe( true );
	} );

	it( 'checks a row again when the only one is removed and added back', async () => {
		const { getForm } = await renderForm( [
			repeater( [ { ...title, default: 'long' } ] ),
		] );
		expect( getForm().isValid ).toBe( true );

		fireEvent.click( screen.getByText( 'Add row' ) );
		expect( getForm().isValid ).toBe( false );
		fireEvent.click( screen.getByText( 'Remove row' ) );
		expect( getForm().isValid ).toBe( true );
		fireEvent.click( screen.getByText( 'Add row' ) );
		expect( getForm().isValid ).toBe( false );
	} );

	it.each( [
		[
			'on the page',
			[ repeater( [ title ], { readOnly: true } ) ],
			{ rows: [ { title: 'long' } ] },
		],
		[
			'in a row',
			[ repeater( [ { ...inner, readOnly: true } ] ) ],
			{ rows: [ { inner: [ { title: 'long' } ] } ] },
		],
	] )(
		'never blocks on a read-only repeater: %s',
		async ( name, sockets, initial ) => {
			const { getForm } = await renderForm( sockets, { initial } );

			expect( getForm().isValid ).toBe( true );
			expect( getForm().validity ).toBeUndefined();
		}
	);

	it( "shows a row's message in that row", async () => {
		const { container } = await renderForm( [ repeater( [ title ] ) ], {
			initial: { rows: [ { title: 'ok' }, { title: 'ok' } ] },
		} );
		const inputs = screen.getAllByLabelText( 'Title' );

		change( inputs[ 1 ], 'long' );
		inputs.forEach( ( input ) => fireEvent.blur( input ) );

		await screen.findByText( TOO_LONG );
		const [ first, second ] = container.querySelectorAll(
			'.wp-sockets-repeater__row'
		);
		expect( within( first ).queryByText( TOO_LONG ) ).toBeNull();
		expect( within( second ).getByText( TOO_LONG ) ).toBeVisible();
	} );

	it( 'names the invalid fields', async () => {
		const { getForm } = await renderForm(
			[
				{ id: 'fine', type: 'text', label: 'Fine' },
				{ type: 'group', label: 'Group', children: [ title ] },
				repeater( [ title ] ),
			],
			{
				initial: {
					title: 'long',
					rows: [ { title: 'long' }, { title: 'long' } ],
				},
			}
		);
		const { compiled, validity } = getForm();

		expect( invalidLabels( compiled, validity ) ).toEqual( [
			'Title',
			'Rows',
		] );
		expect( invalidLabels( compiled, undefined ) ).toEqual( [] );
	} );
} );

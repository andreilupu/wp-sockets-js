/**
 * A `control` other than the type's own: what is stored has the field's type.
 */

/**
 * External dependencies.
 */
import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * Internal dependencies.
 */
import { SocketsWpApp } from '../app/SocketsWpApp';
import { useSocketValue } from '../form/useSocketValue';
import { registerFieldType } from '../registry';
import { createMemoryStore } from './helpers/memory-store';
import { renderAsync } from './helpers/render';

const renderPage = async ( sockets, initial, options, id = 'controls' ) => {
	const memory = createMemoryStore( initial );

	await renderAsync(
		<SocketsWpApp
			id={ id }
			sockets={ sockets }
			options={ {
				store: memory.useStore,
				withSaveButton: true,
				...options,
			} }
		/>
	);
	return memory;
};

const field = ( socket ) => ( { id: 'f', label: 'F', ...socket } );

const input = () => screen.getByLabelText( 'F' );

const change = ( value, label = 'F' ) =>
	act( async () => {
		fireEvent.change( screen.getByLabelText( label ), {
			target: { value },
		} );
	} );

const clickSave = () =>
	act( async () => {
		fireEvent.click( screen.getByRole( 'button', { name: 'Save' } ) );
	} );

const notice = () => document.querySelector( '.components-notice' );

describe( 'the stored value has the type of the field', () => {
	it.each( [
		[ { type: 'number', control: 'text' }, '5', 5 ],
		[ { type: 'number', control: 'text' }, '-1.50', -1.5 ],
		[ { type: 'number', control: 'text' }, '', null ],
		[ { type: 'number', control: 'textarea' }, '5', 5 ],
		[ { type: 'integer', control: 'text' }, '7', 7 ],
		[ { type: 'integer', control: 'number' }, '7', 7 ],
		[ { type: 'text', control: 'number' }, '9', '9' ],
		[ { type: 'text', control: 'number' }, '', '' ],
		[ { type: 'checkbox', control: 'text' }, 'off', false ],
	] )( '%j: typed %j', async ( socket, typed, stored ) => {
		// Something else first, so that clearing is a change too.
		const { getValues, calls } = await renderPage( [ field( socket ) ], {
			f: '1',
		} );

		await change( typed );
		expect( getValues() ).toEqual( { f: stored } );

		await clickSave();
		expect( calls.saveSettings ).toBe( 1 );
	} );

	it.each( [
		[ { type: 'number', control: 'text' }, 'abc', 'must be a number' ],
		[ { type: 'number', control: 'text' }, '-', 'must be a number' ],
		[ { type: 'integer', control: 'text' }, 'abc', 'must be an integer' ],
		[ { type: 'integer', control: 'text' }, '7.5', 'must be an integer' ],
		[ { type: 'integer' }, '7.5', 'must be an integer' ],
		[ { type: 'checkbox', control: 'text' }, 'maybe', 'must be true' ],
		[
			{ type: 'number', control: 'text', choices: [ 1, 2 ] },
			'abc',
			'must be a number',
		],
	] )(
		'%j: %j is not written, and stops the save',
		async ( socket, typed, message ) => {
			const { getValues, calls } = await renderPage(
				[ field( socket ) ],
				{ f: 1 }
			);

			await change( typed );
			expect( getValues() ).toEqual( { f: 1 } );
			expect( calls.setSettings ).toBe( 0 );
			expect( input().value ).toBe( typed );

			await clickSave();
			expect( calls.saveSettings ).toBe( 0 );
			expect( notice() ).toHaveTextContent( 'attention: F' );
			expect(
				screen.getByText( message, { exact: false } )
			).toBeVisible();

			// The value it had is an edit like any other.
			await change( '1' );
			await clickSave();
			expect( notice() ).toHaveClass( 'is-success' );
		}
	);

	it( 'lets a number be typed key by key in a text control', async () => {
		const user = userEvent.setup();
		const { getValues } = await renderPage( [
			field( { type: 'number', control: 'text' } ),
		] );

		await user.type( input(), '-1.05' );

		expect( input() ).toHaveValue( '-1.05' );
		expect( input() ).toHaveFocus();
		expect( getValues() ).toEqual( { f: -1.05 } );
	} );

	it( 'shows in a text control what was written elsewhere', async () => {
		const SetF = () => {
			const [ , setF ] = useSocketValue( 'f' );

			return <button onClick={ () => setF( 2 ) }>Two</button>;
		};
		registerFieldType( 'controls-other', 'reset', { edit: SetF } );
		await renderPage(
			[
				field( { type: 'number', control: 'text' } ),
				{ id: 'g', type: 'reset' },
			],
			{ f: '3.0' },
			{},
			'controls-other'
		);

		expect( input() ).toHaveValue( '3' );
		await change( '4.0' );
		expect( input() ).toHaveValue( '4.0' );
		await act( async () => fireEvent.click( screen.getByText( 'Two' ) ) );
		expect( input() ).toHaveValue( '2' );
	} );

	it( 'keeps a row with such a value out of the store until it is fixed', async () => {
		const rows = [ { f: 1, g: 'a' } ];
		const { getValues, calls } = await renderPage(
			[
				{
					id: 'rows',
					type: 'repeater',
					label: 'Rows',
					children: [
						field( { type: 'number', control: 'text' } ),
						{ id: 'g', type: 'text', label: 'G' },
					],
				},
			],
			{ rows }
		);

		await change( 'abc' );
		await change( 'b', 'G' );
		expect( input() ).toHaveValue( 'abc' );
		expect( screen.getByLabelText( 'G' ) ).toHaveValue( 'b' );
		expect( getValues() ).toEqual( { rows } );

		await clickSave();
		expect( calls.saveSettings ).toBe( 0 );
		expect( notice() ).toHaveTextContent( 'attention: Rows' );

		await change( '2' );
		expect( getValues() ).toEqual( { rows: [ { f: 2, g: 'b' } ] } );
	} );

	it( 'tells the person when only such a value waits for an autosave', async () => {
		jest.useFakeTimers();
		try {
			await renderPage(
				[ field( { type: 'number', control: 'text' } ) ],
				{},
				{ autosave: true }
			);
			await change( 'abc' );
			await act( async () => {
				jest.advanceTimersByTime( 1000 );
			} );

			expect( notice() ).toHaveTextContent( 'attention: F' );
		} finally {
			jest.useRealTimers();
		}
	} );
} );

describe( 'a component of the app with a type', () => {
	it.each( [
		[ 'number', '80', 80 ],
		[ 'number', undefined, null ],
		[ 'integer', '5', 5 ],
		[ 'boolean', '1', true ],
		[ 'text', 5, '5' ],
		[ 'text', undefined, '' ],
		[ 'array', [ 1 ], [ 1 ] ],
	] )( 'stores its type: %s, given %j', async ( type, given, stored ) => {
		registerFieldType( 'controls', 'own', {
			type,
			edit: ( { onChange } ) => (
				<button onClick={ () => onChange( given ) }>Give</button>
			),
		} );
		const { getValues } = await renderPage( [ field( { type: 'own' } ) ] );

		await act( async () => fireEvent.click( screen.getByText( 'Give' ) ) );

		expect( getValues() ).toEqual( { f: stored } );
	} );

	it.each( [
		[ 'number', 'abc' ],
		[ 'integer', 1.5 ],
		[ 'boolean', 'maybe' ],
		[ 'text', [ 'a' ] ],
		[ 'date', { a: 1 } ],
		[ 'email', [ 'ada@example.com' ] ],
		[ 'color', { r: 1, g: 2, b: 3 } ],
	] )( 'cannot store another: %s, given %j', async ( type, given ) => {
		const received = {};
		registerFieldType( 'controls', 'own', {
			type,
			edit: ( { value, validity, onChange } ) => {
				Object.assign( received, { value, validity } );
				return (
					<button onClick={ () => onChange( given ) }>Give</button>
				);
			},
		} );
		const { calls } = await renderPage( [ field( { type: 'own' } ) ] );

		await act( async () => fireEvent.click( screen.getByText( 'Give' ) ) );
		await clickSave();

		expect( calls.setSettings ).toBe( 0 );
		expect( calls.saveSettings ).toBe( 0 );
		expect( notice() ).toHaveTextContent( 'attention: F' );
		expect( received.value ).toEqual( given );
		expect( received.validity.custom.type ).toBe( 'invalid' );
	} );
} );

describe( 'a control that cannot give the type', () => {
	it.each( [
		[ { type: 'text', control: 'toggle' }, 'text' ],
		[ { type: 'text', control: 'checkbox' }, 'text' ],
		[ { type: 'text', control: 'array' }, 'text' ],
		[ { type: 'number', control: 'toggle' }, 'number' ],
		[ { type: 'number', control: 'date' }, 'number' ],
		[ { type: 'integer', control: 'time' }, 'number' ],
		[ { type: 'checkbox', control: 'array' }, 'checkbox' ],
	] )( 'is ignored with a warning: %j', async ( socket, inputType ) => {
		const id = `never-${ JSON.stringify( socket ) }`;
		await renderPage( [ field( socket ) ], {}, {}, id );

		expect( input().type ).toBe( inputType );
		expect( console ).toHaveWarnedWith(
			`WP Sockets (${ id }): The control "${ socket.control }" was ignored: it cannot give a value of the field's type.`
		);
	} );
} );

/**
 * Number fields in the page: what is typed stays, and what is only visited is
 * not written.
 */

/**
 * External dependencies.
 */
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * Internal dependencies.
 */
import { SocketsWpApp } from '../app/SocketsWpApp';
import { registerFieldType } from '../registry';
import { createMemoryStore } from './helpers/memory-store';
import { renderAsync } from './helpers/render';

const BELOW = 'Value is below the minimum.';
const ABOVE = 'Value is above the maximum.';

const renderNumber = async ( socket, initial ) => {
	const memory = createMemoryStore( initial );

	await renderAsync(
		<SocketsWpApp
			id="numbers"
			sockets={ [ { id: 'n', type: 'number', label: 'N', ...socket } ] }
			options={ { store: memory.useStore, withSaveButton: true } }
		/>
	);
	return { ...memory, input: screen.getByLabelText( 'N' ) };
};

const renderPair = async ( typed ) => {
	const memory = createMemoryStore( { n: 0, code: 'long' } );

	await renderAsync(
		<SocketsWpApp
			id="numbers"
			sockets={ [
				{ id: 'n', type: 'number', label: 'N', min: 0 },
				{ id: 'code', type: 'text', label: 'Code', maxLength: 3 },
			] }
			options={ { store: memory.useStore, withSaveButton: true } }
		/>
	);

	const input = screen.getByLabelText( 'N' );

	// Without leaving it: React then moves the browser's count of steps along.
	await act( async () => {
		input.focus();
		fireEvent.change( input, { target: { value: typed } } );
	} );
	return { ...memory, input };
};

const writes = ( { calls } ) => calls.setSetting + calls.setSettings;

const visit = async ( input, keys = '' ) => {
	const user = userEvent.setup();

	await user.click( input );
	if ( keys ) {
		await user.keyboard( keys );
	}
	await user.tab();
};

const clickSave = () =>
	act( async () => {
		fireEvent.click( screen.getByRole( 'button', { name: 'Save' } ) );
	} );

describe( 'a number field that is only visited', () => {
	it.each( [
		[ { min: 0 }, 1.125 ],
		[ { min: 0 }, '1.125' ],
		[ { min: 0, default: 1.125 }, undefined ],
		[ { min: 1, default: 0.5 }, undefined ],
		[ { min: 0, step: 0.1 }, 0.25 ],
		[ { min: 1 }, 0.5 ],
		[ { max: 10 }, 50 ],
		[ { max: 10 }, 50.125 ],
		[ { min: 0.005 }, 1.12 ],
		[ {}, 1.125 ],
		[ { min: 0 }, undefined ],
		[ { type: 'integer' }, 2.6 ],
		[ { type: 'integer', min: 5 }, 2 ],
		[ { type: 'text', control: 'number', maxLength: 3 }, '1.125' ],
	] )( 'writes nothing: %j, stored %p', async ( socket, stored ) => {
		const initial = stored === undefined ? {} : { n: stored };

		for ( const keys of [ '', '{Enter}' ] ) {
			const page = await renderNumber( socket, initial );
			const shown = page.input.value;

			await visit( page.input, keys );
			// The first visit leaves a message, which makes the input invalid.
			await visit( page.input, keys );

			expect( writes( page ) ).toBe( 0 );
			expect( page.getValues() ).toEqual( initial );
			expect( page.input ).toHaveProperty( 'value', shown );
			cleanup();
		}
	} );

	it( 'reports a stored value beyond a limit on Save', async () => {
		const page = await renderNumber( { min: 1 }, { n: 0.5 } );

		expect( page.input ).toHaveValue( 0.5 );
		expect( screen.queryByText( BELOW ) ).toBeNull();

		await clickSave();

		expect( await screen.findByText( BELOW ) ).toBeVisible();
		expect( page.calls.saveSettings ).toBe( 0 );
	} );

	it( 'shows the message of such a value after the visit too', async () => {
		const page = await renderNumber( { max: 10 }, { n: 50 } );

		await visit( page.input );

		expect( await screen.findByText( ABOVE ) ).toBeVisible();
		expect( page.input.validationMessage ).toBe( ABOVE );
	} );
} );

describe( 'a typed number', () => {
	it.each( [
		[ { min: 0, step: 0.1 }, '1.125', 1.125, null ],
		[ { max: 50 }, '99', 99, ABOVE ],
		[ { min: 5 }, '2', 2, BELOW ],
		[ { min: '5' }, '2', 2, BELOW ],
		[ { max: 50 }, '50', 50, null ],
	] )(
		'stays as typed, and is checked: %j, typed %s',
		async ( socket, typed, stored, message ) => {
			for ( const keys of [ typed, `${ typed }{Enter}` ] ) {
				const page = await renderNumber( socket, {} );

				await visit( page.input, keys );

				expect( page.input ).toHaveValue( stored );
				expect( page.getValues() ).toEqual( { n: stored } );

				await clickSave();

				expect( page.calls.saveSettings ).toBe( message ? 0 : 1 );
				expect( page.input.validationMessage ).toBe( message ?? '' );
				cleanup();
			}
		}
	);

	it.each( [
		[ { min: 0, step: 0.1 }, 1, '{ArrowUp}', 1.1 ],
		[ { min: 0 }, 1.125, '{ArrowUp}', 1.14 ],
		[ { min: 0 }, 0, '{ArrowDown}', -0.01 ],
		[ { type: 'integer', max: 5 }, 5, '{ArrowUp}', 6 ],
	] )(
		'moves by the step of the control with the arrows: %j, from %p',
		async ( socket, stored, key, moved ) => {
			const page = await renderNumber( socket, { n: stored } );

			await visit( page.input, key );

			expect( page.getValues() ).toEqual( { n: moved } );
		}
	);
} );

it( 'does not write a number that is only visited in a modal', async () => {
	const memory = createMemoryStore( { n: 50.125 } );
	const user = userEvent.setup();

	await renderAsync(
		<SocketsWpApp
			id="numbers"
			sockets={ [
				{
					type: 'group',
					label: 'Group',
					layout: { type: 'panel', openAs: 'modal' },
					children: [
						{ id: 'n', type: 'number', label: 'N', max: 10 },
					],
				},
			] }
			options={ { store: memory.useStore } }
		/>
	);
	await user.click( screen.getByRole( 'button', { name: /Group/ } ) );
	await visit( screen.getByLabelText( 'N' ), '{Enter}' );

	expect( screen.getByLabelText( 'N' ) ).toHaveValue( 50.125 );
	expect( writes( memory ) ).toBe( 0 );
} );

it( "leaves a custom field's own input alone", async () => {
	const onBlur = jest.fn();
	const onKeyDown = jest.fn();

	registerFieldType( 'numbers', 'own', {
		edit: ( { socket } ) => (
			<input
				type="number"
				aria-label={ socket.label }
				onBlur={ ( { target } ) => onBlur( target.validity.valid ) }
				onKeyDown={ ( { key } ) => onKeyDown( key ) }
				min={ 5 }
				defaultValue={ 1 }
			/>
		),
	} );
	const { input } = await renderNumber( { type: 'own' }, {} );

	await visit( input, '{Enter}' );

	expect( onBlur ).toHaveBeenCalledWith( false );
	expect( onKeyDown ).toHaveBeenCalledWith( 'Enter' );
} );

describe( 'a refused save', () => {
	it( 'shows no message of the browser for a number that is accepted', async () => {
		const { input } = await renderPair( '1.125' );

		await clickSave();

		// The browser counts steps, and has a message for this one.
		expect( input.validity.stepMismatch ).toBe( true );
		expect( screen.getByText( 'Value is too long.' ) ).toBeVisible();
		expect(
			input.closest( '.dataviews-validated-control' ).textContent
		).toBe( 'N' );
	} );

	it( 'shows the message of the package for one that is not', async () => {
		await renderPair( '-1.125' );
		await clickSave();

		expect( screen.getByText( BELOW ) ).toBeVisible();
	} );
} );

/**
 * What cannot be stored in a read-only field is refused: the person could not
 * fix it, so it must not wait on the screen as an edit.
 */

/**
 * External dependencies.
 */
import { act, fireEvent, screen } from '@testing-library/react';

/**
 * WordPress dependencies.
 */
import { useContext, useState } from '@wordpress/element';

/**
 * Internal dependencies.
 */
import { SocketsWpApp } from '../app/SocketsWpApp';
import { FormContext } from '../form/context';
import { useSocketValue } from '../form/useSocketValue';
import { registerFieldType } from '../registry';
import { createMemoryStore } from './helpers/memory-store';
import { renderAsync } from './helpers/render';

let form;
let write;

// Outside a row this is the form of the page.
const Writer = () => {
	form = useContext( FormContext );
	write = useSocketValue( 'avg' )[ 2 ];
	return null;
};

const writer = { id: 'writer', type: 'writer' };
const avg = { id: 'avg', type: 'integer', label: 'Average', readOnly: true };
const name = { id: 'name', type: 'text', label: 'Name' };

const renderPage = async ( id, sockets, initial, options ) => {
	const memory = createMemoryStore( initial );

	registerFieldType( id, 'writer', { edit: Writer } );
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

const click = ( label ) =>
	act( async () => {
		fireEvent.click( screen.getByRole( 'button', { name: label } ) );
	} );

const type = ( label, value ) =>
	act( async () => {
		fireEvent.change( screen.getByLabelText( label ), {
			target: { value },
		} );
	} );

const notice = () => document.querySelector( '.components-notice' );

const refusal = ( app, id ) =>
	`WP Sockets (${ app }): A value for the read-only field "${ id }" was ignored: it is not of the field's type.`;

const expectNothingHeld = () => {
	expect( form.isValid ).toBe( true );
	expect( form.hasUnsavedEdits ).toBe( form.store.hasUnsavedEdits );
};

describe( 'a value that is not of the type of a read-only field', () => {
	it( 'is refused, with one warning', async () => {
		const { getValues, calls } = await renderPage(
			'refused',
			[ avg, name, writer ],
			{ avg: 1 }
		);
		await act( async () => write.setSetting( 'avg', 2.5 ) );
		await act( async () => write.setSetting( 'avg', 3.5 ) );

		expect( console ).toHaveWarnedWith( refusal( 'refused', 'avg' ) );
		// eslint-disable-next-line no-console
		expect( console.warn ).toHaveBeenCalledTimes( 1 );
		expect( screen.getByText( '1' ) ).toBeVisible();
		expect( screen.queryByText( '2.5' ) ).toBeNull();
		expect( write.getSetting( 'avg' ) ).toBe( 1 );
		expect( calls.setSettings ).toBe( 0 );
		expect( form.hasUnsavedEdits ).toBe( false );
		expectNothingHeld();

		// What else the same call writes is not refused.
		await act( async () => write.setSettings( { avg: 'x', name: 'Ada' } ) );
		expect( getValues() ).toEqual( { avg: 1, name: 'Ada' } );
		await click( 'Save' );
		expect( notice() ).toHaveClass( 'is-success' );
		expectNothingHeld();

		await act( async () => write.setSetting( 'avg', '2' ) );
		expect( getValues() ).toEqual( { avg: 2, name: 'Ada' } );
	} );

	it( 'does not keep an autosave going', async () => {
		jest.useFakeTimers();
		try {
			const { getValues, calls } = await renderPage(
				'refused-autosave',
				[ avg, name, writer ],
				{ avg: 1 },
				{ autosave: true }
			);
			await act( async () =>
				write.setSettings( { avg: 2.5, name: 'Ada' } )
			);
			for ( let second = 0; second < 6; second++ ) {
				await act( async () => {
					jest.advanceTimersByTime( 1000 );
				} );
			}

			expect( calls.saveSettings ).toBe( 1 );
			expect( getValues() ).toEqual( { avg: 1, name: 'Ada' } );
			expectNothingHeld();
			expect( console ).toHaveWarnedWith(
				refusal( 'refused-autosave', 'avg' )
			);
		} finally {
			jest.useRealTimers();
		}
	} );

	it.each( [ 2.5, 'abc' ] )(
		'is left out of a new row: default %p',
		async ( value ) => {
			const app = `refused-row-${ value }`;
			const { getValues, calls } = await renderPage( app, [
				{
					id: 'rows',
					type: 'repeater',
					label: 'Rows',
					children: [
						{ ...avg, default: value },
						{ ...avg, id: 'count', default: '3' },
						{ ...name, default: 'New' },
					],
				},
				writer,
			] );
			await click( 'Add row' );
			await click( 'Add row' );
			expect( getValues() ).toEqual( {
				rows: [
					{ count: 3, name: 'New' },
					{ count: 3, name: 'New' },
				],
			} );
			await click( 'Save' );
			expect( calls.saveSettings ).toBe( 1 );
			expect( notice() ).toHaveClass( 'is-success' );
			expectNothingHeld();
			expect( console ).toHaveWarnedWith( refusal( app, 'avg' ) );
			// eslint-disable-next-line no-console
			expect( console.warn ).toHaveBeenCalledTimes( 1 );
		}
	);

	it( 'saves what is typed in a new row', async () => {
		const { getValues } = await renderPage( 'refused-typed', [
			{
				id: 'rows',
				type: 'repeater',
				label: 'Rows',
				children: [ { ...avg, default: 2.5 }, name ],
			},
			writer,
		] );
		await click( 'Add row' );
		await type( 'Name', 'Ada' );
		await click( 'Save' );

		expect( getValues() ).toEqual( { rows: [ { name: 'Ada' } ] } );
		expect( notice() ).toHaveClass( 'is-success' );
		expectNothingHeld();
		expect( console ).toHaveWarnedWith( refusal( 'refused-typed', 'avg' ) );
	} );

	it( 'does not warn about one that is stored', async () => {
		const { calls } = await renderPage(
			'refused-stored',
			[ avg, name, writer ],
			{ avg: 2.5 }
		);
		await type( 'Name', 'Ada' );
		await click( 'Save' );

		expect( calls.saveSettings ).toBe( 1 );
		expect( write.getSetting( 'avg' ) ).toBe( 2.5 );
		expect( console ).not.toHaveWarned();
	} );
} );

describe( 'a list written to an editable field that holds text', () => {
	it.each( [
		{ type: 'text' },
		{ type: 'url' },
		{ type: 'password' },
		{ type: 'date' },
		{ type: 'datetime' },
		{ type: 'email' },
		{ type: 'color' },
		{ type: 'text', choices: [ 'a' ] },
		{ type: 'text', choices: async () => [ 'a' ] },
	] )( 'makes the page invalid: %j', async ( socket ) => {
		const { calls } = await renderPage( 'held-list', [
			{ ...name, ...socket },
			writer,
		] );
		await act( async () => write.setSetting( 'name', [ 'a' ] ) );
		await click( 'Save' );

		expect( form.isValid ).toBe( false );
		expect( form.validity.name.custom.message ).toMatch(
			/^(Value must be|Choose one)/
		);
		expect( calls.saveSettings ).toBe( 0 );
		expect( notice() ).toHaveTextContent( 'attention: Name' );
	} );
} );

describe( 'a value that is held while its field changes', () => {
	const renderChanging = async ( id, before, after, initial ) => {
		const memory = createMemoryStore( initial );
		const options = { store: memory.useStore, withSaveButton: true };
		let change;

		registerFieldType( id, 'writer', { edit: Writer } );

		const Page = () => {
			const [ sockets, setSockets ] = useState( before );

			change = () => act( async () => setSockets( after ) );
			return (
				<SocketsWpApp
					id={ id }
					sockets={ sockets }
					options={ options }
				/>
			);
		};
		await renderAsync( <Page /> );
		return { ...memory, change };
	};
	const amount = { ...avg, readOnly: false };

	it( 'is given up when the field becomes read-only', async () => {
		const page = await renderChanging(
			'held-read-only',
			[ amount, writer ],
			[ avg, writer ],
			{ avg: 1 }
		);
		await type( 'Average', '2.5' );
		expect( form.isValid ).toBe( false );
		await page.change();

		expect( screen.getByText( '1' ) ).toBeVisible();
		expect( form.hasUnsavedEdits ).toBe( false );
		expectNothingHeld();
	} );

	it.each( [
		[ 'a type that accepts it', { ...amount, type: 'number' } ],
		[ 'read-only', avg ],
	] )(
		'still makes the page invalid when a field in a row becomes %s',
		async ( what, child ) => {
			const rows = ( children ) => ( {
				id: 'rows',
				type: 'repeater',
				label: 'Rows',
				children: [ children ],
			} );
			const page = await renderChanging(
				`held-row-${ what }`,
				[ rows( amount ), writer ],
				[ rows( child ), writer ],
				{ rows: [ { avg: 1 } ] }
			);
			await type( 'Average', '2.5' );
			await page.change();
			await click( 'Save' );

			expect( form.isValid ).toBe( false );
			expect( page.calls.saveSettings ).toBe( 0 );
			expect( notice() ).toHaveTextContent( 'attention: Rows' );
		}
	);
} );

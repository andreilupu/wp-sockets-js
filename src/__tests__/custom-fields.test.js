/**
 * External dependencies.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * WordPress dependencies.
 */
import { createElement, memo, useContext } from '@wordpress/element';

/**
 * Internal dependencies.
 */
import { compileSockets } from '../form/compile';
import { FormContext } from '../form/context';
import { FormProvider } from '../form/FormProvider';
import { SocketsForm } from '../form/SocketsForm';
import { useSocketValue } from '../form/useSocketValue';
import { registerFieldType } from '../registry';
import { createMemoryStore } from './helpers/memory-store';
import { renderAsync } from './helpers/render';
import { renderForm } from './helpers/render-form';

const APP = 'test_app';

const Edit = ( { socket, value, onChange } ) =>
	createElement(
		'label',
		null,
		socket.label,
		createElement( 'input', {
			value: value ?? '',
			onChange: ( event ) => onChange( event.target.value ),
		} )
	);

const Render = ( { socket, value } ) =>
	createElement( 'em', null, `${ socket.unit }: ${ value }` );

const change = ( label, value ) =>
	fireEvent.change( screen.getByLabelText( label ), { target: { value } } );

const isBefore = ( first, second ) => {
	const all = [ ...document.querySelectorAll( '*' ) ];
	return all.indexOf( first ) < all.indexOf( second );
};

registerFieldType( APP, 'plain', { edit: Edit } );
registerFieldType( APP, 'shown', { edit: Edit, render: Render } );

describe( 'custom fields', () => {
	it( 'gives a custom field its socket, value, onChange and validity, and nothing else', async () => {
		const received = jest.fn( () => null );
		const Probe = ( props ) => received( props );
		registerFieldType( APP, 'probe', { edit: Probe } );
		const socket = {
			id: 'f',
			type: 'probe',
			label: 'F',
			extra: { deep: [ 1 ] },
		};

		await renderForm( [ socket ], { initial: { f: [ 1, 2 ] } } );

		const props = received.mock.lastCall[ 0 ];
		expect( Object.keys( props ).sort() ).toEqual( [
			'onChange',
			'socket',
			'validity',
			'value',
		] );
		expect( props.socket ).toEqual( socket );
		expect( props.value ).toEqual( [ 1, 2 ] );
	} );

	it( 'draws a custom field in place inside a group', async () => {
		await renderForm( [
			{
				type: 'group',
				label: 'Group',
				children: [
					{ id: 'a', type: 'text', label: 'First' },
					{ id: 'b', type: 'plain', label: 'Second' },
					{ id: 'c', type: 'text', label: 'Third' },
				],
			},
		] );

		const [ first, second, third ] = [ 'First', 'Second', 'Third' ].map(
			( label ) => screen.getByText( label )
		);
		expect( isBefore( first, second ) ).toBe( true );
		expect( isBefore( second, third ) ).toBe( true );
	} );

	it( 'writes what the custom field sends', async () => {
		const { getValues } = await renderForm( [
			{ id: 'f', type: 'plain', label: 'F' },
		] );

		change( 'F', 'new' );

		expect( getValues() ).toEqual( { f: 'new' } );
		expect( screen.getByLabelText( 'F' ) ).toHaveValue( 'new' );
	} );

	it( 'accepts a memo component', async () => {
		registerFieldType( APP, 'memo', {
			edit: memo( Edit ),
			render: memo( Render ),
		} );
		const { getValues } = await renderForm(
			[
				{ id: 'f', type: 'memo', label: 'F' },
				{ id: 'r', type: 'memo', unit: 'px', readOnly: true },
			],
			{ initial: { r: 4 } }
		);

		change( 'F', 'new' );

		expect( getValues().f ).toBe( 'new' );
		expect( screen.getByText( 'px: 4' ) ).toBeInTheDocument();
	} );

	it( 'shows a read-only custom field with its render', async () => {
		await renderForm(
			[
				{
					id: 'f',
					type: 'shown',
					label: 'F',
					unit: 'px',
					readOnly: true,
				},
			],
			{ initial: { f: 5 } }
		);

		expect( screen.getByText( 'F' ) ).toBeInTheDocument();
		expect( screen.getByText( 'px: 5' ) ).toBeInTheDocument();
		expect( screen.queryByRole( 'textbox' ) ).not.toBeInTheDocument();
	} );

	it.each( [
		[ 'text', 'some text', 'some text' ],
		[ 'zero', 0, '0' ],
		[ 'true', true, 'Yes' ],
		[ 'false', false, 'No' ],
		[ 'one row', [ {} ], '1 row' ],
		[ 'rows', [ {}, {}, {} ], '3 rows' ],
		[ 'a list with gaps, as PHP sends it', { 0: {}, 2: {} }, '2 rows' ],
		[ 'a list of text', [ 'a', 'b' ], 'a, b' ],
		[ 'a list of simple values', [ 'a', 0, true ], 'a, 0, Yes' ],
		[ 'a simple list with gaps', { 0: 'a', 2: 'b' }, 'a, b' ],
		[ 'a list of text and rows', [ 'a', {} ], '2 rows' ],
		[ 'a list of lists', [ [ 'a' ], [ 'b' ] ], '2 rows' ],
		[ 'one value', { a: 1 }, '1 value' ],
		[ 'values', { a: 1, b: 2, c: 3 }, '3 values' ],
		[ 'nothing stored', undefined, '' ],
		[ 'null', null, '' ],
		[ 'empty text', '', '' ],
		[ 'an empty list', [], '' ],
		[ 'an empty object', {}, '' ],
	] )(
		'shows a read-only custom field without a render: %s',
		async ( name, value, text ) => {
			const { container } = await renderForm(
				[ { id: 'f', type: 'plain', label: 'F:', readOnly: true } ],
				{ initial: { f: value } }
			);

			expect( container ).toHaveTextContent(
				new RegExp( `^F:${ text }$` )
			);
		}
	);

	it.each( [
		// Not text, so shown as nothing, as in a built-in field.
		[ 'text', [ {}, {}, {} ], '' ],
		[ 'text', { a: 1, b: 2 }, '' ],
		[ 'array', [ {}, {}, {} ], '3 rows' ],
		[ 'array', [ 'a', 'b' ], 'a, b' ],
		[ 'array', 'abc', 'abc' ],
		[ 'array', 5, '5' ],
		[ 'media', { id: 1 }, '1 value' ],
		[ 'media', 42, '42' ],
		[ 'media', 'https://example.org/a.png', 'https://example.org/a.png' ],
		[ 'text', 'some text', 'some text' ],
		[ 'number', 4, '4.00' ],
		[ 'boolean', true, 'True' ],
		[ 'password', 'secret', '••••••••' ],
		[ 'password', [ 'key-one', 'key-two' ], '' ],
		[ 'password', { 0: 'key-one', 2: 'key-two' }, '' ],
		[ 'password', { a: 'key-one', b: 'key-two' }, '' ],
		[ 'text', [ 'a', 'b' ], '' ],
		[ 'color', '#ff0000', '#ff0000' ],
		[ 'text', undefined, '' ],
	] )(
		'shows a read-only custom field of type %s without a render: %j',
		async ( type, value, text ) => {
			registerFieldType( APP, 'typed', { edit: Edit, type } );

			const { container } = await renderForm(
				[
					{ id: 'f', type: 'typed', label: 'F:', readOnly: true },
					{ id: 'g', type: 'text', label: 'G' },
				],
				{ initial: { f: value } }
			);

			expect( container.textContent ).toBe( `F:${ text }G` );
			expect( screen.getByLabelText( 'G' ) ).toBeInTheDocument();
		}
	);

	it( 'keeps the values of a password list out of the document', async () => {
		const appId = 'password-list';
		registerFieldType( appId, 'password', { edit: Edit } );

		await renderForm( [ { id: 'f', type: 'password', readOnly: true } ], {
			appId,
			initial: { f: [ 'key-one', 'key-two' ] },
		} );

		expect( screen.getByText( '2 rows' ) ).toBeInTheDocument();
		expect( document.body.innerHTML ).not.toMatch( /key-(one|two)/ );
	} );

	it.each( [
		[ {}, 's3cret', '••••••••' ],
		[ {}, 'a much longer s3cret', '••••••••' ],
		[ {}, 1234, '••••••••' ],
		[ {}, '', '' ],
		[ {}, null, '' ],
		[ {}, undefined, '' ],
		[ {}, [ 'a', 'b' ], '2 rows' ],
		[ {}, { a: 'x', b: 'y' }, '2 values' ],
		[ { type: 'text' }, 's3cret', '••••••••' ],
		[ { render: Render }, 's3cret', 'px: s3cret' ],
	] )(
		'shows a read-only password the app draws itself, registered with %j: %j',
		async ( definition, value, text ) => {
			const appId = 'own-password';
			registerFieldType( appId, 'password', {
				edit: Edit,
				...definition,
			} );

			const { container } = await renderForm(
				[
					{
						id: 'f',
						type: 'password',
						label: 'F:',
						unit: 'px',
						readOnly: true,
					},
				],
				{ appId, initial: { f: value } }
			);

			expect( container.textContent ).toBe( `F:${ text }` );
			expect( document.body.innerHTML.includes( 's3cret' ) ).toBe(
				!! definition.render
			);
		}
	);

	const CHOICES = [
		{ value: 's3cret', label: 'Secret label' },
		{ value: 'other', label: 'Other label' },
	];

	it.each( [
		[ 'redrawn by a control', { control: 'password' }, undefined ],
		[ 'redrawn as text', { type: 'text' }, undefined ],
		[ 'redrawn, with choices', { control: 'select' }, CHOICES ],
		[ 'built-in, with choices', undefined, CHOICES ],
		[ 'built-in, with late choices', undefined, async () => CHOICES ],
	] )(
		'masks a read-only password without a render: %s',
		async ( name, definition, choices ) => {
			const appId = `masked ${ name }`;
			if ( definition ) {
				registerFieldType( appId, 'password', definition );
			}
			const socket = { type: 'password', readOnly: true, choices };

			const { container } = await renderForm(
				[
					{ ...socket, id: 'full', label: 'Full:' },
					{ ...socket, id: 'empty', label: 'Empty:' },
					{ ...socket, id: 'cleared', label: 'Cleared:' },
					{ ...socket, id: 'missing', label: 'Missing:' },
				],
				{
					appId,
					initial: { full: 's3cret', empty: '', cleared: null },
				}
			);

			expect( container.textContent ).toBe(
				'Full:••••••••Empty:Cleared:Missing:'
			);
			expect( document.body.innerHTML ).not.toMatch(
				/s3cret|Secret label/
			);
		}
	);

	it( 'masks a read-only password whose empty registration was refused', async () => {
		const appId = 'refused-password';
		registerFieldType( appId, 'password', {} );
		expect( console ).toHaveWarned();

		const { container } = await renderForm(
			[ { id: 'f', type: 'password', label: 'F:', readOnly: true } ],
			{ appId, initial: { f: 's3cret' } }
		);

		expect( container.textContent ).toBe( 'F:••••••••' );
		expect( document.body.innerHTML ).not.toContain( 's3cret' );
	} );

	it.each( [
		[ {}, 's3cret', '••••••••' ],
		[ {}, '', '' ],
		[ {}, null, '' ],
		[ {}, undefined, '' ],
		[ { edit: Edit }, 's3cret', '••••••••' ],
		[ { edit: Edit }, '', '' ],
		[ { edit: Edit }, null, '' ],
		[ { edit: Edit }, undefined, '' ],
		[ { edit: Edit }, [ 's3cret', 'other' ], '' ],
		[ { edit: Edit }, { a: 's3cret', b: 'other' }, '' ],
	] )(
		'masks a read-only type declared as a password, with choices, registered with %j: %j',
		async ( definition, value, text ) => {
			registerFieldType( APP, 'secret', {
				type: 'password',
				...definition,
			} );

			const { container } = await renderForm(
				[
					{
						id: 'f',
						type: 'secret',
						label: 'F:',
						choices: CHOICES,
						readOnly: true,
					},
				],
				{ initial: { f: value } }
			);

			expect( container.textContent ).toBe( `F:${ text }` );
			expect( document.body.innerHTML ).not.toMatch(
				/s3cret|Secret label/
			);
		}
	);

	it( 'uses the render of a password drawn by a control', async () => {
		const appId = 'rendered-password';
		registerFieldType( appId, 'password', {
			control: 'password',
			render: Render,
		} );

		await renderForm(
			[ { id: 'f', type: 'password', unit: 'px', readOnly: true } ],
			{ appId, initial: { f: 's3cret' } }
		);

		expect( screen.getByText( 'px: s3cret' ) ).toBeInTheDocument();
	} );

	it( 'shows the label of a choice in a read-only text field', async () => {
		await renderForm(
			[ { id: 'f', type: 'text', choices: CHOICES, readOnly: true } ],
			{ initial: { f: 's3cret' } }
		);

		expect( screen.getByText( 'Secret label' ) ).toBeInTheDocument();
	} );

	it( 'edits a password with the registered control', async () => {
		const appId = 'edited-password';
		registerFieldType( appId, 'password', { control: 'password' } );
		const { getValues } = await renderForm(
			[ { id: 'f', type: 'password', label: 'F' } ],
			{ appId }
		);

		expect( screen.getByLabelText( 'F' ) ).toHaveAttribute(
			'type',
			'password'
		);
		change( 'F', 'new' );
		expect( getValues() ).toEqual( { f: 'new' } );
	} );

	it( 'edits a password with choices with a select', async () => {
		const { getValues } = await renderForm( [
			{ id: 'f', type: 'password', label: 'F', choices: CHOICES },
		] );

		expect( screen.getByLabelText( 'F' ).tagName ).toBe( 'SELECT' );
		change( 'F', 'other' );
		expect( getValues() ).toEqual( { f: 'other' } );
	} );

	it( 'shows the rows of a registered type without an edit as a summary', async () => {
		registerFieldType( APP, 'list', { type: 'array' } );

		await renderForm( [ { id: 'f', type: 'list', readOnly: true } ], {
			initial: { f: [ {}, {} ] },
		} );

		expect( screen.getByText( '2 rows' ) ).toBeInTheDocument();
	} );

	it( 'shows the label of a choice in a read-only custom field with a type', async () => {
		registerFieldType( APP, 'typed', { edit: Edit, type: 'text' } );

		await renderForm(
			[
				{
					id: 'f',
					type: 'typed',
					choices: [ { value: 's', label: 'Small' } ],
					readOnly: true,
				},
			],
			{ initial: { f: 's' } }
		);

		expect( screen.getByText( 'Small' ) ).toBeInTheDocument();
	} );

	it( "shows a custom field's value in a panel summary", async () => {
		await renderForm(
			[
				{
					type: 'group',
					label: 'Group',
					layout: 'panel',
					children: [
						{ id: 'f', type: 'shown', label: 'F', unit: 'px' },
					],
				},
			],
			{ initial: { f: 5 } }
		);

		expect( screen.getByText( 'px: 5' ) ).toBeInTheDocument();
		expect( screen.queryByRole( 'textbox' ) ).not.toBeInTheDocument();
	} );

	it( 'replaces a built-in type for one app only', async () => {
		const Replacement = () => createElement( 'p', null, 'Replaced' );
		registerFieldType( 'a', 'text', { edit: Replacement } );
		const sockets = [ { id: 'f', type: 'text', label: 'F' } ];

		const first = await renderForm( sockets, { appId: 'a' } );
		expect( screen.getByText( 'Replaced' ) ).toBeInTheDocument();
		expect( screen.queryByRole( 'textbox' ) ).not.toBeInTheDocument();
		first.unmount();

		await renderForm( sockets, { appId: 'b' } );
		expect( screen.queryByText( 'Replaced' ) ).not.toBeInTheDocument();
		expect(
			screen.getByRole( 'textbox', { name: 'F' } )
		).toBeInTheDocument();
	} );

	it.each( [ false, true ] )(
		'shows the notice for an unknown type in place (read-only: %s)',
		async ( readOnly ) => {
			await renderForm( [
				{ id: 'a', type: 'text', label: 'First' },
				{ id: 'b', type: 'mystery', readOnly },
				{ id: 'c', type: 'text', label: 'Third' },
			] );

			const notice = screen.getByText( /Unknown socket type/ );
			expect( notice ).toHaveTextContent( 'mystery' );
			expect( isBefore( screen.getByText( 'First' ), notice ) ).toBe(
				true
			);
			expect( isBefore( notice, screen.getByText( 'Third' ) ) ).toBe(
				true
			);
		}
	);

	it.each( [ 'edit', 'render' ] )(
		'keeps the rest of the form when a custom field throws in its %s',
		async ( key ) => {
			const Broken = () => {
				throw new Error( 'broken' );
			};
			registerFieldType( APP, 'broken', { edit: Edit, [ key ]: Broken } );

			const { getValues } = await renderForm( [
				{ id: 'b', type: 'broken', readOnly: key === 'render' },
				{ id: 'f', type: 'text', label: 'F' },
			] );

			expect( console ).toHaveErrored();
			expect(
				screen.getByText( /Something went wrong/ )
			).toBeInTheDocument();
			change( 'F', 'still works' );
			expect( getValues() ).toEqual( { f: 'still works' } );
		}
	);

	it.each( [ 'plain', 'text' ] )(
		'keeps focus while the config is rebuilt on every render: %s',
		async ( type ) => {
			const { useStore, getValues } = createMemoryStore();
			const configs = new Set();
			const Form = () => {
				const { compiled, data, onChange, validity } =
					useContext( FormContext );
				return createElement( SocketsForm, {
					compiled,
					// Rebuilt too, as a section layout would.
					entries: [ ...compiled.form.fields ],
					data,
					onChange,
					validity,
				} );
			};
			const Page = () => {
				const sockets = [
					{
						type: 'group',
						label: 'Group',
						children: [ { id: 'f', type, label: 'F' } ],
					},
				];
				configs.add( sockets );
				return createElement(
					FormProvider,
					{ appId: APP, sockets, store: useStore() },
					createElement( Form )
				);
			};
			await renderAsync( createElement( Page ) );
			const input = screen.getByLabelText( 'F' );

			await userEvent.type( input, 'abc' );

			expect( configs.size ).toBeGreaterThan( 3 );
			expect( getValues() ).toEqual( { f: 'abc' } );
			expect( input ).toHaveValue( 'abc' );
			expect( input ).toHaveFocus();
			expect( screen.getByLabelText( 'F' ) ).toBe( input );
		}
	);
} );

describe( 'a custom field with a type', () => {
	const received = {};

	registerFieldType( APP, 'raw', {
		edit: ( { value } ) => {
			received.raw = value;
			return null;
		},
	} );

	const renderTyped = ( type, stored, socket ) => {
		registerFieldType( APP, 'typed', {
			type,
			edit: ( { value, onChange, validity } ) => {
				Object.assign( received, { value, onChange, validity } );
				return null;
			},
		} );
		return renderForm( [ { id: 'f', type: 'typed', ...socket } ], {
			initial: stored === undefined ? {} : { f: stored },
		} );
	};

	it.each( [
		[ 'number', '80', 80 ],
		[ 'number', 'abc', null ],
		[ 'number', undefined, null ],
		[ 'integer', '5', 5 ],
		[ 'boolean', '1', true ],
		[ 'boolean', 'on', true ],
		[ 'boolean', 'true', true ],
		[ 'boolean', '0', false ],
		[ 'boolean', undefined, false ],
		[ 'text', 5, '5' ],
		[ 'text', undefined, '' ],
		[ 'date', '2026-01-02', '2026-01-02' ],
		[ 'array', [ 'a' ], [ 'a' ] ],
		[ 'array', undefined, undefined ],
		[ 'media', 42, 42 ],
	] )(
		'gets the value as a built-in field would: %s, stored %j',
		async ( type, stored, value ) => {
			const { getForm, getValues } = await renderTyped( type, stored );

			expect( received.value ).toEqual( value );
			expect( received.validity ).toBeUndefined();
			expect( getForm().isValid ).toBe( true );
			// Reading does not rewrite what is stored.
			expect( getValues() ).toEqual(
				stored === undefined ? {} : { f: stored }
			);
		}
	);

	it( 'gets the default, read by its type, when nothing is stored', async () => {
		const { getValues } = await renderTyped( 'number', undefined, {
			default: '80',
		} );

		expect( received.value ).toBe( 80 );
		expect( getValues() ).toEqual( {} );
	} );

	it( 'is checked as its type, with its limits', async () => {
		const { getForm } = await renderTyped( 'number', '80', { max: 50 } );

		expect( received.validity ).toHaveProperty( 'max' );
		expect( getForm().isValid ).toBe( false );
	} );

	it( 'gets the stored value as it is without a type', async () => {
		await renderForm( [ { id: 'f', type: 'raw' } ], {
			initial: { f: '80' },
		} );

		expect( received.raw ).toBe( '80' );
	} );
} );

describe( 'page form', () => {
	it( 'shows defaults without writing them', async () => {
		const { getValues } = await renderForm( [
			{ id: 'a', type: 'text', label: 'A', default: 'preset' },
			{ id: 'c', type: 'plain', label: 'C', default: 'custom' },
			{ id: 'b', type: 'text', label: 'B' },
		] );

		expect( screen.getByLabelText( 'A' ) ).toHaveValue( 'preset' );
		expect( screen.getByLabelText( 'C' ) ).toHaveValue( 'custom' );
		expect( getValues() ).toEqual( {} );

		change( 'B', 'x' );
		expect( getValues() ).toEqual( { b: 'x' } );
	} );

	it( 'writes null for an emptied number', async () => {
		const { getValues } = await renderForm(
			[ { id: 'n', type: 'number', label: 'N', default: 7 } ],
			{ initial: { n: 5 } }
		);

		change( 'N', '' );

		expect( getValues() ).toEqual( { n: null } );
		expect( screen.getByLabelText( 'N' ) ).toHaveValue( null );
	} );

	it( 'stores a choice with its type: select', async () => {
		const { getValues } = await renderForm( [
			{ id: 'f', type: 'select', label: 'F', choices: [ 1, 2 ] },
		] );

		change( 'F', '2' );

		expect( getValues() ).toEqual( { f: 2 } );
		expect( screen.getByLabelText( 'F' ) ).toHaveValue( '2' );
	} );

	it( 'stores a choice with its type: radio', async () => {
		const { getValues } = await renderForm( [
			{ id: 'f', type: 'radio', label: 'F', choices: [ 1, 2 ] },
		] );

		fireEvent.click( screen.getByLabelText( '2' ) );

		expect( getValues() ).toEqual( { f: 2 } );
		expect( screen.getByLabelText( '2' ) ).toBeChecked();
	} );

	const YES_NO = [
		{ value: true, label: 'Yes' },
		{ value: false, label: 'No' },
	];

	it.each( [
		[ 'select', {}, true ],
		[ 'select', {}, false ],
		[ 'radio', {}, true ],
		[ 'radio', {}, false ],
		[ 'toggleGroup', {}, true ],
		[ 'toggleGroup', {}, false ],
		[ 'select', { choices: async () => YES_NO }, true ],
	] )(
		'shows a boolean choice that is stored: %s %j, %p',
		async ( type, extra, chosen ) => {
			const socket = {
				id: 'f',
				type,
				label: 'F',
				choices: YES_NO,
				...extra,
			};
			const pick = async ( value ) => {
				const label = value ? 'Yes' : 'No';

				await act( async () =>
					type === 'select'
						? fireEvent.change( screen.getByLabelText( 'F' ), {
								target: { value: String( value ) },
						  } )
						: fireEvent.click( screen.getByLabelText( label ) )
				);
			};
			const getChosen = () =>
				type === 'select'
					? screen.getByLabelText( 'F' ).value
					: String( screen.getByLabelText( 'Yes' ).checked );

			const { getValues, getForm } = await renderForm( [ socket ], {
				initial: { f: chosen },
			} );
			expect( getChosen() ).toBe( String( chosen ) );
			expect( getForm().isValid ).toBe( true );

			await pick( ! chosen );
			expect( getValues() ).toEqual( { f: ! chosen } );
			expect( getChosen() ).toBe( String( ! chosen ) );
		}
	);

	it( 'reads a stored boolean as the default when no choice is one', async () => {
		await renderForm(
			[
				{
					id: 'f',
					type: 'select',
					label: 'F',
					choices: [ 'a', 'b' ],
					default: 'b',
				},
			],
			{ initial: { f: true } }
		);

		expect( screen.getByLabelText( 'F' ) ).toHaveValue( 'b' );
	} );

	it( 'stores a date, a UTC time and a color as DataForms writes them', async () => {
		const { container, getValues } = await renderForm( [
			{ id: 'day', type: 'date', label: 'Day' },
			{ id: 'time', type: 'datetime', label: 'Time' },
			{ id: 'typed', type: 'color', label: 'Typed' },
		] );
		const fill = ( input, value ) =>
			fireEvent.change( input, { target: { value } } );

		fill( container.querySelector( '[type="date"]' ), '2026-03-04' );
		fill(
			container.querySelector( '[type="datetime-local"]' ),
			'2026-03-04T05:06'
		);
		fill( screen.getByLabelText( 'Typed' ), 'Red' );

		expect( getValues() ).toEqual( {
			day: '2026-03-04',
			time: '2026-03-04T05:06:00.000Z',
			typed: 'Red',
		} );
	} );

	it( 'stores a picked color in hexadecimal, with eight digits when it is transparent', async () => {
		const { getValues } = await renderForm(
			[ { id: 'f', type: 'color', label: 'F' } ],
			{ initial: { f: '#112233' } }
		);
		const move = ( name ) =>
			act( async () => {
				fireEvent.keyDown( screen.getByRole( 'slider', { name } ), {
					key: 'ArrowLeft',
					keyCode: 37,
				} );
			} );

		await userEvent.click( screen.getByLabelText( 'Open color picker' ) );
		await move( 'Hue' );
		expect( getValues().f ).toMatch( /^#[0-9a-f]{6}$/ );
		await move( 'Alpha' );
		expect( getValues().f ).toMatch( /^#[0-9a-f]{8}$/ );
	} );

	it( 'reports whether the page is valid', async () => {
		const { getForm } = await renderForm(
			[ { id: 'n', type: 'number', label: 'N', max: 5 } ],
			{ initial: { n: 9 } }
		);
		expect( getForm().isValid ).toBe( false );
		expect( getForm().validity ).toHaveProperty( 'n.custom' );

		change( 'N', '4' );
		expect( getForm().isValid ).toBe( true );
	} );
} );

describe( 'useSocketValue', () => {
	it( 'lets a custom field read and write another field', async () => {
		const Linked = () => {
			const [ other, setOther ] = useSocketValue( 'other' );
			return createElement(
				'button',
				{ onClick: () => setOther( '' ) },
				`Other is ${ other }`
			);
		};
		registerFieldType( APP, 'linked', { edit: Linked } );
		const { getValues } = await renderForm( [
			{ id: 'f', type: 'linked' },
			{ id: 'other', type: 'number', label: 'Other', default: 7 },
		] );

		fireEvent.click( screen.getByText( 'Other is 7' ) );

		// Written as the other field stores it.
		expect( getValues() ).toEqual( { other: null } );
		expect( screen.getByText( 'Other is null' ) ).toBeInTheDocument();
	} );

	it( 'reads and writes a setting that is not a field', async () => {
		const Hidden = () => {
			const [ value, setValue ] = useSocketValue( 'constructor' );
			return createElement(
				'button',
				{ onClick: () => setValue( 'after' ) },
				`Hidden is ${ value }`
			);
		};
		registerFieldType( APP, 'hidden', { edit: Hidden } );
		const { getValues } = await renderForm(
			[ { id: 'f', type: 'hidden' } ],
			{ initial: { constructor: 'before' } }
		);

		fireEvent.click( screen.getByText( 'Hidden is before' ) );

		expect( getValues() ).toEqual( { constructor: 'after' } );
	} );

	it( 'keeps both of two writes in one handler', async () => {
		const Both = ( { onChange } ) => {
			const [ , setOther ] = useSocketValue( 'other' );
			const [ , , fieldStore ] = useSocketValue( 'f' );
			const write = () => {
				setOther( 'one' );
				onChange( 'two' );
				fieldStore.setSettings( { n: '', loose: 3 } );
			};
			return createElement( 'button', { onClick: write }, 'Write' );
		};
		registerFieldType( APP, 'both', { edit: Both } );
		const { getValues } = await renderForm( [
			{ id: 'f', type: 'both' },
			{ id: 'other', type: 'text', label: 'Other' },
			{ id: 'n', type: 'number', label: 'N' },
		] );

		fireEvent.click( screen.getByText( 'Write' ) );

		expect( getValues() ).toEqual( {
			f: 'two',
			other: 'one',
			n: null,
			loose: 3,
		} );
	} );

	it.each( [
		[ 'in the panel', 'Apply', { f: 'own', other: 'sibling' } ],
		[ 'in the panel', 'Cancel', { other: 'old' } ],
		[ 'outside the panel', 'Apply', { f: 'own', other: 'sibling' } ],
		[ 'outside the panel', 'Cancel', { other: 'old' } ],
	] )(
		"writes to a panel modal's draft, another field being %s: %s",
		async ( place, button, stored ) => {
			const Pair = ( { value, onChange } ) => {
				const [ other, setOther ] = useSocketValue( 'other' );
				const write = () => {
					setOther( 'sibling' );
					onChange( 'own' );
				};
				return createElement(
					'button',
					{ onClick: write },
					`Pair ${ other } ${ value }`
				);
			};
			registerFieldType( APP, 'pair', { edit: Pair } );
			const other = { id: 'other', type: 'text', label: 'Other' };
			const isInside = place === 'in the panel';
			const { getValues } = await renderForm(
				[
					{
						type: 'group',
						label: 'Panel',
						layout: { type: 'panel', openAs: 'modal' },
						children: [
							{ id: 'f', type: 'pair' },
							...( isInside ? [ other ] : [] ),
						],
					},
					...( isInside ? [] : [ other ] ),
				],
				{ initial: { other: 'old' } }
			);
			await userEvent.click(
				screen.getByRole( 'button', { name: /Panel/ } )
			);

			fireEvent.click( screen.getByText( /^Pair old/ ) );

			expect( screen.getByText( 'Pair sibling own' ) ).toBeVisible();
			expect( getValues() ).toEqual( { other: 'old' } );
			fireEvent.click( screen.getByRole( 'button', { name: button } ) );
			expect( getValues() ).toEqual( stored );
		}
	);

	it( 'does not throw outside a form', () => {
		let result;
		const Outside = () => {
			result = useSocketValue( 'f' );
			return null;
		};
		render( createElement( Outside ) );

		const [ value, setValue, fieldStore ] = result;
		expect( value ).toBeUndefined();
		expect( fieldStore ).toBeNull();
		expect( () => setValue( 1 ) ).not.toThrow();
	} );
} );

describe( 'the item a custom field writes on', () => {
	// Fields that share one key of the item, as those of a repeater row do.
	const scope = {
		get: ( item ) => item.row,
		set: ( item, patch ) => ( { row: { ...item.row, ...patch } } ),
	};

	const renderRow = async ( { data, latest, given } ) => {
		const onChange = jest.fn();
		const compiled = compileSockets(
			[ { id: 'f', type: 'plain', label: 'F' } ],
			{ appId: APP, scope }
		);
		await renderAsync(
			createElement(
				FormContext.Provider,
				{ value: { compiled, data, getItem: () => latest } },
				createElement( SocketsForm, {
					compiled,
					data: given,
					onChange,
				} )
			)
		);
		change( 'F', 'new' );
		return onChange.mock.lastCall[ 0 ];
	};

	it( 'is the latest one, so a sibling written just before stays', async () => {
		const data = { row: { sibling: 'old' } };

		expect(
			await renderRow( {
				data,
				given: data,
				latest: { row: { sibling: 'just written' } },
			} )
		).toEqual( { row: { sibling: 'just written', f: 'new' } } );
	} );

	it( "is a panel modal's draft when it was given one", async () => {
		expect(
			await renderRow( {
				data: { row: { sibling: 'stored' } },
				given: { row: { sibling: 'draft' } },
				latest: { row: { sibling: 'stored' } },
			} )
		).toEqual( { row: { sibling: 'draft', f: 'new' } } );
	} );
} );

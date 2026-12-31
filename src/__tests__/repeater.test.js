/**
 * External dependencies.
 */
import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * WordPress dependencies.
 */
import { createElement, useContext, useState } from '@wordpress/element';

/**
 * Internal dependencies.
 */
import { FormContext } from '../form/context';
import { FormProvider } from '../form/FormProvider';
import { SocketsForm } from '../form/SocketsForm';
import { useSocketValue } from '../form/useSocketValue';
import { registerFieldType } from '../registry';
import { createMemoryStore } from './helpers/memory-store';
import { renderAsync } from './helpers/render';
import { renderForm } from './helpers/render-form';

const APP = 'test_app';

const text = ( id, extra ) => ( { id, type: 'text', label: id, ...extra } );

const repeater = ( children, extra ) => ( {
	id: 'rows',
	type: 'repeater',
	label: 'Rows',
	children,
	...extra,
} );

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

registerFieldType( APP, 'plain', { edit: Edit } );

const change = ( input, value ) =>
	fireEvent.change( input, { target: { value } } );

const values = ( label ) =>
	screen.getAllByLabelText( label ).map( ( input ) => input.value );

const clickButton = ( name, index = 0 ) =>
	fireEvent.click( screen.getAllByRole( 'button', { name } )[ index ] );

describe( 'repeater', () => {
	it( 'edits one row and leaves the others as they were stored', async () => {
		const first = { a: '1', x: 'keep' };
		const { getValues } = await renderForm(
			[ repeater( [ text( 'a' ), text( 'b', { default: 'shown' } ) ] ) ],
			{ initial: { rows: [ first, { a: '2' } ], other: 'o' } }
		);
		expect( values( 'b' ) ).toEqual( [ 'shown', 'shown' ] );

		change( screen.getAllByLabelText( 'a' )[ 1 ], 'new' );

		expect( getValues() ).toEqual( {
			rows: [ { a: '1', x: 'keep' }, { a: 'new' } ],
			other: 'o',
		} );
		expect( getValues().rows[ 0 ] ).toBe( first );
		expect( values( 'a' ) ).toEqual( [ '1', 'new' ] );
	} );

	it( "adds a row with its children's defaults", async () => {
		const { getValues } = await renderForm( [
			repeater( [
				text( 'a', { default: 'd' } ),
				text( 'none' ),
				{
					type: 'group',
					children: [ { id: 'n', type: 'number', default: '5' } ],
				},
			] ),
		] );
		expect( getValues() ).toEqual( {} );

		clickButton( 'Add row' );

		// A default is stored as its type, as the screen shows it.
		expect( getValues() ).toEqual( { rows: [ { a: 'd', n: 5 } ] } );
		expect( values( 'a' ) ).toEqual( [ 'd' ] );
	} );

	it( 'adds a row for each of two clicks before the next render', async () => {
		const { getValues } = await renderForm( [
			repeater( [ text( 'a' ) ] ),
		] );
		const button = screen.getByRole( 'button', { name: 'Add row' } );

		act( () => {
			button.click();
			button.click();
		} );

		expect( getValues() ).toEqual( { rows: [ {}, {} ] } );
	} );

	it( 'removes the row asked for', async () => {
		const { getValues } = await renderForm(
			[ repeater( [ text( 'a' ) ] ) ],
			{
				initial: { rows: [ { a: '1' }, { a: '2' }, { a: '3' } ] },
			}
		);

		clickButton( 'Remove row', 1 );

		expect( getValues() ).toEqual( { rows: [ { a: '1' }, { a: '3' } ] } );
		expect( values( 'a' ) ).toEqual( [ '1', '3' ] );
		expect(
			screen.getByRole( 'button', { name: 'Add row' } )
		).toHaveFocus();
	} );

	it( 'keeps the state of a custom field with its row when another is removed', async () => {
		const Stateful = ( { value } ) => {
			const [ first ] = useState( value );
			return createElement( 'p', null, `${ first } is ${ value }` );
		};
		registerFieldType( APP, 'stateful', { edit: Stateful } );
		await renderForm( [ repeater( [ { id: 'a', type: 'stateful' } ] ) ], {
			initial: { rows: [ { a: '1' }, { a: '2' }, { a: '3' } ] },
		} );

		clickButton( 'Remove row', 0 );

		expect( screen.getByText( '2 is 2' ) ).toBeInTheDocument();
		expect( screen.getByText( '3 is 3' ) ).toBeInTheDocument();
	} );

	it( 'is named by its label and described by its description', async () => {
		await renderForm( [
			repeater( [ text( 'a' ) ], { description: 'One per link.' } ),
		] );

		expect(
			screen.getByRole( 'group', { name: 'Rows' } )
		).toHaveAccessibleDescription( 'One per link.' );
	} );

	it( 'sits in place inside a group', async () => {
		const { container } = await renderForm(
			[
				{
					type: 'group',
					label: 'Group',
					children: [
						text( 'before' ),
						repeater( [ text( 'inside' ) ] ),
						text( 'after' ),
					],
				},
			],
			{ initial: { rows: [ {} ] } }
		);

		expect( container.textContent ).toMatch(
			/Group.*before.*Rows.*inside.*after/
		);
	} );

	it( 'draws groups and custom fields in a row', async () => {
		const { getValues } = await renderForm(
			[
				repeater( [
					{
						type: 'group',
						label: 'Link',
						layout: 'card',
						children: [
							text( 'a' ),
							{ id: 'c', type: 'plain', label: 'c' },
						],
					},
				] ),
			],
			{ initial: { rows: [ { a: '1', c: '2' }, {} ] } }
		);
		expect( screen.getAllByText( 'Link' ) ).toHaveLength( 2 );

		change( screen.getAllByLabelText( 'a' )[ 0 ], 'x' );
		change( screen.getAllByLabelText( 'c' )[ 1 ], 'y' );

		expect( getValues() ).toEqual( {
			rows: [ { a: 'x', c: '2' }, { c: 'y' } ],
		} );
	} );

	it( 'edits a repeater inside a repeater', async () => {
		const { getValues } = await renderForm(
			[
				repeater( [
					text( 'a' ),
					{
						id: 'inner',
						type: 'repeater',
						label: 'Inner',
						children: [ text( 'b', { default: 'd' } ) ],
					},
				] ),
			],
			{
				initial: {
					rows: [
						{ a: '1', inner: [ { b: '1.1' } ] },
						{ a: '2', inner: [ { b: '2.1' }, { b: '2.2' } ] },
					],
				},
			}
		);

		change( screen.getAllByLabelText( 'b' )[ 2 ], 'new' );
		const second = screen.getAllByRole( 'group', { name: 'Inner' } )[ 1 ];
		fireEvent.click( within( second ).getByText( 'Add row' ) );
		fireEvent.click( within( second ).getAllByText( 'Remove row' )[ 0 ] );

		expect( getValues() ).toEqual( {
			rows: [
				{ a: '1', inner: [ { b: '1.1' } ] },
				{ a: '2', inner: [ { b: 'new' }, { b: 'd' } ] },
			],
		} );
	} );

	it( 'scopes useSocketValue to the row, then to the page', async () => {
		const Reader = () => {
			const [ sibling ] = useSocketValue( 'a' );
			const [ page, setPage ] = useSocketValue( 'page' );
			return createElement(
				'button',
				{ onClick: () => setPage( 'written' ) },
				`${ sibling } on ${ page }`
			);
		};
		registerFieldType( APP, 'reader', { edit: Reader } );
		const { getValues } = await renderForm(
			[
				text( 'a' ),
				text( 'page', { default: 'preset' } ),
				repeater( [ text( 'a' ), { id: 'c', type: 'reader' } ] ),
			],
			{ initial: { a: 'top', rows: [ { a: '1' }, { a: '2' } ] } }
		);
		expect( screen.getByText( '1 on preset' ) ).toBeInTheDocument();

		fireEvent.click( screen.getByText( '2 on preset' ) );

		expect( getValues() ).toEqual( {
			a: 'top',
			page: 'written',
			rows: [ { a: '1' }, { a: '2' } ],
		} );
		expect( screen.getByText( '1 on written' ) ).toBeInTheDocument();
	} );

	it.each( [
		[
			'to two siblings',
			( { setA, setB } ) => {
				setA( 'one' );
				setB( 'two' );
			},
			{ a: 'one', b: 'two' },
		],
		[
			'to a sibling, then to itself',
			( { setA, onChange } ) => {
				setA( 'one' );
				onChange( 'two' );
			},
			{ a: 'one', c: 'two' },
		],
		[
			'to itself, then to a sibling',
			( { setA, onChange } ) => {
				onChange( 'two' );
				setA( 'one' );
			},
			{ a: 'one', c: 'two' },
		],
	] )(
		'keeps both of two writes in one handler: %s',
		async ( name, write, written ) => {
			const Both = ( { onChange } ) => {
				const [ , setA ] = useSocketValue( 'a' );
				const [ , setB ] = useSocketValue( 'b' );
				return createElement(
					'button',
					{ onClick: () => write( { setA, setB, onChange } ) },
					'Write'
				);
			};
			registerFieldType( APP, 'both', { edit: Both } );
			const { getValues } = await renderForm(
				[
					repeater( [
						text( 'a' ),
						text( 'b' ),
						{ id: 'c', type: 'both' },
					] ),
				],
				{ initial: { rows: [ { x: 'keep' }, { x: 'keep' } ] } }
			);

			fireEvent.click( screen.getAllByText( 'Write' )[ 1 ] );

			expect( getValues() ).toEqual( {
				rows: [ { x: 'keep' }, { x: 'keep', ...written } ],
			} );
		}
	);

	it.each( [ 'plain', 'text' ] )(
		'keeps focus while typing in a row when the config is rebuilt on every render: %s',
		async ( type ) => {
			const { useStore, getValues } = createMemoryStore( {
				rows: [ {}, {} ],
			} );
			const configs = new Set();
			const Form = () =>
				createElement( SocketsForm, useContext( FormContext ) );
			const Page = () => {
				const sockets = [
					repeater( [ { id: 'f', type, label: 'F' } ] ),
				];
				configs.add( sockets );
				return createElement(
					FormProvider,
					{ appId: APP, sockets, store: useStore() },
					createElement( Form )
				);
			};
			await renderAsync( createElement( Page ) );
			const input = screen.getAllByLabelText( 'F' )[ 1 ];

			await userEvent.type( input, 'abc' );

			expect( configs.size ).toBeGreaterThan( 3 );
			expect( getValues() ).toEqual( { rows: [ {}, { f: 'abc' } ] } );
			expect( input ).toHaveFocus();
			expect( screen.getAllByLabelText( 'F' )[ 1 ] ).toBe( input );
		}
	);

	it( 'shows the default for a value that is not a list', async () => {
		const { getValues } = await renderForm(
			[
				repeater( [ text( 'a' ) ], {
					default: [ { a: 'x' }, { a: 'y' } ],
				} ),
			],
			{ initial: { rows: 'broken' } }
		);
		expect( values( 'a' ) ).toEqual( [ 'x', 'y' ] );
		expect( getValues() ).toEqual( { rows: 'broken' } );

		change( screen.getAllByLabelText( 'a' )[ 1 ], 'new' );

		expect( getValues() ).toEqual( { rows: [ { a: 'x' }, { a: 'new' } ] } );
	} );

	it( 'reads a list with gaps in its keys, as PHP sends it', async () => {
		const { getValues } = await renderForm(
			[ repeater( [ text( 'a' ) ] ) ],
			{
				initial: { rows: { 0: { a: '1' }, 2: { a: '3' } } },
			}
		);

		change( screen.getAllByLabelText( 'a' )[ 1 ], 'new' );

		expect( getValues() ).toEqual( { rows: [ { a: '1' }, { a: 'new' } ] } );
	} );

	it( 'draws an entry that is not a row as an empty row, and replaces only that one', async () => {
		const { getValues, getForm } = await renderForm(
			[ repeater( [ text( 'a', { default: 'd' } ) ] ) ],
			{ initial: { rows: [ 'abc', 5, null, [], { a: '1' } ] } }
		);
		expect( values( 'a' ) ).toEqual( [ 'd', 'd', 'd', 'd', '1' ] );
		expect( getForm().isValid ).toBe( true );

		change( screen.getAllByLabelText( 'a' )[ 0 ], 'new' );
		expect( getValues().rows ).toEqual( [
			{ a: 'new' },
			5,
			null,
			[],
			{ a: '1' },
		] );

		change( screen.getAllByLabelText( 'a' )[ 3 ], 'new' );
		clickButton( 'Remove row', 2 );
		expect( getValues().rows ).toEqual( [
			{ a: 'new' },
			5,
			{ a: 'new' },
			{ a: '1' },
		] );
	} );

	it.each( [
		[ 'one row', [ {} ], '1 row' ],
		[ 'rows', [ {}, {} ], '2 rows' ],
		[ 'entries that are not rows', [ 'a', 'b' ], '2 rows' ],
		[ 'nothing', [], '' ],
	] )(
		'shows only the number of rows when read-only: %s',
		async ( ...args ) => {
			const [ , rows, shown ] = args;
			const { container } = await renderForm(
				[ repeater( [ text( 'a' ) ], { readOnly: true } ) ],
				{ initial: { rows } }
			);

			expect( container.textContent ).toBe( `Rows${ shown }` );
		}
	);

	it( 'keeps a password in a row out of the document when read-only', async () => {
		await renderForm(
			[
				repeater( [ { id: 'key', type: 'password' } ], {
					readOnly: true,
				} ),
			],
			{ initial: { rows: [ { key: 's3cret' }, { key: 's3cret' } ] } }
		);

		expect( screen.getByText( '2 rows' ) ).toBeInTheDocument();
		expect( document.body.innerHTML ).not.toContain( 's3cret' );
	} );

	it( 'keeps every edit made in a panel modal until it is applied', async () => {
		const { getValues } = await renderForm(
			[
				{
					type: 'group',
					label: 'Panel',
					layout: { type: 'panel', openAs: 'modal' },
					children: [
						repeater( [
							text( 'a' ),
							{ id: 'c', type: 'plain', label: 'c' },
						] ),
					],
				},
			],
			{ initial: { rows: [ { a: '1' }, { a: '2' } ] } }
		);
		await userEvent.click(
			screen.getByRole( 'button', { name: /Panel/ } )
		);

		change( screen.getAllByLabelText( 'a' )[ 0 ], 'x' );
		change( screen.getAllByLabelText( 'c' )[ 0 ], 'y' );
		clickButton( 'Remove row', 1 );
		clickButton( 'Add row' );
		expect( getValues().rows ).toEqual( [ { a: '1' }, { a: '2' } ] );

		await userEvent.click(
			screen.getByRole( 'button', { name: 'Apply' } )
		);
		expect( getValues().rows ).toEqual( [ { a: 'x', c: 'y' }, {} ] );
	} );
} );

describe( 'repeater in a panel modal', () => {
	// Writes a sibling, then itself, in one handler.
	const Pair = ( { value, onChange } ) => {
		const [ sibling, setSibling ] = useSocketValue( 'a' );
		const write = () => {
			setSibling( 'sibling' );
			onChange( 'own' );
		};
		return createElement(
			'button',
			{ onClick: write },
			`Pair ${ sibling } ${ value }`
		);
	};
	registerFieldType( APP, 'pair', { edit: Pair } );

	const pair = [ text( 'a' ), { id: 'c', type: 'pair' } ];
	const written = { a: 'sibling', c: 'own' };

	const openModal = async ( children, rows, others = [] ) => {
		const result = await renderForm(
			[
				...others,
				{
					type: 'group',
					label: 'Panel',
					layout: { type: 'panel', openAs: 'modal' },
					children: [ repeater( children ) ],
				},
			],
			{ initial: { rows } }
		);
		await userEvent.click(
			screen.getByRole( 'button', { name: /Panel/ } )
		);
		return result;
	};
	const clickPair = ( index = 0 ) =>
		fireEvent.click( screen.getAllByText( /^Pair/ )[ index ] );

	it( 'keeps both of two writes in one handler once applied', async () => {
		const rows = [ { a: '1', x: 'keep' }, { a: '2' } ];
		const { getValues } = await openModal( pair, rows );

		clickPair();

		expect( screen.getByText( 'Pair sibling own' ) ).toBeInTheDocument();
		expect( getValues() ).toEqual( { rows } );
		clickButton( 'Apply' );
		expect( getValues() ).toEqual( {
			rows: [ { x: 'keep', ...written }, { a: '2' } ],
		} );
	} );

	it( 'stores neither write when cancelled', async () => {
		const rows = [ { a: '1' } ];
		const { getValues } = await openModal( pair, rows );

		clickPair();
		clickButton( 'Cancel' );

		expect( getValues() ).toEqual( { rows } );
	} );

	it( 'keeps both writes in a row added in the modal', async () => {
		const { getValues } = await openModal( pair, [ { a: '1' } ] );

		clickButton( 'Add row' );
		clickPair( 1 );

		expect( getValues() ).toEqual( { rows: [ { a: '1' } ] } );
		clickButton( 'Apply' );
		expect( getValues() ).toEqual( { rows: [ { a: '1' }, written ] } );
	} );

	it( 'keeps a row added and then edited in the modal', async () => {
		const { getValues } = await openModal(
			[ text( 'a' ) ],
			[ { a: '1' } ]
		);

		clickButton( 'Add row' );
		change( screen.getAllByLabelText( 'a' )[ 1 ], 'new' );
		clickButton( 'Apply' );

		expect( getValues() ).toEqual( { rows: [ { a: '1' }, { a: 'new' } ] } );
	} );

	it( 'adds a row for each of two clicks before the next render', async () => {
		const { getValues } = await openModal( [ text( 'a' ) ], [] );
		const button = screen.getByRole( 'button', { name: 'Add row' } );

		act( () => {
			button.click();
			button.click();
		} );
		clickButton( 'Apply' );

		expect( getValues() ).toEqual( { rows: [ {}, {} ] } );
	} );

	it( 'keeps both writes in a repeater inside a repeater', async () => {
		const rows = [ { t: '1' }, { t: '2', inner: [ { a: '2.1' } ] } ];
		const { getValues } = await openModal(
			[
				text( 't' ),
				{
					id: 'inner',
					type: 'repeater',
					label: 'Inner',
					children: pair,
				},
			],
			rows
		);
		const second = screen.getAllByRole( 'group', { name: 'Inner' } )[ 1 ];

		fireEvent.click( within( second ).getByText( 'Add row' ) );
		clickPair( 1 );

		expect( getValues() ).toEqual( { rows } );
		clickButton( 'Apply' );
		expect( getValues() ).toEqual( {
			rows: [ { t: '1' }, { t: '2', inner: [ { a: '2.1' }, written ] } ],
		} );
	} );

	it( 'still writes a field of the page to the store', async () => {
		const Outward = () => {
			const [ , setPage ] = useSocketValue( 'page' );
			return createElement(
				'button',
				{ onClick: () => setPage( 'written' ) },
				'Outward'
			);
		};
		registerFieldType( APP, 'outward', { edit: Outward } );
		const { getValues } = await openModal(
			[ { id: 'c', type: 'outward' } ],
			[ {} ],
			[ text( 'page' ) ]
		);

		fireEvent.click( screen.getByText( 'Outward' ) );

		expect( getValues() ).toEqual( { page: 'written', rows: [ {} ] } );
	} );

	const renderPanelInRow = async ( rows ) => {
		const result = await renderForm(
			[
				repeater( [
					{
						type: 'group',
						label: 'Panel',
						layout: { type: 'panel', openAs: 'modal' },
						children: pair,
					},
				] ),
			],
			{ initial: { rows } }
		);
		await userEvent.click(
			screen.getAllByRole( 'button', { name: /Panel/ } )[ 1 ]
		);
		return result;
	};

	it.each( [
		[ 'Apply', { x: 'keep', ...written } ],
		[ 'Cancel', { x: 'keep', a: '2' } ],
	] )(
		'keeps two writes of a modal inside a row in its draft: %s',
		async ( button, second ) => {
			const rows = [ { a: '1', x: 'keep' }, { a: '2', x: 'keep' }, {} ];
			const { getValues } = await renderPanelInRow( rows );

			clickPair();

			expect(
				screen.getByText( 'Pair sibling own' )
			).toBeInTheDocument();
			expect( getValues() ).toEqual( { rows } );
			clickButton( button );
			expect( getValues() ).toEqual( {
				rows: [ rows[ 0 ], second, rows[ 2 ] ],
			} );
		}
	);

	it( 'writes a field of the page to the store from a modal inside a row', async () => {
		const Outward = () => {
			const [ , setPage ] = useSocketValue( 'page' );
			return createElement(
				'button',
				{ onClick: () => setPage( 'written' ) },
				'Outward'
			);
		};
		registerFieldType( APP, 'outward', { edit: Outward } );
		const { getValues } = await renderForm(
			[
				text( 'page' ),
				repeater( [
					{
						type: 'group',
						label: 'Panel',
						layout: { type: 'panel', openAs: 'modal' },
						children: [ { id: 'c', type: 'outward' } ],
					},
				] ),
			],
			{ initial: { rows: [ {} ] } }
		);
		await userEvent.click(
			screen.getByRole( 'button', { name: /Panel/ } )
		);

		fireEvent.click( screen.getByText( 'Outward' ) );

		expect( getValues() ).toEqual( { page: 'written', rows: [ {} ] } );
	} );
} );

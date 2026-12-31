/**
 * External dependencies.
 */
import { fireEvent, screen } from '@testing-library/react';

/**
 * WordPress dependencies.
 */
import { DataForm } from '@wordpress/dataviews';
import { createElement } from '@wordpress/element';

/**
 * Internal dependencies.
 */
import { compileSockets } from '../form/compile';
import { CustomEdit, CustomRender } from '../form/CustomField';
import { RepeaterEdit, RepeaterRender } from '../form/Repeater';
import { UnknownField } from '../form/UnknownField';
import { registerFieldType } from '../registry';
import { renderAsync } from './helpers/render';

const Component = () => null;

const compile = ( sockets, appId = 'compile' ) =>
	compileSockets( sockets, { appId } );

const compileField = ( socket, appId ) =>
	compile( [ { id: 'f', ...socket } ], appId ).fields[ 0 ];

const ids = ( compiled ) => compiled.fields.map( ( field ) => field.id );

const values = ( field ) => field.elements.map( ( { value } ) => value );

// Warnings are given once per app, so each test that expects one uses an app
// id of its own.
const expectWarnings = ( ...messages ) => {
	expect( console ).toHaveWarned();
	// eslint-disable-next-line no-console
	expect( console.warn.mock.calls ).toEqual(
		messages.map( ( message ) => [ expect.stringContaining( message ) ] )
	);
};

describe( 'compileSockets: fields', () => {
	it.each( [
		[ 'text', 'text', undefined ],
		[ 'textarea', 'text', 'textarea' ],
		[ 'number', 'number', undefined ],
		[ 'integer', 'integer', undefined ],
		[ 'checkbox', 'boolean', undefined ],
		[ 'boolean', 'boolean', undefined ],
		[ 'toggle', 'boolean', 'toggle' ],
		[ 'select', 'text', undefined ],
		[ 'radio', 'text', 'radio' ],
		[ 'toggleGroup', 'text', 'toggleGroup' ],
		[ 'email', 'email', undefined ],
		[ 'url', 'url', undefined ],
		[ 'color', 'color', undefined ],
		[ 'date', 'date', undefined ],
		[ 'datetime', 'datetime', undefined ],
	] )( 'compiles every built-in type: %s', ( type, dataType, Edit ) => {
		const field = compileField( { type } );

		expect( field.type ).toBe( dataType );
		expect( field.Edit ).toBe( Edit );
		expect( field.render ).toBeUndefined();
	} );

	it( "draws a password without DataForms' own render", () => {
		const field = compileField( { type: 'password' } );

		expect( field.type ).toBe( 'password' );
		expect( field.Edit ).toBeUndefined();
		expect( field.render ).toBe( CustomRender );
	} );

	it( 'compiles a repeater', () => {
		const field = compileField( { type: 'repeater', children: [] } );

		expect( field.type ).toBeUndefined();
		expect( field.Edit ).toBe( RepeaterEdit );
		expect( field.render ).toBe( RepeaterRender );
		expect( field.getValue( { item: {} } ) ).toEqual( [] );
	} );

	it( 'passes on the texts', () => {
		expect(
			compileField( {
				type: 'text',
				label: 'Name',
				description: 'Yours',
				help: 'Unused',
				placeholder: 'Ada',
			} )
		).toMatchObject( {
			label: 'Name',
			description: 'Yours',
			placeholder: 'Ada',
			readOnly: false,
		} );
		expect( compileField( { type: 'text', help: 'Yours' } ) ).toMatchObject(
			{ label: 'f', description: 'Yours' }
		);
	} );

	it( 'reads raw data and writes raw data', () => {
		const text = compileField( { type: 'text', default: 'x' } );
		const number = compileField( { type: 'number' } );

		expect( text.getValue( { item: {} } ) ).toBe( 'x' );
		expect( number.getValue( { item: { f: '5' } } ) ).toBe( 5 );
		expect( number.setValue( { item: {}, value: undefined } ) ).toEqual( {
			f: null,
		} );
	} );

	it( 'handles an id with a dot', () => {
		const field = compileField( { id: 'a.b', type: 'text' } );

		expect( field.getValue( { item: { 'a.b': 'x' } } ) ).toBe( 'x' );
		expect( field.setValue( { item: {}, value: 'x' } ) ).toEqual( {
			'a.b': 'x',
		} );
	} );

	it( 'reads and writes through the scope it is given', () => {
		const scope = {
			get: ( item ) => item.row,
			set: ( item, patch ) => ( { row: { ...item.row, ...patch } } ),
		};
		const compiled = compileSockets( [ { id: 'f', type: 'text' } ], {
			appId: 'compile',
			scope,
		} );
		const [ field ] = compiled.fields;
		const item = { row: { f: 'x', g: 'y' } };

		expect( compiled.scope ).toBe( scope );
		expect( field.getValue( { item } ) ).toBe( 'x' );
		expect( field.setValue( { item, value: 'z' } ) ).toEqual( {
			row: { f: 'z', g: 'y' },
		} );
	} );
} );

describe( 'compileSockets: choices', () => {
	it.each( [
		[ 'select', undefined ],
		[ 'text', undefined ],
		[ 'number', undefined ],
		[ 'integer', undefined ],
		[ 'radio', 'select' ],
		[ 'radio', 'adaptiveSelect' ],
		[ 'radio', 'combobox' ],
	] )(
		'puts an empty option first where DataForms draws a select: %s, control %s',
		( type, control ) => {
			const field = compileField( { type, control, choices: [ 1, 2 ] } );

			expect( field.elements ).toHaveLength( 3 );
			expect( field.elements[ 0 ] ).toEqual( { value: '', label: '—' } );
		}
	);

	it.each( [
		[ 'radio', undefined ],
		[ 'toggleGroup', undefined ],
		[ 'select', 'radio' ],
	] )( 'adds no empty option to a %s, control %s', ( type, control ) => {
		const field = compileField( { type, control, choices: [ 1, 2 ] } );

		expect( values( field ) ).toEqual( [ 1, 2 ] );
	} );

	it( 'keeps an empty choice of the select itself', () => {
		const choices = [ 'a', { value: '', label: 'None' } ];

		expect( values( compileField( { type: 'select', choices } ) ) ).toEqual(
			[ 'a', '' ]
		);
	} );

	it( 'accepts an empty choice and rejects an unlisted one', () => {
		const field = compileField( { type: 'radio', choices: [ 'a', 2 ] } );
		const check = ( f ) => field.isValid.custom( { f }, field );

		expect( field.isValid.elements ).toBe( false );
		expect( check( '' ) ).toBeNull();
		expect( check( 'a' ) ).toBeNull();
		expect( check( '2' ) ).toBeNull();
		expect( check( 'x' ) ).toBe( 'Choose one of the listed options.' );
	} );

	it.each( [
		[ 'text', [ 1, 2 ], '1', '1' ],
		[ 'number', [ '5' ], '5.0', 5 ],
	] )(
		'shows a stored value of a %s field as one of its elements',
		( type, choices, stored, shown ) => {
			const field = compileField( { type, choices } );
			const item = { f: stored };

			expect( field.getValue( { item } ) ).toBe( shown );
			expect( values( field ) ).toContain( shown );
			expect( field.isValid.custom( item, field ) ).toBeNull();
			expect(
				field.setValue( { item, value: String( shown ) } )
			).toEqual( { f: shown } );
		}
	);

	it( 'writes the type of the choice a select matches', () => {
		const field = compileField( { type: 'select', choices: [ 1, 2 ] } );

		expect( field.setValue( { item: {}, value: '2' } ) ).toEqual( {
			f: 2,
		} );
	} );

	it( 'writes a cleared number with choices as null', () => {
		const field = compileField( { type: 'number', choices: [ 1, 2 ] } );
		const patch = field.setValue( { item: {}, value: '' } );

		expect( patch ).toEqual( { f: null } );
		expect( field.getValue( { item: patch } ) ).toBe( '' );
	} );

	it( 'fetches choices given as a function and does not check them', async () => {
		const choices = async () => [ 1, 2 ];
		const field = compileField( { type: 'select', choices } );

		expect( field.elements ).toBeUndefined();
		expect( field.isValid.custom ).toBeUndefined();
		expect( compileField( { type: 'select', choices } ).getElements ).toBe(
			field.getElements
		);

		await field.getElements();

		// The choices are known now, though the field was compiled before.
		expect( field.getValue( { item: { f: '2' } } ) ).toBe( 2 );
	} );

	it( 'puts an empty option first in choices given as a function', async () => {
		const list = ( choices, socket ) =>
			compileField( {
				type: 'select',
				choices: async () => choices,
				...socket,
			} ).getElements();
		const pick = ( elements ) => elements.map( ( { value } ) => value );

		await expect( list( [ 1, 2 ] ) ).resolves.toEqual( [
			{ value: '', label: '—' },
			{ value: 1, label: '1' },
			{ value: 2, label: '2' },
		] );
		expect( pick( await list( [ 'a', '' ] ) ) ).toEqual( [ 'a', '' ] );
		expect( pick( await list( [ 1 ], { type: 'radio' } ) ) ).toEqual( [
			1,
		] );
		expect( pick( await list( [ 1 ], { type: 'toggleGroup' } ) ) ).toEqual(
			[ 1 ]
		);
	} );

	it( 'keeps the empty option apart when two fields share a function', async () => {
		const choices = async () => [ 1 ];
		const select = compileField( { type: 'select', choices } );
		const radio = compileField( { type: 'radio', choices } );

		await expect( select.getElements() ).resolves.toHaveLength( 2 );
		await expect( radio.getElements() ).resolves.toHaveLength( 1 );
	} );

	it.each( [
		[ true, false ],
		[ 1, 0 ],
		[ '1', '0' ],
	] )(
		'draws a checkbox with a radio control and choices %p and %p',
		async ( yes, no ) => {
			const onChange = jest.fn();
			const { fields, form } = compile( [
				{
					id: 'f',
					type: 'checkbox',
					control: 'radio',
					choices: [
						{ value: yes, label: 'Yes' },
						{ value: no, label: 'No' },
					],
				},
			] );
			const data = { f: true };

			expect( values( fields[ 0 ] ) ).toEqual( [ true, false ] );
			expect( fields[ 0 ].getValue( { item: data } ) ).toBe( true );

			await renderAsync(
				createElement( DataForm, { data, fields, form, onChange } )
			);

			expect( screen.getByLabelText( 'Yes' ) ).toBeChecked();
			expect( screen.getByLabelText( 'No' ) ).not.toBeChecked();

			fireEvent.click( screen.getByLabelText( 'No' ) );

			expect( onChange ).toHaveBeenCalledWith( { f: false } );
		}
	);
} );

describe( 'compileSockets: limits', () => {
	it( 'checks the limits of a number itself', () => {
		const { isValid } = compileField( {
			type: 'number',
			min: '1',
			max: 9.5,
		} );

		// On the input they would make the control change the value.
		expect( isValid ).toEqual( {
			elements: false,
			custom: expect.any( Function ),
		} );
		expect( isValid.custom( { f: 0.5 } ) ).toBe(
			'Value is below the minimum.'
		);
		expect( isValid.custom( { f: 9.51 } ) ).toBe(
			'Value is above the maximum.'
		);
		expect( isValid.custom( { f: 9.5 } ) ).toBeNull();
		expect( isValid.custom( { f: null } ) ).toBeNull();
	} );

	it( 'passes on the limits of a number to a component of the app', () => {
		registerFieldType( 'limits', 'own', {
			edit: Component,
			type: 'number',
		} );

		expect(
			compileField( { type: 'own', min: '1', max: 9.5 }, 'limits' )
				.isValid
		).toEqual( { elements: false, min: 1, max: 9.5 } );
	} );

	it( 'passes on a longest text as a number', () => {
		expect(
			compileField( { type: 'text', maxLength: '20' } ).isValid
		).toEqual( {
			elements: false,
			maxLength: 20,
			custom: expect.any( Function ),
		} );
	} );

	it( 'keeps the limits of a date as strings', () => {
		expect(
			compileField( { type: 'date', min: '2026-01-01' } ).isValid
		).toEqual( {
			elements: false,
			min: '2026-01-01',
			custom: expect.any( Function ),
		} );
	} );

	it( 'sets no limit for an empty one', () => {
		const { isValid } = compileField( {
			type: 'number',
			min: '',
			max: null,
		} );

		expect( isValid.custom( { f: -1 } ) ).toBeNull();
		expect( isValid.custom( { f: 1 } ) ).toBeNull();
	} );

	it.each( [
		{ type: 'number', max: 5 },
		{ type: 'text', maxLength: 2 },
		{ type: 'radio', choices: [ 'a' ] },
	] )( 'never blocks on a read-only field: $type', ( socket ) => {
		const { isValid, readOnly } = compileField( {
			...socket,
			readOnly: true,
		} );

		expect( readOnly ).toBe( true );
		expect( isValid ).toEqual( {
			elements: false,
			custom: expect.any( Function ),
		} );
		expect( isValid.custom( { f: 'x' } ) ).toBeNull();
	} );

	it.each( [
		[ 0.1, 1 ],
		[ 0.01, 2 ],
		[ '0.01', 2 ],
		[ 0.125, 3 ],
		[ 1e-7, 7 ],
		[ 1.5e-7, 8 ],
	] )( 'turns step into decimals: %p', ( step, decimals ) => {
		expect( compileField( { type: 'number', step } ).format ).toEqual( {
			decimals,
		} );
	} );

	it.each( [ undefined, 'any', 0, 1, 5, 10, 0.5, 0.25 ] )(
		"leaves DataForms' decimals for a step of %p",
		( step ) => {
			expect(
				compileField( { type: 'number', step } ).format
			).toBeUndefined();
		}
	);
} );

describe( 'compileSockets: registered types', () => {
	it( 'draws a custom field with its own components', () => {
		registerFieldType( 'custom', 'bare', { edit: Component } );
		registerFieldType( 'custom', 'typed', {
			edit: Component,
			type: 'number',
		} );
		registerFieldType( 'custom', 'rendered', {
			edit: Component,
			render: Component,
			type: 'number',
		} );

		const pick = ( type ) => {
			const field = compileField( { type }, 'custom' );
			return [ field.type, field.Edit, field.render ];
		};

		expect( pick( 'bare' ) ).toEqual( [
			undefined,
			CustomEdit,
			CustomRender,
		] );
		expect( pick( 'typed' ) ).toEqual( [
			'number',
			CustomEdit,
			CustomRender,
		] );
		expect( pick( 'rendered' ) ).toEqual( [
			'number',
			CustomEdit,
			CustomRender,
		] );
	} );

	it( 'uses the render of a type drawn by a built-in control', () => {
		registerFieldType( 'render', 'x', {
			control: 'textarea',
			render: Component,
		} );

		expect( compileField( { type: 'x' }, 'render' ) ).toMatchObject( {
			type: 'text',
			Edit: 'textarea',
			render: CustomRender,
		} );
	} );

	it( 'keeps the same Edit across compiles', () => {
		registerFieldType( 'same', 'x', { edit: Component } );

		expect( compileField( { type: 'x' }, 'same' ).Edit ).toBe(
			compileField( { type: 'x' }, 'same' ).Edit
		);
	} );

	it( 'leaves a registration without edit to DataForms', () => {
		registerFieldType( 'noedit', 'list', { type: 'array' } );
		registerFieldType( 'noedit', 'image', { type: 'media' } );

		const list = compileField( { type: 'list' }, 'noedit' );

		expect( list.type ).toBe( 'array' );
		expect( list.Edit ).toBeUndefined();
		// A list or object is summarised, whatever the type.
		expect( list.render ).toBe( CustomRender );
		expect( compileField( { type: 'image' }, 'noedit' ).Edit ).toBe(
			UnknownField
		);
	} );

	it( 'shows a type nobody registered as unknown', () => {
		const compiled = compile( [ { id: 'f', type: 'nope', max: 1 } ] );
		const [ field ] = compiled.fields;

		expect( field.type ).toBeUndefined();
		expect( field.Edit ).toBe( UnknownField );
		expect( field.render ).toBe( UnknownField );
		expect( field.isValid ).toEqual( {
			elements: false,
			custom: expect.any( Function ),
		} );
		expect( compiled.byId.f.definition ).toBeNull();
	} );

	it( 'ignores an unknown control', () => {
		expect(
			compileField( { type: 'textarea', control: 'nope' }, 'control' )
				.Edit
		).toBe( 'textarea' );
		expectWarnings( 'control "nope"' );
	} );

	it( 'ignores an unknown control of a registration', () => {
		registerFieldType( 'badcontrol', 'x', { control: 'nope' } );
		registerFieldType( 'badcontrol', 'image', {
			type: 'media',
			control: 'nope',
		} );

		const field = compileField( { type: 'x' }, 'badcontrol' );

		expect( field.type ).toBe( 'text' );
		expect( field.Edit ).toBeUndefined();
		expect( compileField( { type: 'image' }, 'badcontrol' ).Edit ).toBe(
			UnknownField
		);
		expectWarnings( 'control "nope"' );
	} );

	it( 'gives an unknown control the empty option of no control', () => {
		const field = compileField(
			{ type: 'select', control: 'nope', choices: [ 1 ] },
			'controlempty'
		);

		expect( values( field ) ).toEqual( [ '', 1 ] );
		expectWarnings( 'control "nope"' );
	} );
} );

describe( 'compileSockets: tree', () => {
	it( 'flattens nested groups into fields and keeps them in the form', () => {
		const sockets = [
			{ id: 'a', type: 'text' },
			{
				id: 'card',
				type: 'group',
				label: 'Card',
				description: 'About',
				layout: 'card',
				children: [
					{ id: 'b', type: 'number' },
					{
						id: 'row',
						type: 'group',
						label: 'Row',
						layout: 'row',
						children: [ { id: 'c', type: 'text' } ],
					},
				],
			},
		];
		const compiled = compile( sockets );

		expect( ids( compiled ) ).toEqual( [ 'a', 'b', 'c' ] );
		expect( compiled.form ).toEqual( {
			layout: { type: 'regular', labelPosition: 'top' },
			fields: [
				'a',
				{
					id: 'card',
					label: 'Card',
					description: 'About',
					layout: { type: 'card' },
					children: [
						'b',
						{
							id: 'row',
							label: 'Row',
							layout: { type: 'row' },
							children: [ 'c' ],
						},
					],
				},
			],
		} );
		expect( compiled.topLevel ).toEqual( [
			{ socket: sockets[ 0 ], entry: 'a' },
			{ socket: sockets[ 1 ], entry: compiled.form.fields[ 1 ] },
		] );
		expect( compiled.byId.b ).toEqual( {
			socket: sockets[ 1 ].children[ 0 ],
			definition: expect.objectContaining( { kind: 'number' } ),
			field: compiled.fields[ 1 ],
		} );
	} );

	it( 'passes a layout object through as given', () => {
		const layout = { type: 'panel', openAs: 'modal' };
		const { form } = compile( [
			{ type: 'group', layout, children: [ { id: 'a', type: 'text' } ] },
		] );

		expect( form.fields[ 0 ].layout ).toBe( layout );
	} );

	it( 'treats children without a type as a group', () => {
		const { form } = compile( [
			{
				id: 'g',
				help: 'About',
				children: [ { id: 'a', type: 'text' } ],
			},
		] );

		expect( form.fields ).toEqual( [
			{
				id: 'g',
				description: 'About',
				layout: { type: 'regular' },
				children: [ 'a' ],
			},
		] );
	} );

	it( 'draws a group as a field when a plugin registered the name', () => {
		registerFieldType( 'owngroup', 'group', { edit: Component } );

		const compiled = compile(
			[
				{
					id: 'g',
					type: 'group',
					grid: 2,
					children: [ { id: 'a', type: 'text' } ],
				},
			],
			'owngroup'
		);

		expect( compiled.form.fields ).toEqual( [ 'g' ] );
		expect( compiled.fields[ 0 ].Edit ).toBe( CustomEdit );
	} );

	it( 'names groups without an id', () => {
		const group = ( id, ...children ) => ( {
			id,
			type: 'group',
			children,
		} );
		const text = ( id ) => ( { id, type: 'text' } );
		const { form } = compile( [
			group( undefined, text( 'a' ), group( undefined, text( 'b' ) ) ),
			group( 'g', text( 'c' ) ),
			group( 'g', text( 'd' ) ),
		] );

		expect( form.fields.map( ( { id } ) => id ) ).toEqual( [
			'group-1',
			'g',
			'group-3',
		] );
		expect( form.fields[ 0 ].children[ 1 ].id ).toBe( 'group-2' );
	} );

	it( 'gives a group no id that a field or another group has', () => {
		const { form } = compile( [
			{ type: 'group', children: [ { id: 'group-1', type: 'text' } ] },
			{
				id: 'a',
				type: 'group',
				children: [ { id: 'a', type: 'text' } ],
			},
			{
				id: 'group-2',
				type: 'group',
				children: [ { id: 'b', type: 'text' } ],
			},
		] );

		expect( form.fields.map( ( { id } ) => id ) ).toEqual( [
			'group-3',
			'group-4',
			'group-2',
		] );
	} );

	it( 'leaves out a group with nothing in it', () => {
		const compiled = compile( [
			{ id: 'g', type: 'group', children: [] },
			{ id: 'h', type: 'group' },
			{
				id: 'i',
				type: 'group',
				children: [ { id: 'j', type: 'group', children: [ null ] } ],
			},
		] );

		expect( compiled.form.fields ).toEqual( [] );
		expect( compiled.topLevel ).toEqual( [] );
	} );

	it( 'skips a field without an id and a repeated id', () => {
		const compiled = compile(
			[
				{ type: 'text' },
				{ id: 'a', type: 'text' },
				{ type: 'group', children: [ { id: 'a', type: 'number' } ] },
			],
			'skips'
		);

		expect( ids( compiled ) ).toEqual( [ 'a' ] );
		expect( compiled.byId.a.definition.kind ).toBe( 'text' );
		expect( compiled.form.fields ).toEqual( [ 'a' ] );
		expect( compiled.topLevel ).toHaveLength( 1 );
		expectWarnings( 'needs an "id"', 'the id "a"' );
	} );

	it.each( [ [ null ], [ undefined ], [ {} ], [ [ null, 'x', [], 5 ] ] ] )(
		'survives malformed input: %j',
		( sockets ) => {
			expect( compile( sockets ) ).toMatchObject( {
				fields: [],
				form: { fields: [] },
				byId: {},
				topLevel: [],
			} );
		}
	);
} );

describe( 'compileSockets: removed config', () => {
	it( 'warns about the dataform type and shows it as unknown', () => {
		const sockets = [ { id: 'd', type: 'dataform', children: [] } ];
		const [ field ] = compile( sockets, 'dataform' ).fields;
		compile( sockets, 'dataform' );

		expect( field.Edit ).toBe( UnknownField );
		expectWarnings( 'use a group with a layout' );
	} );

	it( 'leaves a registered dataform type alone', () => {
		registerFieldType( 'owndataform', 'dataform', { edit: Component } );

		expect( compileField( { type: 'dataform' }, 'owndataform' ).Edit ).toBe(
			CustomEdit
		);
	} );

	it.each( [
		[ 'grid', 'group' ],
		[ 'itemStyle', 'group' ],
		[ 'responsive', 'group' ],
		[ 'grid', 'repeater' ],
		[ 'itemStyle', 'repeater' ],
		[ 'responsive', 'repeater' ],
	] )( 'warns about %s on a %s', ( key, type ) => {
		const child = { id: 'a', type: 'text' };
		const socket = { type, [ key ]: {}, children: [ child ] };

		const compiled = compile(
			[
				{ ...socket, id: 'one' },
				{ ...socket, id: 'two', children: [ { ...child, id: 'b' } ] },
			],
			`removed-${ key }-${ type }`
		);

		expect( compiled.topLevel ).toHaveLength( 2 );
		expectWarnings( `"${ key }"` );
	} );
} );

/**
 * Internal dependencies.
 */
import { CONTROLS, resolveType } from '../fields/types';
import { registerFieldType } from '../registry';

const Edit = () => null;
const Render = () => null;

// The registry is module state, so each test uses app ids of its own.
describe( 'resolveType', () => {
	it.each( [
		[ 'text', 'text', undefined, 'text' ],
		[ 'textarea', 'text', 'textarea', 'text' ],
		[ 'number', 'number', undefined, 'number' ],
		[ 'integer', 'integer', undefined, 'integer' ],
		[ 'checkbox', 'boolean', undefined, 'boolean' ],
		[ 'boolean', 'boolean', undefined, 'boolean' ],
		[ 'toggle', 'boolean', 'toggle', 'boolean' ],
		[ 'select', 'text', undefined, 'choice' ],
		[ 'radio', 'text', 'radio', 'choice' ],
		[ 'toggleGroup', 'text', 'toggleGroup', 'choice' ],
		[ 'email', 'email', undefined, 'text' ],
		[ 'url', 'url', undefined, 'text' ],
		[ 'password', 'password', undefined, 'text' ],
		[ 'color', 'color', undefined, 'text' ],
		[ 'date', 'date', undefined, 'text' ],
		[ 'datetime', 'datetime', undefined, 'text' ],
	] )( 'maps every built-in type: %s', ( name, type, control, kind ) => {
		expect( resolveType( 'builtin', { type: name } ) ).toEqual( {
			kind,
			type,
			control,
		} );
	} );

	it( 'maps a repeater', () => {
		expect( resolveType( 'builtin', { type: 'repeater' } ) ).toEqual( {
			kind: 'repeater',
		} );
	} );

	it.each( [ 'text', 'email', 'number', 'integer' ] )(
		'makes a %s socket with choices a choice',
		( name ) => {
			const socket = { type: name, choices: [ 1, 2 ] };

			expect( resolveType( 'choices', socket ).kind ).toBe( 'choice' );
			expect(
				resolveType( 'choices', { type: name, choices: () => [] } ).kind
			).toBe( 'choice' );
		}
	);

	it.each( [
		'text',
		'textarea',
		'email',
		'url',
		'password',
		'color',
		'date',
		'datetime',
	] )( 'marks a %s socket with choices as textual', ( name ) => {
		const socket = { type: name, choices: [ 1 ] };

		expect( resolveType( 'textual', socket ).textual ).toBe( true );
		expect(
			resolveType( 'textual', { type: name } ).textual
		).toBeUndefined();
	} );

	it.each( [ 'select', 'radio', 'toggleGroup', 'number', 'integer' ] )(
		'does not mark a %s socket as textual',
		( name ) => {
			const socket = { type: name, choices: [ 1 ] };

			expect( resolveType( 'textual', socket ).textual ).toBeUndefined();
		}
	);

	it( 'follows the socket name for a replaced radio', () => {
		registerFieldType( 'textual-replaced', 'radio', { control: 'select' } );
		registerFieldType( 'textual-replaced', 'x', { type: 'email' } );

		expect(
			resolveType( 'textual-replaced', { type: 'radio', choices: [ 1 ] } )
				.textual
		).toBeUndefined();
		expect(
			resolveType( 'textual-replaced', { type: 'x', choices: [ 1 ] } )
				.textual
		).toBe( true );
	} );

	it( 'leaves a boolean with choices a boolean', () => {
		const socket = { type: 'checkbox', choices: [ 1 ] };

		expect( resolveType( 'choices', socket ).kind ).toBe( 'boolean' );
	} );

	it( 'lets a socket name its control', () => {
		expect(
			resolveType( 'own', { type: 'select', control: 'radio' } ).control
		).toBe( 'radio' );
		expect(
			resolveType( 'own', { type: 'toggle', control: 'checkbox' } )
				.control
		).toBe( 'checkbox' );
		expect(
			resolveType( 'own', { type: 'repeater', control: 'text' } ).control
		).toBeUndefined();

		registerFieldType( 'own', 'custom', { edit: Edit } );
		expect(
			resolveType( 'own', { type: 'custom', control: 'text' } ).control
		).toBeUndefined();
	} );

	it( 'lets a registration replace a built-in type', () => {
		registerFieldType( 'replace', 'text', {
			edit: Edit,
			render: Render,
			type: 'email',
		} );
		registerFieldType( 'replace', 'repeater', { edit: Edit } );

		expect(
			resolveType( 'replace', { type: 'text', choices: [ 1 ] } )
		).toEqual( {
			kind: 'custom',
			type: 'email',
			edit: Edit,
			render: Render,
		} );
		expect( resolveType( 'replace', { type: 'repeater' } ).kind ).toBe(
			'custom'
		);
		expect( resolveType( 'other-app', { type: 'text' } ).kind ).toBe(
			'text'
		);
	} );

	it.each( [
		[ { control: 'textarea' }, 'text', 'textarea', 'text' ],
		[ { type: 'number' }, 'number', undefined, 'number' ],
		[ { type: 'integer' }, 'integer', undefined, 'integer' ],
		[
			{ type: 'boolean', control: 'toggle' },
			'boolean',
			'toggle',
			'boolean',
		],
		[ { type: 'array' }, 'array', undefined, 'custom' ],
		[ { type: 'media', control: 'text' }, 'media', 'text', 'custom' ],
		[ { type: 'email' }, 'email', undefined, 'text' ],
	] )(
		'gives a registration without edit the behaviour of its type: %o',
		( definition, type, control, kind ) => {
			const appId = `no-edit-${ JSON.stringify( definition ) }`;
			registerFieldType( appId, 'x', { ...definition, render: Render } );

			expect( resolveType( appId, { type: 'x' } ) ).toEqual( {
				kind,
				type,
				control,
				render: Render,
			} );
		}
	);

	it( 'makes a registration without edit a choice when it has choices', () => {
		registerFieldType( 'no-edit-choices', 'x', { type: 'integer' } );

		expect(
			resolveType( 'no-edit-choices', { type: 'x', choices: [ 1 ] } ).kind
		).toBe( 'choice' );
	} );

	it( 'returns null for an unknown type', () => {
		expect( resolveType( 'unknown', { type: 'nope' } ) ).toBeNull();
		expect( resolveType( 'unknown', { type: 'constructor' } ) ).toBeNull();
		expect( resolveType( 'unknown', {} ) ).toBeNull();
		expect( resolveType( 'unknown', { type: 'dataform' } ) ).toBeNull();

		registerFieldType( 'unknown', 'picture', { type: 'media' } );
		expect( resolveType( 'unknown', { type: 'picture' } ) ).toBeNull();
	} );

	it( 'lists the controls DataForms accepts', () => {
		expect( CONTROLS ).toEqual( [
			'adaptiveSelect',
			'array',
			'checkbox',
			'color',
			'combobox',
			'date',
			'datetime',
			'email',
			'integer',
			'number',
			'password',
			'radio',
			'select',
			'telephone',
			'text',
			'textarea',
			'time',
			'toggle',
			'toggleGroup',
			'url',
		] );
	} );
} );

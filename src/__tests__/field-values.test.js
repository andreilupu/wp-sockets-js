/**
 * Internal dependencies.
 */
import { asyncChoices, toElements } from '../fields/choices';
import {
	hasHeldValue,
	normalizeValue,
	releaseValue,
	toRows,
	toStoredValue,
} from '../fields/values';

const numbers = toElements( [ 1, 2 ] );
const rows = [ { a: 1 } ];
const object = { a: 1 };

describe( 'toElements', () => {
	it( 'takes plain values and value/label pairs', () => {
		expect(
			toElements( [ 'a', 2, { value: 3, label: 'Three' } ] )
		).toEqual( [
			{ value: 'a', label: 'a' },
			{ value: 2, label: '2' },
			{ value: 3, label: 'Three' },
		] );
		expect( toElements( [ { value: 4 } ] ) ).toEqual( [
			{ value: 4, label: '4' },
		] );
	} );

	it.each( [ undefined, null, 'a,b', { a: 'A' }, () => [] ] )(
		'gives no elements for %p',
		( choices ) => {
			expect( toElements( choices ) ).toEqual( [] );
		}
	);
} );

describe( 'toElements of a boolean field', () => {
	it( 'gives booleans, and leaves what is not one as declared', () => {
		const elements = toElements( [ 1, '0', 'off', 'x' ], {
			boolean: true,
		} );

		expect( elements ).toEqual( [
			{ value: true, label: '1' },
			{ value: false, label: '0' },
			{ value: false, label: 'off' },
			{ value: 'x', label: 'x' },
		] );
	} );
} );

describe( 'toElements with an empty option', () => {
	it( 'puts one first unless there is one', () => {
		const rules = { emptyOption: true };

		expect( toElements( [ 'a' ], rules ) ).toEqual( [
			{ value: '', label: '—' },
			{ value: 'a', label: 'a' },
		] );
		expect( toElements( [ 'a', '' ], rules ) ).toHaveLength( 2 );
		expect( toElements( null, rules ) ).toEqual( [] );
	} );
} );

describe( 'asyncChoices', () => {
	it( 'keeps getElements the same function for one resolver', () => {
		const fn = () => Promise.resolve( [] );

		expect( asyncChoices( fn ).getElements ).toBe(
			asyncChoices( fn ).getElements
		);
		expect( asyncChoices( () => [] ).getElements ).not.toBe(
			asyncChoices( fn ).getElements
		);
	} );

	it( 'gives elements in the type of the field', async () => {
		const fn = () => Promise.resolve( [ 1 ] );
		const textual = asyncChoices( fn, { textual: true } );

		await expect( textual.getElements() ).resolves.toEqual( [
			{ value: '1', label: '1' },
		] );
		expect( asyncChoices( fn, { textual: true } ) ).toBe( textual );
		await expect( asyncChoices( fn ).getElements() ).resolves.toEqual( [
			{ value: 1, label: '1' },
		] );
	} );

	it( 'remembers the last list resolved', async () => {
		let list = [ 'a' ];
		const fn = () => Promise.resolve( list );
		const choices = asyncChoices( fn );

		expect( choices.current() ).toEqual( [] );
		await expect( choices.getElements() ).resolves.toEqual( [
			{ value: 'a', label: 'a' },
		] );
		expect( asyncChoices( fn ).current() ).toEqual( [
			{ value: 'a', label: 'a' },
		] );

		list = [ 'b' ];
		await choices.getElements();
		expect( choices.current() ).toEqual( [ { value: 'b', label: 'b' } ] );
	} );
} );

describe( 'normalizeValue', () => {
	it.each( [
		// Text reads strings, and numbers and booleans as PHP casts them.
		[ 'text', ' <b> ', ' <b> ' ],
		[ 'text', '', '' ],
		[ 'text', 5, '5' ],
		[ 'text', 0, '0' ],
		[ 'text', 1.5, '1.5' ],
		[ 'text', true, '1' ],
		[ 'text', false, '' ],
		// Numbers.
		[ 'number', 5, 5 ],
		[ 'number', 0, 0 ],
		[ 'number', ' -1.5e2 ', -150 ],
		[ 'number', '+.5', 0.5 ],
		[ 'number', '5.', 5 ],
		[ 'number', '', null ],
		[ 'number', null, null ],
		[ 'integer', '5', 5 ],
		[ 'integer', '1.5', 1.5 ],
		[ 'integer', '', null ],
		// Booleans.
		[ 'boolean', true, true ],
		[ 'boolean', 1, true ],
		[ 'boolean', '1', true ],
		[ 'boolean', 'on', true ],
		[ 'boolean', 'true', true ],
		[ 'boolean', false, false ],
		[ 'boolean', 0, false ],
		[ 'boolean', '0', false ],
		[ 'boolean', '', false ],
		[ 'boolean', 'false', false ],
		[ 'boolean', 'off', false ],
		[ 'boolean', null, false ],
		// Choices.
		[ 'choice', '', '' ],
		[ 'choice', 'gone', 'gone' ],
		[ 'choice', 9, 9 ],
		[ 'repeater', rows, rows ],
		[ 'custom', null, null ],
		[ 'custom', object, object ],
		[ 'custom', false, false ],
	] )( 'reads a %s value of %p', ( kind, value, shown ) => {
		// A default that would show if the value were not read.
		const rules = { default: 'unused', choices: numbers };

		expect( normalizeValue( kind, value, rules ) ).toBe( shown );
	} );

	it.each( [
		[ 'text', null, 'd', 'd', '' ],
		[ 'text', {}, 'd', 'd', '' ],
		[ 'text', [], 'd', 'd', '' ],
		[ 'number', 'abc', 3, 3, null ],
		[ 'number', '0x1A', 3, 3, null ],
		[ 'number', '1e999', 3, 3, null ],
		[ 'number', ' ', 3, 3, null ],
		[ 'number', true, 3, 3, null ],
		[ 'number', NaN, 3, 3, null ],
		[ 'number', Infinity, 3, 3, null ],
		[ 'number', [], 3, 3, null ],
		[ 'integer', {}, '3', 3, null ],
		[ 'boolean', 'maybe', 'on', true, false ],
		[ 'boolean', 2, true, true, false ],
		[ 'boolean', 'ON', true, true, false ],
		[ 'boolean', {}, 1, true, false ],
		[ 'choice', null, '2', 2, '' ],
		[ 'choice', {}, 1, 1, '' ],
		[ 'choice', [], 1, 1, '' ],
		[ 'choice', true, 1, 1, '' ],
		[ 'repeater', 'abc', rows, rows, [] ],
		[ 'repeater', null, rows, rows, [] ],
		[ 'repeater', {}, rows, rows, [] ],
	] )(
		'falls back for an unreadable %s value of %p',
		( kind, value, fallback, shown, empty ) => {
			const rules = { choices: numbers };

			expect(
				normalizeValue( kind, value, { ...rules, default: fallback } )
			).toEqual( shown );
			expect( normalizeValue( kind, value, rules ) ).toEqual( empty );
			// A default that cannot be read either.
			expect(
				normalizeValue( kind, value, { ...rules, default: value } )
			).toEqual( empty );
		}
	);

	it.each( [
		[ 'text', '' ],
		[ 'number', null ],
		[ 'integer', null ],
		[ 'boolean', false ],
		[ 'choice', '' ],
		[ 'repeater', [] ],
		[ 'custom', undefined ],
	] )( 'shows an unset %s without a default as %p', ( kind, empty ) => {
		expect( normalizeValue( kind, undefined, {} ) ).toEqual( empty );
	} );

	it( 'applies the default to an unset value only', () => {
		// Cleared, not unset.
		expect( normalizeValue( 'number', null, { default: 3 } ) ).toBeNull();
		expect( normalizeValue( 'number', undefined, { default: 3 } ) ).toBe(
			3
		);
		expect( normalizeValue( 'custom', undefined, { default: 3 } ) ).toBe(
			3
		);
		expect(
			normalizeValue( 'choice', null, { numeric: true, default: 1 } )
		).toBe( '' );
	} );

	it( 'reads old spellings and keeps the type of a choice', () => {
		expect( normalizeValue( 'number', '5', {} ) ).toBe( 5 );
		expect( normalizeValue( 'number', 'abc', { default: '7' } ) ).toBe( 7 );
		expect( normalizeValue( 'boolean', 'on', {} ) ).toBe( true );
		expect( normalizeValue( 'boolean', '0', { default: true } ) ).toBe(
			false
		);
		expect( normalizeValue( 'boolean', 'maybe', { default: true } ) ).toBe(
			true
		);
		expect( normalizeValue( 'choice', '2', { choices: numbers } ) ).toBe(
			2
		);
		expect(
			normalizeValue( 'choice', 'gone', {
				choices: toElements( [ 1 ] ),
				default: 1,
			} )
		).toBe( 'gone' );
		expect(
			normalizeValue( 'repeater', { 0: { a: 1 }, 2: { a: 2 } }, {} )
		).toEqual( [ { a: 1 }, { a: 2 } ] );
	} );
} );

describe( 'a boolean picked in a radio or select control', () => {
	it.each( [
		[ 'false', false ],
		[ '0', false ],
		[ 'off', false ],
		[ 'true', true ],
		[ '1', true ],
	] )( 'writes %p as %p', ( value, stored ) => {
		expect( toStoredValue( 'boolean', value, {} ) ).toBe( stored );
	} );
} );

describe( 'a number field with choices', () => {
	const rules = {
		numeric: true,
		choices: toElements( [ '5', '6' ], { numeric: true } ),
		default: 6,
	};

	it( 'has number elements, however the choices are written', () => {
		expect( rules.choices ).toEqual( [
			{ value: 5, label: '5' },
			{ value: 6, label: '6' },
		] );
		expect( toElements( [ '', 'x' ], { numeric: true } ) ).toEqual( [
			{ value: '', label: '' },
			{ value: 'x', label: 'x' },
		] );
	} );

	it.each( [ '5', '5.0', '05', ' 5', 5 ] )(
		'reads and stores %p as the number 5',
		( value ) => {
			expect( normalizeValue( 'choice', value, rules ) ).toBe( 5 );
			expect( toStoredValue( 'choice', value, rules ) ).toBe( 5 );
		}
	);

	it( 'reads and stores an unlisted "7" as a number', () => {
		expect( normalizeValue( 'choice', '7', rules ) ).toBe( 7 );
		expect( toStoredValue( 'choice', '7', rules ) ).toBe( 7 );
	} );

	it.each( [ 'abc', true, {} ] )( 'shows the default for %p', ( value ) => {
		expect( normalizeValue( 'choice', value, rules ) ).toBe( 6 );
	} );

	it.each( [ null, '' ] )( 'shows %p as cleared', ( value ) => {
		expect( normalizeValue( 'choice', value, rules ) ).toBe( '' );
		expect( toStoredValue( 'choice', value, rules ) ).toBeNull();
	} );
} );

describe( 'a text field with choices', () => {
	const rules = {
		textual: true,
		choices: toElements( [ 1, 2 ], { textual: true } ),
		default: '2',
	};

	it( 'has string elements when the choices are numbers', () => {
		expect( rules.choices ).toEqual( [
			{ value: '1', label: '1' },
			{ value: '2', label: '2' },
		] );
	} );

	it.each( [ true, 1, '1' ] )( 'reads %p as "1"', ( value ) => {
		expect( normalizeValue( 'choice', value, rules ) ).toBe( '1' );
	} );

	it( 'stores what is picked as a string', () => {
		expect( toStoredValue( 'choice', '2', rules ) ).toBe( '2' );
		expect( toStoredValue( 'choice', 2, rules ) ).toBe( '2' );
		expect( toStoredValue( 'choice', undefined, rules ) ).toBe( '' );
	} );

	it.each( [ null, {} ] )( 'shows the default for %p', ( value ) => {
		expect( normalizeValue( 'choice', value, rules ) ).toBe( '2' );
	} );
} );

describe( 'a select', () => {
	const rules = { choices: numbers, default: 2 };

	it( 'keeps the type of the choice it matches', () => {
		expect( normalizeValue( 'choice', '1', rules ) ).toBe( 1 );
		expect( toStoredValue( 'choice', '1', rules ) ).toBe( 1 );
		expect( normalizeValue( 'choice', true, rules ) ).toBe( 2 );
	} );
} );

describe( 'toRows', () => {
	it( 'reads a list, gaps in its keys included', () => {
		expect( toRows( rows ) ).toBe( rows );
		expect( toRows( [] ) ).toEqual( [] );
		expect( toRows( { 1: 'b', 3: 'd' } ) ).toEqual( [ 'b', 'd' ] );
	} );

	it.each( [ undefined, null, '', 'a', 1, true, {}, { 0: 'a', b: 'c' } ] )(
		'reads no list in %p',
		( value ) => {
			expect( toRows( value ) ).toBeUndefined();
		}
	);
} );

describe( 'toStoredValue', () => {
	it.each( [
		[ 'number', undefined, null ],
		[ 'number', '', null ],
		[ 'number', NaN, null ],
		[ 'number', -Infinity, null ],
		[ 'number', null, null ],
		[ 'number', 0, 0 ],
		[ 'integer', undefined, null ],
		[ 'integer', '15', 15 ],
		[ 'number', '1.5', 1.5 ],
		[ 'text', 9, '9' ],
		[ 'text', undefined, '' ],
		[ 'text', null, '' ],
		[ 'text', ' <b> ', ' <b> ' ],
		[ 'choice', undefined, '' ],
		[ 'choice', null, '' ],
		[ 'choice', '', '' ],
		[ 'choice', '2', 2 ],
		[ 'choice', 'gone', 'gone' ],
		[ 'boolean', true, true ],
		[ 'boolean', false, false ],
		[ 'boolean', undefined, false ],
		[ 'repeater', rows, rows ],
		[ 'custom', object, object ],
		[ 'custom', undefined, undefined ],
	] )( 'writes a %s value of %p as %p', ( kind, value, stored ) => {
		expect( toStoredValue( kind, value, { choices: numbers } ) ).toBe(
			stored
		);
	} );

	it.each( [ undefined, null, '' ] )(
		'writes a cleared numeric choice of %p as null',
		( value ) => {
			expect( toStoredValue( 'choice', value, { numeric: true } ) ).toBe(
				null
			);
		}
	);

	it.each( [
		[ 'number', 'abc' ],
		[ 'integer', 1.5 ],
		[ 'boolean', 'maybe' ],
		[ 'text', [ 'a' ] ],
	] )(
		'holds a %s value of %j, which is still what is shown',
		( kind, value ) => {
			const held = toStoredValue( kind, value, {} );
			const shown = normalizeValue( kind, held, { default: '1' } );

			expect( hasHeldValue( held ) ).toBe( true );
			expect( hasHeldValue( [ { a: 1 }, { a: { b: held } } ] ) ).toBe(
				true
			);
			expect( releaseValue( shown ) ).toEqual( value );
			// DataForms writes what it read once more when it checks a field.
			expect( hasHeldValue( toStoredValue( kind, shown, {} ) ) ).toBe(
				true
			);
		}
	);

	it.each( [ [ null ], [ undefined ], [ 'a' ], [ [ { a: null } ] ] ] )(
		'does not take %j for a held value',
		( value ) => {
			expect( hasHeldValue( value ) ).toBe( false );
		}
	);

	it( 'needs no choices', () => {
		expect( toStoredValue( 'choice', undefined, {} ) ).toBe( '' );
		expect( toStoredValue( 'choice', '2', {} ) ).toBe( '2' );
	} );
} );

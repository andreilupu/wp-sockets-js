/**
 * WordPress dependencies.
 */
import { forwardRef, memo } from '@wordpress/element';

/**
 * Internal dependencies.
 */
import {
	getFieldType,
	getSectionLayout,
	getStore,
	registerFieldType,
	registerSectionLayout,
	registerStore,
} from '../registry';
import { warnOnce } from '../utils/warn-once';

const Component = () => null;
const useStore = () => ( {} );

// The registry is module state, so each test uses app ids of its own.
describe( 'registry', () => {
	it( 'returns what was registered for the app', () => {
		const definition = { edit: Component };

		registerFieldType( 'returns', 'x', definition );
		registerStore( 'returns', 'x', useStore );
		registerSectionLayout( 'returns', 'x', Component );

		expect( getFieldType( 'returns', 'x' ) ).toBe( definition );
		expect( getStore( 'returns', 'x' ) ).toBe( useStore );
		expect( getSectionLayout( 'returns', 'x' ) ).toBe( Component );
	} );

	it( 'keeps apps apart', () => {
		registerFieldType( 'a', 'x', { type: 'text' } );
		registerStore( 'a', 'x', useStore );
		registerSectionLayout( 'a', 'x', Component );

		expect( getFieldType( 'b', 'x' ) ).toBeUndefined();
		expect( getStore( 'b', 'x' ) ).toBeUndefined();
		expect( getSectionLayout( 'b', 'x' ) ).toBeUndefined();
	} );

	it( 'replaces an earlier registration of the same name', () => {
		const definition = { control: 'textarea' };
		const useOtherStore = () => ( {} );
		const OtherComponent = () => null;

		registerFieldType( 'replaces', 'x', { type: 'text' } );
		registerFieldType( 'replaces', 'x', definition );
		registerStore( 'replaces', 'x', useStore );
		registerStore( 'replaces', 'x', useOtherStore );
		registerSectionLayout( 'replaces', 'x', Component );
		registerSectionLayout( 'replaces', 'x', OtherComponent );

		expect( getFieldType( 'replaces', 'x' ) ).toBe( definition );
		expect( getStore( 'replaces', 'x' ) ).toBe( useOtherStore );
		expect( getSectionLayout( 'replaces', 'x' ) ).toBe( OtherComponent );
	} );

	it( 'is not confused by names such as "constructor"', () => {
		registerFieldType( 'names', 'x', { type: 'text' } );

		expect( getFieldType( 'names', 'constructor' ) ).toBeUndefined();
		expect( getStore( 'names', 'constructor' ) ).toBeUndefined();
		expect( getSectionLayout( 'names', 'constructor' ) ).toBeUndefined();
		expect( getFieldType( 'constructor', 'x' ) ).toBeUndefined();
	} );

	it( 'refuses a field type with none of edit, control and type', () => {
		registerFieldType( 'refuses', 'x', { render: Component } );

		expect( getFieldType( 'refuses', 'x' ) ).toBeUndefined();
		expect( console ).toHaveWarned();
	} );

	it( 'refuses a field type that is missing', () => {
		registerFieldType( 'refuses', 'missing', undefined );

		expect( getFieldType( 'refuses', 'missing' ) ).toBeUndefined();
		expect( console ).toHaveWarned();
	} );

	it( 'refuses a store that is missing', () => {
		registerStore( 'refuses', 'x', undefined );

		expect( getStore( 'refuses', 'x' ) ).toBeUndefined();
		expect( console ).toHaveWarned();
	} );

	it( 'refuses a section layout that is missing', () => {
		registerSectionLayout( 'refuses', 'x', undefined );

		expect( getSectionLayout( 'refuses', 'x' ) ).toBeUndefined();
		expect( console ).toHaveWarned();
	} );

	it( 'accepts memo and forwardRef components', () => {
		const memoized = { edit: memo( Component ) };
		const forwarded = { edit: forwardRef( Component ) };
		const Layout = memo( Component );

		registerFieldType( 'wrapped', 'm', memoized );
		registerFieldType( 'wrapped', 'f', forwarded );
		registerSectionLayout( 'wrapped', 'm', Layout );

		expect( getFieldType( 'wrapped', 'm' ) ).toBe( memoized );
		expect( getFieldType( 'wrapped', 'f' ) ).toBe( forwarded );
		expect( getSectionLayout( 'wrapped', 'm' ) ).toBe( Layout );
		expect( console ).not.toHaveWarned();
	} );
} );

describe( 'warnOnce', () => {
	it( 'warns once per app and message', () => {
		warnOnce( 'first', 'Something is off.' );
		warnOnce( 'first', 'Something is off.' );

		expect( console ).toHaveWarned();
		// eslint-disable-next-line no-console
		expect( console.warn.mock.calls ).toEqual( [
			[ 'WP Sockets (first): Something is off.' ],
		] );

		warnOnce( 'second', 'Something is off.' );

		// eslint-disable-next-line no-console
		expect( console.warn ).toHaveBeenCalledTimes( 2 );
	} );
} );

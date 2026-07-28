/**
 * Tests for the public extension points.
 *
 * These are the contract a plugin author depends on, so they matter more than the
 * built-in sockets: a third party registers a socket type through a filter and
 * reads and writes its value with `useSocketValue`. Both were broken before —
 * nothing context-related was exported, so a custom socket could display a value
 * but never change one.
 */

/**
 * External dependencies.
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * WordPress dependencies.
 */
import { createElement } from '@wordpress/element';
import { addFilter, removeFilter } from '@wordpress/hooks';

/**
 * Internal dependencies.
 */
import { RenderedSocket } from '../components/RenderedSocket';
import { useSocketValue } from '../hooks/useSocketValue';
import { renderSocket } from './helpers/render-socket';

const APP_ID = 'test_app';

/**
 * A third-party socket, written the way a plugin author would write one.
 *
 * @param {Object} props         Props.
 * @param {Object} props.options Socket config.
 * @return {Object} Element.
 */
const CustomSocket = ( { options } ) => {
	const [ value, setValue ] = useSocketValue( options.id );

	return createElement(
		'div',
		null,
		createElement(
			'label',
			null,
			options.label,
			createElement( 'input', {
				value: value ?? '',
				onChange: ( event ) => setValue( event.target.value ),
			} )
		),
		createElement( 'span', { 'data-testid': 'mirror' }, String( value ) )
	);
};

const register = ( type, component ) => {
	const uppercased = type.charAt( 0 ).toUpperCase() + type.slice( 1 );

	addFilter(
		`${ APP_ID }Sockets.socketType${ uppercased }`,
		'test',
		( _current, socketConfig ) =>
			createElement( component, { options: socketConfig } )
	);

	return `${ APP_ID }Sockets.socketType${ uppercased }`;
};

describe( 'RenderedSocket', () => {
	let hook;

	afterEach( () => {
		if ( hook ) {
			removeFilter( hook, 'test' );
			hook = undefined;
		}
	} );

	it( 'renders a socket type registered through the filter', () => {
		hook = register( 'custom', CustomSocket );

		renderSocket(
			createElement( RenderedSocket, {
				socket: { id: 'field', type: 'custom', label: 'Custom' },
			} ),
			{ appId: APP_ID, initial: { field: 'stored' } }
		);

		expect( screen.getByLabelText( 'Custom' ) ).toHaveValue( 'stored' );
	} );

	it( 'warns visibly for an unregistered type instead of rendering nothing', () => {
		renderSocket(
			createElement( RenderedSocket, {
				socket: { id: 'field', type: 'nope' },
			} ),
			{ appId: APP_ID }
		);

		expect( screen.getByText( /Unknown socket type/ ) ).toBeVisible();
		expect( screen.getByText( 'nope' ) ).toBeVisible();
	} );

	it( 'capitalises only the first character of the type, matching the docs', () => {
		// `post_types_checkbox` -> `Post_types_checkbox`. A plugin registering a
		// snake_case type depends on this exact transformation.
		hook = register( 'post_types_checkbox', CustomSocket );

		renderSocket(
			createElement( RenderedSocket, {
				socket: {
					id: 'types',
					type: 'post_types_checkbox',
					label: 'Types',
				},
			} ),
			{ appId: APP_ID, initial: { types: 'x' } }
		);

		expect( screen.getByLabelText( 'Types' ) ).toHaveValue( 'x' );
	} );

	it( 'scopes the filter to the app id, so two apps can differ', () => {
		hook = register( 'custom', CustomSocket );

		// Same socket type, a different app: this app registered nothing.
		renderSocket(
			createElement( RenderedSocket, {
				socket: { id: 'field', type: 'custom' },
			} ),
			{ appId: 'other_app' }
		);

		expect( screen.getByText( /Unknown socket type/ ) ).toBeVisible();
	} );
} );

describe( 'useSocketValue', () => {
	let hook;

	afterEach( () => {
		if ( hook ) {
			removeFilter( hook, 'test' );
			hook = undefined;
		}
	} );

	it( 'writes through to the data helper', async () => {
		const user = userEvent.setup();
		hook = register( 'custom', CustomSocket );

		const { getStore } = renderSocket(
			createElement( RenderedSocket, {
				socket: { id: 'field', type: 'custom', label: 'Custom' },
			} ),
			{ appId: APP_ID, initial: { field: '' } }
		);

		await user.type( screen.getByLabelText( 'Custom' ), 'hi' );

		expect( getStore().field ).toBe( 'hi' );
	} );

	it( 're-renders with the new value, so the control is controlled', async () => {
		const user = userEvent.setup();
		hook = register( 'custom', CustomSocket );

		renderSocket(
			createElement( RenderedSocket, {
				socket: { id: 'field', type: 'custom', label: 'Custom' },
			} ),
			{ appId: APP_ID, initial: { field: '' } }
		);

		await user.type( screen.getByLabelText( 'Custom' ), 'z' );

		expect( screen.getByTestId( 'mirror' ) ).toHaveTextContent( 'z' );
	} );

	it( 'does not throw when used without a data helper', () => {
		// A socket rendered outside an app should degrade, not crash.
		const Standalone = () => {
			const [ value, setValue ] = useSocketValue( 'x' );
			return createElement(
				'button',
				{ onClick: () => setValue( 'ignored' ) },
				String( value )
			);
		};

		expect( () =>
			renderSocket( createElement( Standalone ), { appId: APP_ID } )
		).not.toThrow();
	} );
} );

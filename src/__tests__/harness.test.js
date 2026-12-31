/**
 * The test runner loads the real DataForm, not a mock of it.
 */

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
import { renderAsync } from './helpers/render';

describe( 'test harness', () => {
	it( 'renders a real DataForm and reports an edit', async () => {
		const onChange = jest.fn();
		await renderAsync(
			createElement( DataForm, {
				data: { name: 'Ada' },
				fields: [ { id: 'name', type: 'text', label: 'Name' } ],
				form: { fields: [ 'name' ] },
				onChange,
			} )
		);

		expect( screen.getByLabelText( 'Name' ) ).toHaveValue( 'Ada' );
		fireEvent.change( screen.getByLabelText( 'Name' ), {
			target: { value: 'Bo' },
		} );
		expect( onChange ).toHaveBeenCalledWith( { name: 'Bo' } );
	} );
} );

/**
 * External dependencies.
 */
import { act, render } from '@testing-library/react';

/**
 * Render inside an async `act`, so the updates a DataForm schedules after its
 * first render settle before the test goes on.
 *
 * @param {Object} ui Element to render.
 * @return {Promise<Object>} Testing Library's render result.
 */
export async function renderAsync( ui ) {
	let result;
	await act( async () => {
		result = render( ui );
	} );
	return result;
}

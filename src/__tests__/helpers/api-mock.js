/**
 * WordPress dependencies.
 */
import apiFetch from '@wordpress/api-fetch';

/**
 * Answers every REST request of a test that calls
 * `jest.mock( '@wordpress/api-fetch' )`.
 *
 * core-data loads records with `parse: false` and reads the response itself, so
 * those requests get a response around the body.
 *
 * @param {Function} handler Receives `{ path, method, data }`; returns the body, or a promise of it, or throws.
 */
export function mockApi( handler ) {
	apiFetch.mockImplementation(
		async ( { path, method = 'GET', data, parse = true } ) => {
			const body = await handler( { path, method, data } );

			return parse
				? body
				: {
						json: async () => body,
						headers: new Map( [ [ 'allow', 'GET, POST' ] ] ),
				  };
		}
	);
}

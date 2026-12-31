/**
 * WordPress dependencies.
 */
import { store as coreStore } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

/**
 * Internal dependencies.
 */
import { useEntityStore } from './useEntityStore';

/**
 * Keeps a page's values in the current user's meta, under the app id. It takes
 * no store options.
 *
 * @param {string} appId The app id.
 * @return {Object} The store.
 */
export function useUserStore( appId ) {
	const { userId, hasFinished, error } = useSelect( ( select ) => {
		const { getCurrentUser, getResolutionError, hasFinishedResolution } =
			select( coreStore );

		return {
			userId: getCurrentUser()?.id,
			hasFinished: hasFinishedResolution( 'getCurrentUser', [] ),
			error: getResolutionError( 'getCurrentUser', [] ),
		};
	}, [] );

	const loadError = useMemo(
		() =>
			userId || ! hasFinished
				? null
				: error ??
				  new Error(
						__(
							'The current user could not be loaded.',
							'wp-sockets'
						)
				  ),
		[ userId, hasFinished, error ]
	);

	return useEntityStore( appId, {
		name: 'user',
		recordId: userId,
		isLoading: ! userId && ! hasFinished,
		loadError,
		missing: sprintf(
			// translators: %s: The name of a field of the user.
			__(
				'WordPress does not offer the user field "%s". It must be registered with register_rest_field().',
				'wp-sockets'
			),
			appId
		),
	} );
}

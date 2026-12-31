/**
 * WordPress dependencies.
 */
import { __, sprintf } from '@wordpress/i18n';

/**
 * Internal dependencies.
 */
import { useEntityStore } from './useEntityStore';

/**
 * Keeps a page's values in the WordPress option named by the app id, through
 * the site settings endpoint. It takes no store options.
 *
 * @param {string} appId The app id.
 * @return {Object} The store.
 */
export function useOptionStore( appId ) {
	return useEntityStore( appId, {
		name: 'site',
		missing: sprintf(
			// translators: %s: The name of a WordPress option.
			__(
				'WordPress does not offer the option "%s". It must be registered with register_setting() and "show_in_rest".',
				'wp-sockets'
			),
			appId
		),
	} );
}

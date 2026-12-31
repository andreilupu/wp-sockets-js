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
	return useEntityStore( appId, { name: 'site' } );
}

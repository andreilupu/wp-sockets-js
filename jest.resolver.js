/**
 * Jest module resolver.
 *
 * `node_modules` holds two sets of WordPress packages: the ones at the top level
 * and the newer ones installed for DataViews, and the two cannot be mixed. On a
 * WordPress site there is one copy of each package, so every WordPress package
 * here resolves to the copy DataViews uses.
 */

const path = require( 'path' );

const dataviews = path.dirname(
	require.resolve( '@wordpress/dataviews/package.json' )
);
const SHARED = /^@wordpress\/(?!dataviews|jest-|scripts)[^/]+$/;

module.exports = ( request, options ) =>
	options.defaultResolver(
		request,
		SHARED.test( request ) ? { ...options, basedir: dataviews } : options
	);

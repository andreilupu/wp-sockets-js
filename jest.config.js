/**
 * Jest configuration.
 *
 * Extends the `@wordpress/scripts` defaults with one change: the WordPress
 * packages (and the Ariakit primitives they build on) ship untranspiled ESM and
 * TypeScript, which Jest does not transform inside `node_modules` by default. The
 * socket tests render real `@wordpress/components` controls rather than mocks, so
 * those packages have to go through Babel.
 */

const defaultConfig = require( '@wordpress/scripts/config/jest-unit.config' );

module.exports = {
	...defaultConfig,
	moduleNameMapper: {
		...defaultConfig.moduleNameMapper,
		// See src/__mocks__/wordpress-components.js for why.
		'^@wordpress/components$':
			'<rootDir>/src/__mocks__/wordpress-components.js',
	},
	// Shared fixtures live beside the tests but are not suites themselves.
	testPathIgnorePatterns: [
		...( defaultConfig.testPathIgnorePatterns || [] ),
		'/__tests__/helpers/',
	],
	setupFilesAfterEnv: [
		...( defaultConfig.setupFilesAfterEnv || [] ),
		'@testing-library/jest-dom',
	],
	transformIgnorePatterns: [
		'/node_modules/(?!(@wordpress|@ariakit|@base-ui|use-sync-external-store|is-plain-object|colord|@react-spring|framer-motion|uuid|remove-accents|date-fns|clsx|deepmerge|fast-deep-equal)/)',
	],
};

/**
 * Jest configuration.
 *
 * Extends the `@wordpress/scripts` defaults so the tests run the real WordPress
 * packages, DataForm included, rather than mocks:
 *
 * - `jest.resolver.js` gives every WordPress package one copy, as on a site;
 * - those packages and some of their dependencies ship untranspiled ESM and
 *   TypeScript, `.mjs` files included, so they go through Babel;
 * - `jest.setup.js` adds the browser globals jsdom lacks.
 */

const defaultConfig = require( '@wordpress/scripts/config/jest-unit.config' );

module.exports = {
	...defaultConfig,
	resolver: '<rootDir>/jest.resolver.js',
	transform: {
		'\\.m?[jt]sx?$': require.resolve(
			'@wordpress/scripts/config/babel-transform'
		),
	},
	moduleNameMapper: {
		...defaultConfig.moduleNameMapper,
		'^@andreilupu/wp-sockets-js$': '<rootDir>/src/index.js',
	},
	// Shared fixtures live beside the tests but are not suites themselves, and
	// the tests in `scripts/` check a built package.
	testPathIgnorePatterns: [
		...( defaultConfig.testPathIgnorePatterns || [ '/node_modules/' ] ),
		'/__tests__/helpers/',
		'<rootDir>/scripts/',
	],
	setupFiles: [
		...( defaultConfig.setupFiles || [] ),
		'<rootDir>/jest.setup.js',
	],
	setupFilesAfterEnv: [
		...( defaultConfig.setupFilesAfterEnv || [] ),
		'@testing-library/jest-dom',
	],
	transformIgnorePatterns: [
		'/node_modules/(?!(@wordpress|@ariakit|@base-ui|use-sync-external-store|is-plain-object|colord|@react-spring|framer-motion|uuid|remove-accents|date-fns|clsx|deepmerge|fast-deep-equal|marked|parsel-js)/)',
	],
};

/**
 * Jest configuration for the checks on the built package. They need `dist/`, so
 * run `npm run build:package` first.
 */

const defaultConfig = require( './jest.config' );

module.exports = {
	...defaultConfig,
	testMatch: [ '<rootDir>/scripts/**/*.test.js' ],
	// Undoes the ignored `scripts/`.
	testPathIgnorePatterns: [ '/node_modules/' ],
};

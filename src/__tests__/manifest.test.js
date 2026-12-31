/**
 * What `package.json` promises to whoever installs the package.
 */

const fs = require( 'fs' );
const path = require( 'path' );

const manifest = require( '../../package.json' );

const SOURCE = path.resolve( __dirname, '..' );

const sourceFiles = ( directory ) =>
	fs.readdirSync( directory, { withFileTypes: true } ).flatMap( ( entry ) => {
		const file = path.join( directory, entry.name );

		if ( entry.isDirectory() ) {
			return /^__(tests|mocks)__$/.test( entry.name )
				? []
				: sourceFiles( file );
		}

		return /\.[jt]sx?$/.test( entry.name ) ? [ file ] : [];
	} );

// `@scope/name/path` and `name/path` belong to `@scope/name` and `name`.
const packageName = ( request ) =>
	request
		.split( '/' )
		.slice( 0, request.startsWith( '@' ) ? 2 : 1 )
		.join( '/' );

const importedPackages = () => {
	const requests = sourceFiles( SOURCE ).flatMap( ( file ) =>
		Array.from(
			fs
				.readFileSync( file, 'utf8' )
				.matchAll( /\b(?:from|import)\s+['"]([^'"]+)['"]/g ),
			( match ) => match[ 1 ]
		)
	);

	return [
		...new Set(
			requests
				.filter( ( request ) => ! request.startsWith( '.' ) )
				.map( packageName )
		),
	].sort();
};

describe( 'package.json', () => {
	it( 'exports the package, its stylesheet and itself', () => {
		expect( Object.keys( manifest.exports ) ).toEqual( [
			'.',
			'./style.css',
			'./package.json',
		] );
	} );

	it( 'is version 0.2.0-alpha.1', () => {
		expect( manifest.version ).toBe( '0.2.0-alpha.1' );
	} );

	it( 'has no script for the legacy build', () => {
		expect(
			Object.entries( manifest.scripts ).filter( ( script ) =>
				script.join( ' ' ).includes( 'legacy' )
			)
		).toEqual( [] );
	} );

	it( 'builds against the apiFetch global of WordPress', () => {
		expect( manifest.scripts[ 'build:package' ] ).toContain(
			'@wordpress/api-fetch=wp.apiFetch'
		);
	} );

	it( 'ships the documents and the source, without the tests', () => {
		expect( manifest.files ).toEqual( [
			'dist',
			'src',
			'!src/__tests__',
			'!src/__mocks__',
			'EXTENSIBILITY.md',
		] );
	} );

	it( 'tests what it publishes', () => {
		expect( manifest.scripts.prepublishOnly ).toBe(
			'npm run test:unit && npm run build:package && npm run test:package'
		);
	} );

	it( 'bundles one exact version of DataViews, which nobody has to install', () => {
		const { version } = require( '@wordpress/dataviews/package.json' );

		expect( manifest.dependencies ).toBeUndefined();
		expect( manifest.devDependencies[ '@wordpress/dataviews' ] ).toBe(
			version
		);
	} );

	it( 'asks for the React types only where TypeScript is used', () => {
		expect( manifest.peerDependencies ).toHaveProperty( [
			'@types/react',
		] );
		expect( manifest.peerDependenciesMeta ).toEqual( {
			'@types/react': { optional: true },
		} );
	} );

	it( 'declares every package the source imports', () => {
		const declared = {
			// Part of the built files.
			'@wordpress/dataviews': true,
			...manifest.peerDependencies,
		};
		const imported = importedPackages();

		expect( imported ).toContain( '@wordpress/dataviews' );
		expect( imported.filter( ( name ) => ! declared[ name ] ) ).toEqual(
			[]
		);
	} );
} );

/**
 * Checks on the package as npm gets it: `dist/`, and what `package.json` says
 * about it. Run `npm run build:package` first.
 */

/**
 * External dependencies.
 */
import { act, render, screen } from '@testing-library/react';

/**
 * WordPress dependencies.
 */
import { createElement } from '@wordpress/element';

/**
 * Internal dependencies.
 */
import { createMemoryStore } from '../src/__tests__/helpers/memory-store';

const { spawnSync } = require( 'child_process' );
const fs = require( 'fs' );
const os = require( 'os' );
const path = require( 'path' );

const manifest = require( '../package.json' );

const ROOT = path.resolve( __dirname, '..' );
const DIST = path.join( ROOT, 'dist' );

// `main` is what a consumer's Jest loads, `module` what a bundler does.
const MODULE_BUILDS = [ 'index.js', 'index.module.js' ];
const BUILDS = [ ...MODULE_BUILDS, 'index.umd.js' ];

const PUBLIC_API = [
	'SocketsWpApp',
	'createSocketsWpRoot',
	'registerFieldType',
	'registerSectionLayout',
	'registerStore',
	'useOptionStore',
	'useRestStore',
	'useSocketValue',
	'useUserStore',
];

const SOCKETS = [
	{ id: 'name', type: 'text', label: 'Shop name' },
	{
		id: 'links',
		type: 'repeater',
		label: 'Links',
		children: [ { id: 'text', type: 'text', label: 'Link text' } ],
	},
];
const VALUES = { name: 'Corner shop', links: [ { text: 'Home' } ] };

const read = ( file ) => fs.readFileSync( path.join( DIST, file ), 'utf8' );

// The React and WordPress packages that the build leaves out.
const externals = () =>
	Array.from(
		read( 'index.module.js' ).matchAll( /\bfrom"([^"]+)"/g ),
		( [ , request ] ) => request
	).filter( ( request ) => /^(react|@wordpress\/)/.test( request ) );

const camelCase = ( name ) =>
	name.replace( /-(\w)/g, ( match, letter ) => letter.toUpperCase() );

/**
 * Runs a function while `window.React` does not exist, as outside WordPress.
 *
 * @param {Function} callback What to run.
 */
async function withoutReactGlobal( callback ) {
	const descriptor = Object.getOwnPropertyDescriptor( window, 'React' );

	delete window.React;
	try {
		await callback();
	} finally {
		if ( descriptor ) {
			Object.defineProperty( window, 'React', descriptor );
		}
	}
}

/**
 * Runs the UMD build as a script on a WordPress screen, where every external is
 * a global and there is no `process`.
 *
 * @param {Function} apiFetch Answers the REST requests.
 */
function loadUmd( apiFetch ) {
	const source = read( 'index.umd.js' );
	const requests = source
		.slice( 0, 4000 )
		.matchAll( /require\("(@wordpress\/([^"]+))"\)/g );

	window.wp = {};
	for ( const [ , request, name ] of requests ) {
		window.wp[ camelCase( name ) ] = require( request );
	}
	window.wp.apiFetch = apiFetch;
	window.React = require( 'react' );
	window.ReactDOM = require( 'react-dom' );
	window.ReactJSXRuntime = require( 'react/jsx-runtime' );

	// eslint-disable-next-line no-new-func -- as a script, without a module system.
	new Function( 'exports', 'module', 'define', 'process', 'self', source )(
		undefined,
		undefined,
		undefined,
		undefined,
		window
	);
}

/**
 * Lets the package print one known message, which would fail the test, and
 * nothing else.
 *
 * @param {string} method  The console method, a spy of `@wordpress/jest-console`.
 * @param {RegExp} pattern What the message looks like.
 */
function acceptOnly( method, pattern ) {
	// eslint-disable-next-line no-console
	const spy = console[ method ];

	expect(
		spy.mock.calls.filter( ( [ text ] ) => ! pattern.test( text ) )
	).toEqual( [] );
	spy.mockClear();
}

const expectPage = async () => {
	expect( await screen.findByLabelText( 'Shop name' ) ).toHaveValue(
		'Corner shop'
	);
	expect( screen.getByLabelText( 'Link text' ) ).toHaveValue( 'Home' );
};

describe( 'the built package', () => {
	const modules = {};
	const apiFetch = jest.fn( async () => VALUES );
	let newGlobals;

	beforeAll( async () => {
		// Some of these add globals of their own.
		externals().forEach( ( request ) => require( request ) );

		const globals = Object.keys( window );

		await withoutReactGlobal( () =>
			MODULE_BUILDS.forEach( ( file ) => {
				modules[ file ] = require( path.join( DIST, file ) );
			} )
		);
		newGlobals = Object.keys( window ).filter(
			( name ) => ! globals.includes( name )
		);
		loadUmd( apiFetch );
		// jsdom cannot read the styles that Base UI and DataViews add.
		acceptOnly( 'error', /Could not parse CSS stylesheet/ );
		acceptOnly( 'warn', / is deprecated since version / );
	}, 60000 );

	afterAll( () => {
		[ 'wp', 'React', 'ReactDOM', 'ReactJSXRuntime', 'WPSockets' ].forEach(
			( name ) => delete window[ name ]
		);
	} );

	it( 'the module build exports the public API and leaves window alone', () => {
		MODULE_BUILDS.forEach( ( file ) =>
			expect( Object.keys( modules[ file ] ).sort() ).toEqual(
				PUBLIC_API
			)
		);
		expect( newGlobals ).toEqual( [] );
	} );

	it.each( MODULE_BUILDS )(
		'%s draws a page where there is no React global',
		async ( file ) => {
			await withoutReactGlobal( async () => {
				expect( window.React ).toBeUndefined();
				await act( async () => {
					render(
						createElement( modules[ file ].SocketsWpApp, {
							id: 'my_shop',
							sockets: SOCKETS,
							options: {
								store: createMemoryStore( VALUES ).useStore,
							},
						} )
					);
				} );
				await expectPage();
			} );
			expect( window.React ).toBe( require( 'react' ) );
			// Base UI takes a function with a minified name for a component.
			acceptOnly( 'warn', /^Base UI: The `render` prop received/ );
		}
	);

	it.each( BUILDS )(
		'%s does not call a React it never imports',
		( file ) => {
			expect(
				read( file ).match( /\bReact\.createElement\(/g )
			).toBeNull();
		}
	);

	it( 'the UMD build does not read process, which browsers lack', () => {
		expect(
			read( 'index.umd.js' ).match( /\bprocess\.env\b/g )
		).toBeNull();
	} );

	it( 'the UMD build puts the public API on window.WPSockets', () => {
		expect( Object.keys( window.WPSockets ).sort() ).toEqual( PUBLIC_API );
	} );

	it( 'the UMD build draws a page', async () => {
		const root = document.createElement( 'div' );

		root.id = 'wp-sockets-root-my_shop';
		document.body.append( root );
		await act( async () => {
			window.WPSockets.createSocketsWpRoot( 'my_shop', {
				store: 'rest',
				storeOptions: { path: '/my-shop/v1/settings' },
				sockets: SOCKETS,
			} );
		} );

		await expectPage();
		expect( apiFetch ).toHaveBeenCalledWith( {
			path: '/my-shop/v1/settings',
		} );
		root.remove();
	} );

	it( 'declares every package the build imports', () => {
		const imported = externals();
		const declared = {
			...manifest.dependencies,
			...manifest.peerDependencies,
		};
		const globals = manifest.scripts[ 'build:package' ]
			.match( /--globals (\S+)/ )[ 1 ]
			.split( ',' )
			.map( ( pair ) => pair.split( '=' )[ 0 ] );

		expect( imported ).toContain( 'react/jsx-runtime' );
		expect(
			imported.filter(
				( request ) =>
					! declared[ request.replace( /^react\/.*/, 'react' ) ]
			)
		).toEqual( [] );
		expect(
			imported.filter( ( request ) => ! globals.includes( request ) )
		).toEqual( [] );
	} );

	it( 'ships no legacy file', () => {
		const { main, module, unpkg, types, style, exports } = manifest;
		const promised = [
			...[ main, module, unpkg, types, style ],
			...Object.values( exports ).flatMap( ( target ) =>
				typeof target === 'string' ? target : Object.values( target )
			),
		];

		expect(
			fs.readdirSync( DIST ).filter( ( name ) => /legacy/.test( name ) )
		).toEqual( [] );
		expect( fs.existsSync( path.join( DIST, 'index.css' ) ) ).toBe( true );
		expect(
			promised.filter(
				( file ) => ! fs.existsSync( path.join( ROOT, file ) )
			)
		).toEqual( [] );
	} );
} );

describe( 'the published types', () => {
	let project;

	// A project of its own, with the package in its `node_modules`.
	beforeAll( () => {
		project = fs.mkdtempSync( path.join( os.tmpdir(), 'wp-sockets-' ) );
		fs.mkdirSync( path.join( project, 'node_modules/@andreilupu' ), {
			recursive: true,
		} );
		fs.symlinkSync(
			ROOT,
			path.join( project, 'node_modules', manifest.name )
		);
		fs.symlinkSync(
			path.join( ROOT, 'node_modules/@types' ),
			path.join( project, 'node_modules/@types' )
		);
		fs.copyFileSync(
			path.join( __dirname, 'fixtures/consumer.tsx' ),
			path.join( project, 'consumer.tsx' )
		);
	} );

	afterAll( () => {
		fs.rmSync( project, { recursive: true, force: true } );
	} );

	it( 'come first in the exports, as TypeScript needs', () => {
		expect( Object.entries( manifest.exports[ '.' ] )[ 0 ] ).toEqual( [
			'types',
			`./${ manifest.types }`,
		] );
	} );

	it.each( [
		[ 'bundler', [] ],
		// TypeScript 6 calls it deprecated, which is an error by itself.
		[ 'node10', [ '--ignoreDeprecations', '6.0' ] ],
	] )(
		'compile in a project with moduleResolution %s',
		( moduleResolution, options ) => {
			const { status, stdout, stderr } = spawnSync(
				path.join( ROOT, 'node_modules/.bin/tsc' ),
				[
					...[ '--noEmit', '--strict', '--jsx', 'react-jsx' ],
					...[ '--target', 'es2022', '--module', 'esnext' ],
					...[ '--moduleResolution', moduleResolution ],
					...options,
					'consumer.tsx',
				],
				{ cwd: project, encoding: 'utf8' }
			);

			expect( stdout + stderr ).toBe( '' );
			expect( status ).toBe( 0 );
		},
		60000
	);
} );

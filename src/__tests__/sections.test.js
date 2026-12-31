/**
 * External dependencies.
 */
import { act, fireEvent, screen } from '@testing-library/react';

/**
 * WordPress dependencies.
 */
import { useContext } from '@wordpress/element';

/**
 * Internal dependencies.
 */
import { compileSockets } from '../form/compile';
import { FormContext } from '../form/context';
import { FormProvider } from '../form/FormProvider';
import { SocketsForm } from '../form/SocketsForm';
import { getSectionEntries, getSections } from '../sections/getSections';
import { StackLayout } from '../sections/StackLayout';
import { TabsLayout } from '../sections/TabsLayout';
import { createMemoryStore } from './helpers/memory-store';
import { renderAsync } from './helpers/render';

const APP_ID = 'sections';

const text = ( id ) => ( { id, type: 'text', label: `Field ${ id }` } );

const group = ( id, extra ) => ( {
	type: 'group',
	id,
	label: `Group ${ id }`,
	children: [ text( `${ id }_child` ) ],
	...extra,
} );

const compile = ( sockets ) => compileSockets( sockets, { appId: APP_ID } );

const sectionsOf = ( sockets, title = 'My page' ) =>
	getSections( compile( sockets ), title );

const stub = ( section ) => (
	<p data-testid="content">{ `${ section.id }|${ section.label }` }</p>
);

const contents = () =>
	screen.getAllByTestId( 'content' ).map( ( node ) => node.textContent );

const tabNames = () =>
	screen.getAllByRole( 'tab' ).map( ( tab ) => tab.textContent );

const openTab = ( name ) =>
	act( async () => {
		fireEvent.click( screen.getByRole( 'tab', { name } ) );
	} );

const Sections = ( { Layout, title } ) => {
	const { compiled, data, onChange, validity } = useContext( FormContext );

	return (
		<Layout
			sections={ getSections( compiled, title ) }
			renderSection={ ( section ) => (
				<SocketsForm
					compiled={ compiled }
					entries={ getSectionEntries( compiled, section ) }
					data={ data }
					onChange={ onChange }
					validity={ validity }
				/>
			) }
		/>
	);
};

// A layout around real forms, on a memory store.
const renderPage = ( Layout, sockets ) => {
	const { useStore } = createMemoryStore();
	const Page = () => (
		<FormProvider
			appId={ APP_ID }
			sockets={ sockets }
			store={ useStore( APP_ID ) }
		>
			<Sections Layout={ Layout } title="My page" />
		</FormProvider>
	);

	return renderAsync( <Page /> );
};

describe( 'getSections', () => {
	it( 'keeps the top-level order', () => {
		const sections = sectionsOf( [
			text( 'a' ),
			group( 'g' ),
			text( 'b' ),
			text( 'c' ),
		] );

		expect( sections.map( ( { id } ) => id ) ).toEqual( [
			'fields-1',
			'g',
			'fields-2',
		] );
	} );

	it( 'gives a layout the group’s whole config, and an empty one for loose fields', () => {
		const config = group( 'g', { description: 'About g', extra: 7 } );
		const [ loose, grouped ] = sectionsOf( [ text( 'a' ), config ] );

		expect( loose ).toEqual( {
			id: 'fields-1',
			label: 'My page',
			description: '',
			socket: {},
		} );
		expect( grouped ).toEqual( {
			id: 'g',
			label: 'Group g',
			description: 'About g',
			socket: config,
		} );
	} );

	it( 'names loose fields "General" on a page without a title', () => {
		expect( sectionsOf( [ text( 'a' ) ], '' )[ 0 ].label ).toBe(
			'General'
		);
	} );

	it( 'gives no two sections the same id', () => {
		const sections = sectionsOf( [ text( 'a' ), group( 'fields-1' ) ] );

		expect( sections.map( ( { id } ) => id ) ).toEqual( [
			'fields-2',
			'fields-1',
		] );
	} );

	it( 'gives a group without a label an empty one', async () => {
		const sockets = [ group( undefined, { label: undefined } ) ];

		expect( sectionsOf( sockets )[ 0 ].label ).toBe( '' );

		await renderPage( StackLayout, sockets );

		expect( screen.queryByText( 'group-1' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'heading' ) ).not.toBeInTheDocument();
	} );
} );

describe( 'getSectionEntries', () => {
	it( 'uses the label it is given', () => {
		const compiled = compile( [ group( 'g' ) ] );
		const [ section ] = getSections( compiled, 'My page' );

		expect(
			getSectionEntries( compiled, { ...section, label: '' } )[ 0 ].label
		).toBe( '' );
	} );

	it( 'gives the field ids of a run of loose fields', () => {
		const compiled = compile( [
			text( 'a' ),
			group( 'g' ),
			text( 'b' ),
			text( 'c' ),
		] );
		const run = getSections( compiled, 'My page' )[ 2 ];

		expect( getSectionEntries( compiled, run ) ).toEqual( [ 'b', 'c' ] );
	} );
} );

describe( 'StackLayout', () => {
	it( 'draws every section in order', async () => {
		const { container } = await renderAsync(
			<StackLayout
				sections={ sectionsOf( [ text( 'a' ), group( 'g' ) ] ) }
				renderSection={ stub }
			/>
		);

		expect( contents() ).toEqual( [ 'fields-1|My page', 'g|Group g' ] );
		expect(
			container.querySelectorAll( 'div.wp-sockets-section' )
		).toHaveLength( 2 );
	} );

	it( 'draws a run of loose fields without a heading', async () => {
		await renderPage( StackLayout, [ text( 'a' ), text( 'b' ) ] );

		expect( screen.getByLabelText( 'Field a' ) ).toBeInTheDocument();
		expect( screen.getByLabelText( 'Field b' ) ).toBeInTheDocument();
		expect( screen.queryByText( 'My page' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'heading' ) ).not.toBeInTheDocument();
	} );
} );

describe( 'TabsLayout', () => {
	const renderTabs = ( sockets ) =>
		renderAsync(
			<TabsLayout
				sections={ sectionsOf( sockets ) }
				renderSection={ stub }
			/>
		);

	it( 'names a tab after each group', async () => {
		await renderTabs( [ group( 'one' ), group( 'two' ) ] );

		expect( tabNames() ).toEqual( [ 'Group one', 'Group two' ] );
		// The tab shows the name, so the section does not.
		expect( contents() ).toEqual( [ 'one|' ] );

		await openTab( 'Group two' );

		expect( contents() ).toEqual( [ 'two|' ] );
	} );

	it( 'names the tab of a group without a label by its id', async () => {
		await renderTabs( [ group( 'one', { label: undefined } ) ] );

		expect( tabNames() ).toEqual( [ 'one' ] );
	} );

	it( 'collects loose fields in a first tab named after the page', async () => {
		await renderTabs( [
			group( 'one' ),
			text( 'a' ),
			group( 'two' ),
			text( 'b' ),
		] );

		expect( tabNames() ).toEqual( [ 'My page', 'Group one', 'Group two' ] );
		expect( contents() ).toEqual( [ 'fields-1|', 'fields-2|' ] );
	} );

	it( 'has no such tab without loose fields', async () => {
		await renderTabs( [ group( 'one' ) ] );

		expect( tabNames() ).toEqual( [ 'Group one' ] );
	} );

	it.each( [
		[ 'details', 'details' ],
		[ 'panel', { type: 'panel' } ],
	] )( 'keeps the label of a %s group', async ( name, layout ) => {
		await renderTabs( [ group( 'one', { layout } ) ] );

		expect( contents() ).toEqual( [ 'one|Group one' ] );
	} );

	it( 'shows a group’s name once around a real form', async () => {
		await renderPage( TabsLayout, [ group( 'one' ) ] );

		expect(
			screen.getByLabelText( 'Field one_child' )
		).toBeInTheDocument();
		expect( screen.getAllByText( 'Group one' ) ).toHaveLength( 1 );
	} );

	it( 'stays on the open tab when the config is rebuilt', async () => {
		const build = () => sectionsOf( [ group( 'one' ), group( 'two' ) ] );
		const { rerender } = await renderAsync(
			<TabsLayout sections={ build() } renderSection={ stub } />
		);
		await openTab( 'Group two' );

		await act( async () => {
			rerender(
				<TabsLayout sections={ build() } renderSection={ stub } />
			);
		} );

		expect( contents() ).toEqual( [ 'two|' ] );
		expect(
			screen.getByRole( 'tab', { name: 'Group two' } )
		).toHaveAttribute( 'aria-selected', 'true' );
	} );
} );

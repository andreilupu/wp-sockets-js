/**
 * A TypeScript plugin that uses each public name once. `package.test.js`
 * compiles it against the built package; it is never run.
 */

import {
	SocketsWpApp,
	createSocketsWpRoot,
	registerFieldType,
	registerSectionLayout,
	registerStore,
	useOptionStore,
	useRestStore,
	useSocketValue,
	useUserStore,
} from '@andreilupu/wp-sockets-js';
import type {
	FieldEditProps,
	FieldRenderProps,
	SectionLayoutProps,
	Socket,
	Store,
} from '@andreilupu/wp-sockets-js';

interface AngleSocket extends Socket {
	unit: string;
}

function AngleEdit( {
	socket,
	value,
	onChange,
	validity,
}: FieldEditProps< number | null, AngleSocket > ) {
	const [ width, setWidth, store ] = useSocketValue< number | null >(
		'width'
	);

	return (
		<button
			onClick={ () => {
				onChange( value === null ? 0 : null );
				setWidth( width ? width + 1 : null );
				store?.setSettings( { height: 1 } );
			} }
		>
			{ socket.label } { value ?? 0 } { socket.unit }{ ' ' }
			{ validity?.max?.message }
		</button>
	);
}

const AngleRender = ( { value }: FieldRenderProps< number | null > ) => (
	<span>{ value }</span>
);

registerFieldType( 'my_app', 'angle', {
	edit: AngleEdit,
	render: AngleRender,
	type: 'integer',
} );
registerFieldType( 'my_app', 'phone', { control: 'telephone' } );

function useFormStore( appId: string, { formId }: { formId: number } ): Store {
	return useRestStore( appId, { path: `/forms/${ formId }` } );
}

registerStore( 'my_app', 'form', useFormStore );
registerStore( 'my_app', 'site', useOptionStore );

function Columns( { sections, renderSection }: SectionLayoutProps ) {
	return (
		<>
			{ sections.map( ( section ) => (
				<div key={ section.id } className={ section.socket.className }>
					<h2>{ section.label }</h2>
					{ renderSection( { ...section, label: '' } ) }
				</div>
			) ) }
		</>
	);
}

registerSectionLayout( 'my_app', 'columns', Columns );

createSocketsWpRoot( 'my_app', {
	selector: '#root',
	title: 'My App',
	store: 'form',
	storeOptions: { formId: 7 },
	sections: 'columns',
	withSaveButton: true,
	autosave: false,
	savedMessage: 'Saved.',
	saveErrorMessage: 'Not saved.',
	sockets: [
		{ id: 'tilt', type: 'angle', label: 'Tilt', unit: 'deg', max: 360 },
		{
			type: 'group',
			layout: { type: 'card', isOpened: false },
			children: [ { id: 'width', type: 'integer', default: 800 } ],
		},
	],
} );

export const page = (
	<SocketsWpApp
		id="my_app"
		sockets={ [ { id: 'compact', type: 'toggle' } ] }
		options={ { store: useUserStore } }
	/>
);

// The names have real types: were they `any`, these would be no errors.

// @ts-expect-error The app id is missing.
createSocketsWpRoot();

// @ts-expect-error A store has eight keys.
registerStore( 'my_app', 'broken', () => ( { isLoading: false } ) );

// @ts-expect-error A layout is a component.
registerSectionLayout( 'my_app', 'broken', 7 );

import {
	createSocketsWpRoot,
	registerFieldType,
	useSocketValue,
} from '@andreilupu/wp-sockets-js';
import { Button } from '@wordpress/components';

function BannerPreset( { socket, onChange } ) {
	const [ width, setWidth ] = useSocketValue( 'width' );
	const [ height, setHeight ] = useSocketValue( 'height' );

	const choose = ( preset ) => {
		onChange( preset.name );
		setWidth( preset.width );
		setHeight( preset.height );
	};

	return (
		<div role="group" aria-label={ socket.label }>
			<p>{ `Now ${ width } by ${ height } pixels` }</p>
			{ socket.presets.map( ( preset ) => (
				<Button
					key={ preset.name }
					variant="secondary"
					onClick={ () => choose( preset ) }
					__next40pxDefaultSize
				>
					{ preset.name }
				</Button>
			) ) }
		</div>
	);
}

registerFieldType( 'my_banner', 'bannerPreset', { edit: BannerPreset } );

createSocketsWpRoot( 'my_banner', {
	title: 'My Banner',
	withSaveButton: true,
	sockets: [
		{
			id: 'preset',
			type: 'bannerPreset',
			label: 'Preset',
			presets: [
				{ name: 'Wide', width: 1200, height: 300 },
				{ name: 'Square', width: 600, height: 600 },
			],
		},
		{ id: 'width', type: 'integer', label: 'Width', default: 800 },
		{ id: 'height', type: 'integer', label: 'Height', default: 200 },
	],
} );

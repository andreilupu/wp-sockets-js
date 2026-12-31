import {
	createSocketsWpRoot,
	registerSectionLayout,
} from '@andreilupu/wp-sockets-js';

function ContentsLayout( { sections, renderSection } ) {
	return (
		<>
			<nav aria-label="Contents">
				{ sections.map( ( { id, label } ) => (
					<a key={ id } href={ `#${ id }` }>
						{ label }
					</a>
				) ) }
			</nav>
			{ sections.map( ( section ) => (
				<section key={ section.id } id={ section.id }>
					<h2>{ section.label }</h2>
					{ section.socket.helpUrl && (
						<a href={ section.socket.helpUrl }>Help</a>
					) }
					{ renderSection( { ...section, label: '' } ) }
				</section>
			) ) }
		</>
	);
}

registerSectionLayout( 'my_forum', 'contents', ContentsLayout );

createSocketsWpRoot( 'my_forum', {
	title: 'My Forum',
	withSaveButton: true,
	sections: 'contents',
	sockets: [
		{ id: 'forum_name', type: 'text', label: 'Forum name' },
		{
			type: 'group',
			id: 'posting',
			label: 'Posting',
			helpUrl: 'https://example.com/help/posting',
			children: [
				{ id: 'max_links', type: 'integer', label: 'Links per post' },
			],
		},
	],
} );

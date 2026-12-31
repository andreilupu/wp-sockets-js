/**
 * The sections of a page one under another.
 *
 * @param {Object}   props               The component props.
 * @param {Array}    props.sections      The sections, in order.
 * @param {Function} props.renderSection Gives a section's form.
 * @return {Object} The rendered sections.
 */
export function StackLayout( { sections, renderSection } ) {
	return sections.map( ( section ) => (
		<div key={ section.id } className="wp-sockets-section">
			{ renderSection( section ) }
		</div>
	) );
}

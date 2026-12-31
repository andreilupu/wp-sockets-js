/**
 * WordPress dependencies.
 */
import { TabPanel } from '@wordpress/components';

/**
 * Internal dependencies.
 */
import { StackLayout } from './StackLayout';

// DataForms uses the label of these layouts as the thing to click.
const LABELLED_LAYOUTS = [ 'panel', 'details' ];

const hasLabelledLayout = ( { socket: { layout } } ) =>
	LABELLED_LAYOUTS.includes( layout?.type ?? layout );

const toTabs = ( sections ) => {
	const groups = sections.filter( ( { socket } ) => socket.children );
	const loose = sections.filter( ( { socket } ) => ! socket.children );
	const tabs = groups.map( ( section ) => ( {
		name: section.id,
		title: section.label || section.id,
		sections: [ section ],
	} ) );

	return loose.length
		? [
				{
					name: loose[ 0 ].id,
					title: loose[ 0 ].label,
					sections: loose,
				},
				...tabs,
		  ]
		: tabs;
};

/**
 * A tab for each group, after one for all the loose fields.
 *
 * @param {Object}   props               The component props.
 * @param {Array}    props.sections      The sections, in order.
 * @param {Function} props.renderSection Gives a section's form.
 * @return {Object} The rendered tabs.
 */
export function TabsLayout( { sections, renderSection } ) {
	// The tab already shows the name.
	const renderUnnamed = ( section ) =>
		renderSection(
			hasLabelledLayout( section ) ? section : { ...section, label: '' }
		);

	return (
		<TabPanel tabs={ toTabs( sections ) }>
			{ ( tab ) => (
				<StackLayout
					sections={ tab.sections }
					renderSection={ renderUnnamed }
				/>
			) }
		</TabPanel>
	);
}

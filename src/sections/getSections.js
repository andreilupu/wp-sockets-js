/**
 * The sections of a page: each top-level group, and each run of loose fields
 * between them. A section layout arranges them, and each is drawn on its own.
 */

/**
 * WordPress dependencies.
 */
import { __ } from '@wordpress/i18n';

/**
 * Splits the top-level sockets into groups and runs of loose fields.
 *
 * @param {Object} compiled The compiled form.
 * @return {Array} In order, `{ id, socket, entry }` for a group and `{ id, fieldIds }` for a run.
 */
const splitTopLevel = ( compiled ) => {
	const { topLevel } = compiled;
	const parts = [];
	const groupIds = new Set(
		topLevel.map( ( { entry } ) => entry.id ).filter( Boolean )
	);
	let count = 0;
	let run;

	topLevel.forEach( ( { socket, entry } ) => {
		if ( typeof entry !== 'string' ) {
			run = undefined;
			parts.push( { id: entry.id, socket, entry } );
			return;
		}
		if ( ! run ) {
			// A group may already be called "fields-1".
			do {
				count++;
			} while ( groupIds.has( `fields-${ count }` ) );
			run = { id: `fields-${ count }`, fieldIds: [] };
			parts.push( run );
		}
		run.fieldIds.push( entry );
	} );

	return parts;
};

/**
 * Lists the sections of a page, as a section layout receives them.
 *
 * @param {Object} compiled The compiled form.
 * @param {string} title    The page title, the label of the loose fields.
 * @return {Array} In order, `{ id, label, description, socket }`; `socket` is a group's config, empty for loose fields.
 */
export function getSections( compiled, title ) {
	return splitTopLevel( compiled ).map( ( { id, socket, entry } ) =>
		entry
			? {
					id,
					label: entry.label ?? '',
					description: entry.description ?? '',
					socket,
			  }
			: {
					id,
					label: title || __( 'General', 'wp-sockets' ),
					description: '',
					socket: {},
			  }
	);
}

/**
 * Gives what to draw for a section.
 *
 * @param {Object} compiled The compiled form.
 * @param {Object} section  A section of it, whose `label` and `description` are the ones drawn.
 * @return {Array} The `entries` to give `SocketsForm`.
 */
export function getSectionEntries( compiled, section ) {
	const { id, label, description } = section;
	const part = splitTopLevel( compiled ).find(
		( candidate ) => candidate.id === id
	);

	if ( ! part ) {
		return [];
	}
	return part.entry
		? [ { ...part.entry, label, description } ]
		: part.fieldIds;
}

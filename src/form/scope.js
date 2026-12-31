/**
 * Internal dependencies.
 */
import { normalizeValue } from '../fields/values';

/**
 * Where the values of a set of fields live inside the item DataForms is given.
 *
 * `get` returns the object that holds the raw values, and `set` the partial
 * item to hand to `onChange`. On the page the item is that object.
 */
export const PAGE_SCOPE = {
	get: ( item ) => item,
	set: ( item, patch ) => patch,
};

const isObject = ( value ) => value !== null && typeof value === 'object';

/**
 * The scope of one row of a repeater. It wraps the scope the repeater is in, so
 * rows nest to any depth.
 *
 * An entry that is not a row reads as an empty one, and is replaced by a row
 * once it is edited.
 *
 * @param {Object} scope  The scope the repeater is in.
 * @param {Object} socket The repeater's config.
 * @param {number} index  Which row.
 * @return {{get: Function, set: Function}} The row's scope.
 */
export function rowScope( scope, socket, index ) {
	const getRows = ( item ) =>
		normalizeValue( 'repeater', scope.get( item )[ socket.id ], {
			default: socket.default,
		} );
	const toRow = ( entry ) => ( isObject( entry ) ? entry : {} );

	return {
		get: ( item ) => toRow( getRows( item )[ index ] ),
		set: ( item, patch ) =>
			scope.set( item, {
				[ socket.id ]: getRows( item ).map( ( entry, position ) =>
					position === index ? { ...toRow( entry ), ...patch } : entry
				),
			} ),
	};
}

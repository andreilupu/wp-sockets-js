/**
 * The page's validation, repeater rows included.
 *
 * Rows are drawn by forms of their own, which exist only while they are on
 * screen. So the page checks them itself, with a form that is never drawn: in
 * it a repeater is a group of rows, and a row a group of its fields. The ids of
 * a row's fields and groups start with the row's own, as in `rows/0/title`.
 */

/**
 * Internal dependencies.
 */
import { compileSockets } from './compile';
import { rowScope } from './scope';

const getRowId = ( repeaterId, index ) => `${ repeaterId }/${ index }`;

const getPrefix = ( rowId ) => `${ rowId }/`;

const isGroupEntry = ( entry ) => typeof entry === 'object';

const addPrefix = ( entry, prefix ) =>
	isGroupEntry( entry )
		? {
				...entry,
				id: prefix + entry.id,
				children: entry.children.map( ( child ) =>
					addPrefix( child, prefix )
				),
		  }
		: prefix + entry;

const stripPrefix = ( validity, prefix ) =>
	Object.fromEntries(
		Object.entries( validity ).map( ( [ id, rules ] ) => [
			id.slice( prefix.length ),
			rules.children
				? { ...rules, children: stripPrefix( rules.children, prefix ) }
				: rules,
		] )
	);

/**
 * Builds the `fields` and `form` to give to `useFormValidity`.
 *
 * @param {Object} compiled The compiled form.
 * @param {Object} data     The page's item, whose rows are checked.
 * @return {{fields: Array, form: Object}} The compiled form, with the rows of each repeater that is not read-only.
 */
export function buildValidation( compiled, data ) {
	const { appId, scope, byId, form } = compiled;
	const fields = [ ...compiled.fields ];

	const expandRow = ( socket, index ) => {
		const id = getRowId( socket.id, index );
		const prefix = getPrefix( id );
		const row = buildValidation(
			compileSockets( socket.children, {
				appId,
				scope: rowScope( scope, socket, index ),
			} ),
			data
		);

		row.fields.forEach( ( field ) =>
			fields.push( { ...field, id: prefix + field.id } )
		);
		return {
			id,
			children: row.form.fields.map( ( entry ) =>
				addPrefix( entry, prefix )
			),
		};
	};

	const expand = ( entry ) => {
		if ( isGroupEntry( entry ) ) {
			return { ...entry, children: entry.children.map( expand ) };
		}

		const { socket, definition, field } = byId[ entry ];

		if ( definition?.kind !== 'repeater' || socket.readOnly ) {
			return entry;
		}

		const rows = field.getValue( { item: data } );

		// DataForms leaves out an empty group but remembers its last value, and
		// would take the same row added back for one it has checked.
		return rows.length
			? {
					id: entry,
					children: rows.map( ( row, index ) =>
						expandRow( socket, index )
					),
			  }
			: entry;
	};

	return {
		fields,
		form: { ...form, fields: form.fields.map( expand ) },
	};
}

/**
 * The validity of one row, as the row's own form takes it.
 *
 * @param {Object} validity   The repeater's validity, as its `Edit` receives it.
 * @param {string} repeaterId The repeater's id.
 * @param {number} index      Which row.
 * @return {Object|undefined} Validity by field and group id; `undefined` when the row is valid.
 */
export function rowValidity( validity, repeaterId, index ) {
	const rowId = getRowId( repeaterId, index );
	const children = validity?.children?.[ rowId ]?.children;

	return children && stripPrefix( children, getPrefix( rowId ) );
}

const breaksRule = ( { children, ...rules } ) =>
	Object.values( rules ).some( ( { type } ) => type === 'invalid' );

const isInvalid = ( rules ) =>
	breaksRule( rules ) ||
	Object.values( rules.children ?? {} ).some( isInvalid );

/**
 * Tells one set of invalid fields from another.
 *
 * @param {Object} [validity] The validity of a form.
 * @return {string[]} The ids of the invalid fields, those in repeater rows included.
 */
export const invalidIds = ( validity = {} ) =>
	Object.entries( validity ).flatMap( ( [ id, rules ] ) => [
		...( breaksRule( rules ) ? [ id ] : [] ),
		...invalidIds( rules.children ),
	] );

/**
 * Names what needs attention.
 *
 * @param {Object} compiled The compiled form.
 * @param {Object} validity The validity of that form.
 * @return {string[]} The labels of the invalid fields in form order; a repeater gives its own once, whatever is wrong in its rows.
 */
export function invalidLabels( compiled, validity ) {
	const collect = ( entries, validityById ) =>
		entries.flatMap( ( entry ) => {
			if ( isGroupEntry( entry ) ) {
				return collect(
					entry.children,
					validityById?.[ entry.id ]?.children
				);
			}
			return isInvalid( validityById?.[ entry ] ?? {} )
				? [ compiled.byId[ entry ].field.label ]
				: [];
		} );

	return collect( compiled.form.fields, validity );
}

/**
 * The built-in field types, and which definition a socket resolves to.
 */

/**
 * Internal dependencies.
 */
import { getFieldType } from '../registry';

/**
 * The control names DataForms accepts. It silently drops a field whose control
 * it does not know.
 */
export const CONTROLS = [
	'adaptiveSelect',
	'array',
	'checkbox',
	'color',
	'combobox',
	'date',
	'datetime',
	'email',
	'integer',
	'number',
	'password',
	'radio',
	'select',
	'telephone',
	'text',
	'textarea',
	'time',
	'toggle',
	'toggleGroup',
	'url',
];

/**
 * Whether a control can give a value of a kind of field at all.
 *
 * @param {string} control The control's name.
 * @param {string} kind    The kind, as `valueKind` gives it.
 * @return {boolean} Whether it can.
 */
export const canControl = ( control, kind ) => {
	if ( kind === 'custom' ) {
		return true;
	}
	switch ( control ) {
		case 'array':
			return false;
		case 'checkbox':
		case 'toggle':
			return kind === 'boolean';
		case 'date':
		case 'datetime':
		case 'time':
			return [ 'text', 'choice' ].includes( kind );
		default:
			return true;
	}
};

// Socket type to DataForms type and control. `choice` marks the types that
// hold a choice even before any choices are declared.
const BUILT_IN = {
	text: { type: 'text' },
	textarea: { type: 'text', control: 'textarea' },
	number: { type: 'number' },
	integer: { type: 'integer' },
	checkbox: { type: 'boolean' },
	boolean: { type: 'boolean' },
	toggle: { type: 'boolean', control: 'toggle' },
	select: { type: 'text', choice: true },
	radio: { type: 'text', control: 'radio', choice: true },
	toggleGroup: { type: 'text', control: 'toggleGroup', choice: true },
	email: { type: 'email' },
	url: { type: 'url' },
	password: { type: 'password' },
	color: { type: 'color' },
	date: { type: 'date' },
	datetime: { type: 'datetime' },
};

const kindOfType = ( type ) => {
	if ( [ 'number', 'integer', 'boolean' ].includes( type ) ) {
		return type;
	}
	return [ 'array', 'media' ].includes( type ) ? 'custom' : 'text';
};

/**
 * How the value of a field is read and stored. A component of the app gets what
 * a built-in field of its declared type would; without one, or with a type that
 * holds lists or objects, the value is left as it is.
 *
 * @param {Object} definition        What the socket resolved to.
 * @param {string} definition.kind   Its kind.
 * @param {string} [definition.type] Its DataForms type.
 * @return {string} The kind, as `normalizeValue` takes it.
 */
export const valueKind = ( { kind, type } ) =>
	kind === 'custom' && type ? kindOfType( type ) : kind;

const hasChoices = ( socket ) =>
	Array.isArray( socket.choices ) || typeof socket.choices === 'function';

// A socket of these names keeps the type of the choice it matches, whatever
// draws it.
const isChoiceName = ( name ) =>
	Object.prototype.hasOwnProperty.call( BUILT_IN, name ) &&
	!! BUILT_IN[ name ].choice;

const describeField = ( socket, { type, control, render, choice } ) => {
	let kind = kindOfType( type );
	const textual =
		kind === 'text' && hasChoices( socket ) && ! isChoiceName( socket.type )
			? true
			: undefined;

	if (
		choice ||
		( hasChoices( socket ) &&
			[ 'text', 'number', 'integer' ].includes( kind ) )
	) {
		kind = 'choice';
	}

	return {
		kind,
		type,
		control: kind === 'custom' ? control : socket.control ?? control,
		render,
		textual,
	};
};

/**
 * Whether a field holds a password, whose value is never shown. An app can
 * redraw the built-in `password` and declare no type, or another one.
 *
 * @param {Object} socket     The socket config.
 * @param {Object} definition What the socket resolved to.
 * @return {boolean} Whether it does.
 */
export const isPassword = ( socket, definition ) =>
	socket.type === 'password' || definition.type === 'password';

/**
 * Resolves a socket to what draws it. A registration for the app wins over the
 * built-in of the same name.
 *
 * @param {string} appId  The app the socket belongs to.
 * @param {Object} socket The socket config.
 * @return {?{kind: string, type: (string|undefined), control: (string|undefined), edit: (Function|undefined), render: (Function|undefined), textual: (boolean|undefined)}} `null` when the type is unknown. `textual` marks a text field with choices, whose value stays a string.
 */
export function resolveType( appId, socket ) {
	const registered = getFieldType( appId, socket.type );

	if ( registered ) {
		const { edit, render, control, type } = registered;

		if ( edit ) {
			return { kind: 'custom', type, edit, render };
		}
		// DataForms has no control of its own for media.
		if ( type === 'media' && ! control ) {
			return null;
		}
		return describeField( socket, {
			type: type ?? 'text',
			control,
			render,
		} );
	}

	if ( socket.type === 'repeater' ) {
		return { kind: 'repeater' };
	}

	return Object.prototype.hasOwnProperty.call( BUILT_IN, socket.type )
		? describeField( socket, BUILT_IN[ socket.type ] )
		: null;
}

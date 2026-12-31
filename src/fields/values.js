/**
 * A stored value to the value the screen shows, and back.
 *
 * The reading rules are those of the PHP package's abilities, so a person sees
 * what an AI client reads.
 */

// PHP's `is_numeric()`.
const NUMERIC = /^\s*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?\s*$/;

const TRUE_SPELLINGS = [ true, 1, '1', 'on', 'true' ];
const FALSE_SPELLINGS = [ false, 0, '0', '', 'false', 'off', null ];

const UNREADABLE = Symbol( 'unreadable' );

const HELD = Symbol( 'held' );

// A symbol, which no stored value has, and which stays when DataForms merges
// items.
const hold = ( value ) => ( { [ HELD ]: true, value } );

const isHeld = ( value ) =>
	value !== null && typeof value === 'object' && value[ HELD ] === true;

/**
 * Whether an edit holds a value that cannot be read as its field's type, at any
 * depth. Such an edit is shown, but must not reach the store.
 *
 * @param {*} value What `toStoredValue` gave, or a list of rows with it.
 * @return {boolean} Whether it does.
 */
export const hasHeldValue = ( value ) =>
	isHeld( value ) ||
	( value !== null &&
		typeof value === 'object' &&
		Object.values( value ).some( hasHeldValue ) );

/**
 * @param {*} value A value as `normalizeValue` gives it.
 * @return {*} The value as it was given to `toStoredValue`.
 */
export const releaseValue = ( value ) =>
	isHeld( value ) ? value.value : value;

const isStringOrNumber = ( value ) =>
	typeof value === 'string' || typeof value === 'number';

/**
 * A choice's value in the type its field holds, so that the screen can find the
 * stored value among the elements.
 *
 * @param {*}       value           Value as the choice declares it.
 * @param {Object}  rules           The field's rules.
 * @param {boolean} [rules.numeric] Whether the field holds a number.
 * @param {boolean} [rules.textual] Whether the field holds text.
 * @param {boolean} [rules.boolean] Whether the field holds a boolean.
 * @return {*} The value; as declared when it has no reading of that type.
 */
export function toChoiceValue( value, { numeric, textual, boolean } ) {
	let read = UNREADABLE;

	if ( numeric ) {
		read = readNumber( value );
	} else if ( textual ) {
		read = readText( value );
	} else if ( boolean ) {
		read = readBoolean( value );
	}

	return read === UNREADABLE || read === null ? value : read;
}

const matchChoice = ( value, choices = [] ) => {
	const match = choices.find(
		( choice ) => String( choice.value ) === String( value )
	);

	return match ? match.value : value;
};

/**
 * Reads a list of rows. An object keyed by whole numbers is a list with gaps,
 * as PHP sends one.
 *
 * @param {*} value Stored value.
 * @return {Array|undefined} The rows, or `undefined` when it is not a list.
 */
export function toRows( value ) {
	if ( Array.isArray( value ) ) {
		return value;
	}
	if ( value === null || typeof value !== 'object' ) {
		return undefined;
	}

	const keys = Object.keys( value );

	return keys.length && keys.every( ( key ) => /^\d+$/.test( key ) )
		? Object.values( value )
		: undefined;
}

const readNumber = ( value ) => {
	if ( value === null || value === '' ) {
		return null;
	}

	const isNumeric =
		typeof value === 'number' ||
		( typeof value === 'string' && NUMERIC.test( value ) );

	return isNumeric && Number.isFinite( Number( value ) )
		? Number( value )
		: UNREADABLE;
};

// A stored number with decimals is still shown in an `integer` field, but no
// edit stores one.
const readInteger = ( value ) => {
	const number = readNumber( value );

	return number === null || Number.isInteger( number ) ? number : UNREADABLE;
};

const readText = ( value ) => {
	// PHP casts `false` to an empty string.
	if ( typeof value === 'boolean' ) {
		return value ? '1' : '';
	}
	return isStringOrNumber( value ) ? String( value ) : UNREADABLE;
};

const readBoolean = ( value ) => {
	if ( TRUE_SPELLINGS.includes( value ) ) {
		return true;
	}
	return FALSE_SPELLINGS.includes( value ) ? false : UNREADABLE;
};

const READERS = {
	text: readText,
	number: readNumber,
	integer: readNumber,
	boolean: readBoolean,
	choice: ( value, { choices, numeric, textual } ) => {
		// A number or text field with choices reads as it would without them.
		if ( numeric ) {
			// A cleared number is shown as the empty choice.
			return readNumber( value ) ?? '';
		}
		if ( textual ) {
			return readText( value );
		}
		if ( typeof value === 'boolean' ) {
			return choices?.some( ( choice ) => choice.value === value )
				? value
				: UNREADABLE;
		}
		return isStringOrNumber( value )
			? matchChoice( value, choices )
			: UNREADABLE;
	},
	repeater: ( value ) => toRows( value ) ?? UNREADABLE,
	custom: ( value ) => value,
};

const EMPTY = {
	text: () => '',
	number: () => null,
	integer: () => null,
	boolean: () => false,
	choice: () => '',
	repeater: () => [],
	custom: () => undefined,
};

/**
 * What the screen shows for a stored value.
 *
 * @param {string}  kind            Kind of field, as `resolveType` gives it.
 * @param {*}       value           Stored value; `undefined` when nothing is stored.
 * @param {Object}  rules           The field's rules.
 * @param {*}       [rules.default] Declared default.
 * @param {Array}   [rules.choices] Elements of a choice.
 * @param {boolean} [rules.numeric] Whether a choice belongs to a number field.
 * @param {boolean} [rules.textual] Whether a choice belongs to a text field.
 * @return {*} The value, or the default when it cannot be read as its kind. An edit that cannot be read is given as it was typed; a list or an object among those stays held, for no check of DataForms to accept it.
 */
export function normalizeValue( kind, value, rules ) {
	if ( isHeld( value ) ) {
		return typeof value.value === 'object' ? value : value.value;
	}

	for ( const candidate of [ value, rules.default ] ) {
		if ( candidate === undefined ) {
			continue;
		}

		const read = READERS[ kind ]( candidate, rules );

		if ( read !== UNREADABLE ) {
			return read;
		}
	}

	return EMPTY[ kind ]();
}

/**
 * What an edit writes to the store.
 *
 * @param {string}  kind            Kind of field, as `resolveType` gives it.
 * @param {*}       value           Value given by the control.
 * @param {Object}  rules           The field's rules.
 * @param {Array}   [rules.choices] Elements of a choice.
 * @param {boolean} [rules.numeric] Whether a choice belongs to a number field.
 * @param {boolean} [rules.textual] Whether a choice belongs to a text field.
 * @return {*} The value to store, in the type of the field. One that cannot be read as that type is held, see `hasHeldValue`.
 */
export function toStoredValue( kind, value, { choices, numeric, textual } ) {
	const unset = value === undefined || value === null;
	const readOrHold = ( read, given = value ) => {
		const result = read( given );

		return result === UNREADABLE ? hold( given ) : result;
	};

	if ( isHeld( value ) ) {
		return value;
	}

	switch ( kind ) {
		case 'number':
		case 'integer':
			// JSON would drop `undefined`; a cleared number is `null`.
			if (
				unset ||
				( typeof value === 'number' && ! Number.isFinite( value ) )
			) {
				return null;
			}
			return readOrHold( kind === 'integer' ? readInteger : readNumber );
		case 'text':
			return unset ? '' : readOrHold( readText );
		case 'choice':
			// DataForms' select and radio hand back strings.
			if ( numeric ) {
				return readOrHold( readNumber, value ?? null );
			}
			if ( unset ) {
				return '';
			}
			return textual
				? readOrHold( readText )
				: matchChoice( value, choices );
		case 'boolean':
			// A radio or select control hands back a string such as "false".
			return readOrHold( readBoolean, value ?? null );
		default:
			return value;
	}
}

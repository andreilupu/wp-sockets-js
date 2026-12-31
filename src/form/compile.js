/**
 * A socket tree to the `fields` and `form` DataForms draws.
 *
 * DataForms keeps a flat list of fields and expresses nesting only in the form,
 * so groups are flattened into the one and kept as entries of the other.
 */

/**
 * WordPress dependencies.
 */
import { __ } from '@wordpress/i18n';

/**
 * Internal dependencies.
 */
import { asyncChoices, toElements } from '../fields/choices';
import {
	canControl,
	CONTROLS,
	isPassword,
	resolveType,
	valueKind,
} from '../fields/types';
import { hasHeldValue, normalizeValue, toStoredValue } from '../fields/values';
import { getFieldType } from '../registry';
import { warnOnce } from '../utils/warn-once';
import { CustomEdit, CustomRender } from './CustomField';
import { RepeaterEdit, RepeaterRender } from './Repeater';
import { PAGE_SCOPE } from './scope';
import { TextNumberEdit } from './TextNumberEdit';
import { UnknownField } from './UnknownField';

// The controls that list only the elements, so an empty value needs one.
const SELECT_CONTROLS = [ undefined, 'select', 'adaptiveSelect', 'combobox' ];

// The controls that give text. For a number they need `TextNumberEdit`.
const TEXT_CONTROLS = [
	'email',
	'password',
	'telephone',
	'text',
	'textarea',
	'url',
];

// DataForms has a check of its own that rejects what is not text in these.
const CHECKED_TEXT_TYPES = [ 'color', 'email' ];

const REMOVED_KEYS = [ 'grid', 'itemStyle', 'responsive' ];

const NUMERIC_TYPES = [ 'number', 'integer' ];

// DataForms' own number of decimals.
const DEFAULT_DECIMALS = 2;

const alwaysValid = () => null;

const isSocket = ( socket ) =>
	!! socket && typeof socket === 'object' && ! Array.isArray( socket );

const toSockets = ( list ) =>
	Array.isArray( list ) ? list.filter( isSocket ) : [];

const isId = ( id ) => typeof id === 'string' && id !== '';

const isGroup = ( appId, { type, children } ) =>
	( type === 'group' || ( ! type && !! children ) ) &&
	! getFieldType( appId, type );

/**
 * Resolves a socket, leaving out a control DataForms does not know, for which it
 * would silently drop the field, and one that cannot give the field's type.
 *
 * @param {string} appId  The app the socket belongs to.
 * @param {Object} socket The socket config.
 * @return {?Object} As `resolveType` gives it.
 */
const resolveField = ( appId, socket ) => {
	const definition = resolveType( appId, socket );
	const control = definition?.control ?? undefined;

	const isKnown = CONTROLS.includes( control );

	if (
		control === undefined ||
		( isKnown && canControl( control, valueKind( definition ) ) )
	) {
		return definition;
	}

	warnOnce(
		appId,
		isKnown
			? `The control "${ control }" was ignored: it cannot give a value of the field's type.`
			: `The control "${ control }" was ignored: DataForms has no control of that name.`
	);

	if ( definition.kind !== 'custom' && socket.control === control ) {
		// The type may have a control of its own.
		return resolveField( appId, { ...socket, control: undefined } );
	}
	// DataForms has no control of its own for media.
	return definition.type === 'media'
		? null
		: { ...definition, control: undefined };
};

const isSet = ( limit ) =>
	limit !== undefined && limit !== null && limit !== '';

const toNumber = ( limit ) => {
	const number = Number( limit );

	return Number.isNaN( number ) ? limit : number;
};

const getLimits = ( { maxLength, min, max }, type ) => {
	const toRange = NUMERIC_TYPES.includes( type )
		? toNumber
		: ( limit ) => limit;

	return {
		...( isSet( maxLength ) && { maxLength: toNumber( maxLength ) } ),
		...( isSet( min ) && { min: toRange( min ) } ),
		...( isSet( max ) && { max: toRange( max ) } ),
	};
};

const getFormat = ( { step }, type ) => {
	if ( type !== 'number' || ! isSet( step ) ) {
		return undefined;
	}

	// A small number is written with an exponent, as "1e-7".
	const [ digits, exponent = 0 ] = String( Number( step ) ).split( 'e' );
	const decimals =
		( digits.split( '.' )[ 1 ] ?? '' ).length - Number( exponent );
	const isPowerOfTen = digits.replace( /[0.]/g, '' ) === '1';

	return decimals > DEFAULT_DECIMALS || ( decimals > 0 && isPowerOfTen )
		? { decimals }
		: undefined;
};

/**
 * The elements of a field, and how to read the ones known now.
 *
 * @param {Object} socket     The socket config.
 * @param {Object} definition What the socket resolved to.
 * @param {Object} valueType  `numeric`, `textual` and `boolean`, as `toElements` takes them.
 * @return {{props: Object, current: Function}} `props` go on the DataForms field.
 */
const getChoices = ( socket, definition, valueType ) => {
	const { choices } = socket;
	const rules = {
		...valueType,
		emptyOption:
			definition.kind === 'choice' &&
			SELECT_CONTROLS.includes( definition.control ?? undefined ),
	};

	if ( typeof choices === 'function' ) {
		const { getElements, current } = asyncChoices( choices, rules );

		return { props: { getElements }, current };
	}
	if ( ! Array.isArray( choices ) ) {
		return { props: {}, current: () => undefined };
	}

	const elements = toElements( choices, rules );

	return { props: { elements }, current: () => elements };
};

const getComponents = ( socket, definition ) => {
	const { kind, type, control, edit, render } = definition;

	if ( kind === 'repeater' ) {
		return { Edit: RepeaterEdit, render: RepeaterRender };
	}

	const givesText =
		NUMERIC_TYPES.includes( type ) && TEXT_CONTROLS.includes( control );
	const Control = givesText ? TextNumberEdit : control ?? undefined;

	return {
		Edit: edit ? CustomEdit : Control,
		// A custom value can be a list or an object, whatever the type, and
		// DataForms cannot show one. DataForms shows a password in plain text
		// when it has choices or another type.
		render:
			render || kind === 'custom' || isPassword( socket, definition )
				? CustomRender
				: undefined,
	};
};

/**
 * The check of a number. The limits are not given to DataForms, which would set
 * them on the input: the control then changes a value beyond them, and the
 * browser counts the steps from `min`, so that it refuses values between them.
 *
 * @param {Object} socket The socket config.
 * @param {string} type   `number` or `integer`.
 * @return {(value: *) => ?string} Gives what is wrong with a value, or `null`.
 */
const createNumberCheck = ( socket, type ) => {
	const { min, max } = getLimits( socket, type );

	return ( value ) => {
		if ( value === null || value === '' ) {
			return null;
		}
		if ( type === 'integer' && ! Number.isInteger( value ) ) {
			return __( 'Value must be an integer.', 'wp-sockets' );
		}
		if ( ! Number.isFinite( value ) ) {
			return __( 'Value must be a number.', 'wp-sockets' );
		}
		// A limit that is not a number is no limit.
		if ( value < min ) {
			return __( 'Value is below the minimum.', 'wp-sockets' );
		}
		return value > max
			? __( 'Value is above the maximum.', 'wp-sockets' )
			: null;
	};
};

const compileField = ( socket, definition, scope ) => {
	const { id, readOnly } = socket;
	const { kind, type, textual } = definition ?? { kind: 'custom' };
	const storedKind = valueKind( { kind, type } );
	const valueType = {
		numeric: NUMERIC_TYPES.includes( type ),
		textual,
		boolean: kind === 'boolean',
	};
	const hasElements = !! definition && kind !== 'repeater';
	const choices = getChoices(
		hasElements ? socket : {},
		definition ?? {},
		valueType
	);

	// Read on each call: choices given as a function arrive later.
	const getRules = () => ( {
		...valueType,
		default: socket.default,
		choices: choices.current(),
	} );
	const getValue = ( { item } ) =>
		normalizeValue( storedKind, scope.get( item )[ id ], getRules() );

	const field = {
		id,
		type,
		label: socket.label ?? id,
		description: socket.description ?? socket.help,
		placeholder: socket.placeholder,
		readOnly: !! readOnly,
		...choices.props,
		getValue,
		setValue: ( { item, value } ) => {
			const stored = toStoredValue( storedKind, value, getRules() );

			// The person could not fix it, so it is refused: nothing is edited.
			return readOnly && hasHeldValue( stored )
				? {}
				: scope.set( item, { [ id ]: stored } );
		},
	};

	if ( ! definition ) {
		field.Edit = UnknownField;
		field.render = UnknownField;
	} else {
		Object.assign( field, getComponents( socket, definition ) );
		field.format = getFormat( socket, type );
	}

	// DataForms' own `elements` rule would reject an empty value.
	if ( ! definition || readOnly ) {
		// The person could not fix the value, so it must not block a save.
		field.isValid = { elements: false, custom: alwaysValid };
		return field;
	}

	const checks = [];

	if ( kind !== 'custom' && valueType.numeric ) {
		checks.push( createNumberCheck( socket, type ) );
		field.isValid = { elements: false };
	} else {
		field.isValid = { elements: false, ...getLimits( socket, type ) };
	}
	if (
		( storedKind === 'text' || textual ) &&
		! CHECKED_TEXT_TYPES.includes( type )
	) {
		checks.push( ( value ) =>
			typeof value === 'string'
				? null
				: __( 'Value must be text.', 'wp-sockets' )
		);
	}
	if ( kind === 'choice' && choices.props.elements ) {
		checks.push( ( value ) =>
			value === '' ||
			choices.props.elements.some(
				( element ) => element.value === value
			)
				? null
				: __( 'Choose one of the listed options.', 'wp-sockets' )
		);
	}
	// DataForms has a check of its own for some types, which this replaces.
	if ( checks.length ) {
		field.isValid.custom = ( item ) => {
			const value = getValue( { item } );

			return checks.reduce(
				( problem, check ) => problem ?? check( value ),
				null
			);
		};
	}
	return field;
};

/**
 * Whether a read-only field refuses a value, for not being of its type. Says so
 * in the console: only code of a plugin can have given it.
 *
 * @param {string} appId The app the field belongs to.
 * @param {Object} field The DataForms field.
 * @param {Object} edit  The `item` and the `value`, as `setValue` takes them.
 * @return {boolean} Whether it does.
 */
export const refusesValue = ( appId, field, edit ) => {
	if ( ! field.readOnly || Object.keys( field.setValue( edit ) ).length ) {
		return false;
	}
	warnOnce(
		appId,
		`A value for the read-only field "${ field.id }" was ignored: it is not of the field's type.`
	);
	return true;
};

/**
 * Hands out group ids. DataForms keeps validity by id, so a group shares its id
 * with no field and no other group.
 *
 * @param {string} appId   The app the sockets belong to.
 * @param {Array}  sockets The socket tree.
 * @return {(id: *) => string} Gives the id to use for a declared one.
 */
const createGroupIds = ( appId, sockets ) => {
	const fieldIds = new Set();
	const groupIds = new Set();
	const collect = ( list ) =>
		toSockets( list ).forEach( ( socket ) => {
			if ( isGroup( appId, socket ) ) {
				groupIds.add( socket.id );
				collect( socket.children );
			} else {
				fieldIds.add( socket.id );
			}
		} );

	collect( sockets );

	const used = new Set();
	let count = 0;

	return ( id ) => {
		if ( isId( id ) && ! fieldIds.has( id ) && ! used.has( id ) ) {
			used.add( id );
			return id;
		}

		let name;
		do {
			name = `group-${ ++count }`;
		} while ( fieldIds.has( name ) || groupIds.has( name ) );
		return name;
	};
};

const warnRemoved = ( appId, socket ) => {
	if ( socket.type === 'dataform' ) {
		warnOnce(
			appId,
			'The socket type "dataform" was removed: use a group with a layout.'
		);
	}
	if ( socket.type === 'repeater' || isGroup( appId, socket ) ) {
		REMOVED_KEYS.filter( ( key ) => socket[ key ] !== undefined ).forEach(
			( key ) =>
				warnOnce(
					appId,
					`"${ key }" on a group or repeater was removed: use a DataForms layout such as row.`
				)
		);
	}
};

/**
 * Compiles a list of sockets for DataForms.
 *
 * @param {Array}  sockets         The socket configs, groups included.
 * @param {Object} options         Options.
 * @param {string} options.appId   The app the sockets belong to.
 * @param {Object} [options.scope] Where the values live; the page by default.
 * @return {{appId: string, scope: Object, fields: Array, form: Object, byId: Object, topLevel: Array}} `byId` gives the `socket`, `definition` and `field` of each field id; `topLevel` the `socket` and form `entry` of each top-level socket drawn.
 */
export function compileSockets( sockets, { appId, scope = PAGE_SCOPE } ) {
	const fields = [];
	const byId = {};
	const fieldIds = new Set();
	const toGroupId = createGroupIds( appId, sockets );

	const compileGroup = ( socket ) => {
		const { label, description, help, layout } = socket;
		const id = toGroupId( socket.id );
		const children = compileList( socket.children ).map(
			( { entry } ) => entry
		);

		return children.length
			? {
					id,
					label,
					description: description ?? help,
					// DataForms ignores a bare name.
					layout:
						typeof layout === 'string'
							? { type: layout }
							: layout ?? { type: 'regular' },
					children,
			  }
			: undefined;
	};

	const compileEntry = ( socket ) => {
		if ( ! getFieldType( appId, socket.type ) ) {
			warnRemoved( appId, socket );
		}
		if ( isGroup( appId, socket ) ) {
			return compileGroup( socket );
		}

		const { id, type } = socket;

		if ( ! isId( id ) ) {
			warnOnce(
				appId,
				`A field of type "${ type }" was skipped: it needs an "id".`
			);
			return undefined;
		}
		if ( fieldIds.has( id ) ) {
			warnOnce(
				appId,
				`A field of type "${ type }" was skipped: the id "${ id }" is already used.`
			);
			return undefined;
		}

		const definition = resolveField( appId, socket );
		const field = compileField( socket, definition, scope );

		fieldIds.add( id );
		fields.push( field );
		byId[ id ] = { socket, definition, field };
		return id;
	};

	const compileList = ( list ) =>
		toSockets( list )
			.map( ( socket ) => ( { socket, entry: compileEntry( socket ) } ) )
			.filter( ( { entry } ) => entry !== undefined );

	const topLevel = compileList( sockets );

	return {
		appId,
		scope,
		fields,
		form: {
			layout: { type: 'regular', labelPosition: 'top' },
			fields: topLevel.map( ( { entry } ) => entry ),
		},
		byId,
		topLevel,
	};
}

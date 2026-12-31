/**
 * WordPress dependencies.
 */
import { useFormValidity } from '@wordpress/dataviews';
import { useMemo, useReducer, useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

/**
 * Internal dependencies.
 */
import { hasHeldValue } from '../fields/values';
import { compileSockets } from './compile';
import { FormContext } from './context';
import { createFieldStore } from './fieldStore';
import { buildValidation } from './validation';

/**
 * Compiles a page's sockets and gives the form's state to what draws it.
 *
 * @param {Object} props          The component props.
 * @param {string} props.appId    The app the page belongs to.
 * @param {Array}  props.sockets  The socket configs.
 * @param {Object} props.store    The page's store.
 * @param {Object} props.children What draws the form.
 * @return {Object} The rendered children.
 */
export function FormProvider( { appId, sockets, store, children } ) {
	const compiled = useMemo(
		() => compileSockets( sockets, { appId } ),
		[ appId, sockets ]
	);

	// The edits the store must not get, by field id: something in them cannot be
	// read as its field's type. The page is invalid while there are any. One of a
	// field that has become read-only is given up: nobody could fix it.
	const held = useRef( new Map() );
	const isHeld = ( { id, readOnly } ) => ! readOnly && held.current.has( id );
	const [ , render ] = useReducer( ( count ) => count + 1, 0 );

	const setSettings = ( edits ) => {
		const ready = {};

		Object.entries( edits ).forEach( ( [ id, value ] ) => {
			if ( hasHeldValue( value ) ) {
				held.current.set( id, value );
			} else {
				held.current.delete( id );
				ready[ id ] = value;
			}
		} );
		if ( Object.keys( ready ).length ) {
			store.setSettings( ready );
		}
		// The store does not know of a value that is held, or no longer is.
		render();
	};

	// The raw stored values: each compiled field reads its own from them. Built
	// on each call, so an event handler sees what it has just written.
	const getItem = () =>
		Object.fromEntries(
			compiled.fields.map( ( field ) => [
				field.id,
				isHeld( field )
					? held.current.get( field.id )
					: store.getSetting( field.id ),
			] )
		);
	const data = getItem();

	const validation = buildValidation( compiled, data );
	const { validity, isValid: isAccepted } = useFormValidity(
		data,
		validation.fields,
		validation.form
	);

	// The checks can accept a value that is held, when its field has changed since
	// it was typed. It is still not in the store, so the page must say so.
	const heldFields = compiled.fields.filter( isHeld );
	const isMissed = isAccepted && heldFields.length > 0;
	const custom = {
		type: 'invalid',
		message: __( 'Enter this value again.', 'wp-sockets' ),
	};

	const form = {
		appId,
		store,
		compiled,
		fieldStore: createFieldStore( {
			compiled,
			getItem,
			store: { setSettings },
			parent: store,
		} ),
		getItem,
		data,
		validity: isMissed
			? Object.fromEntries(
					heldFields.map( ( { id } ) => [ id, { custom } ] )
			  )
			: validity,
		isValid: isAccepted && ! isMissed,
		hasUnsavedEdits: store.hasUnsavedEdits || heldFields.length > 0,
		onChange: setSettings,
	};

	return (
		<FormContext.Provider value={ form }>{ children }</FormContext.Provider>
	);
}

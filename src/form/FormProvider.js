/**
 * WordPress dependencies.
 */
import { useFormValidity } from '@wordpress/dataviews';
import { useMemo, useReducer, useRef } from '@wordpress/element';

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
	// read as its field's type. The page is invalid while there are any.
	const held = useRef( new Map() );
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
			compiled.fields.map( ( { id } ) => [
				id,
				held.current.has( id )
					? held.current.get( id )
					: store.getSetting( id ),
			] )
		);
	const data = getItem();

	const validation = buildValidation( compiled, data );
	const { validity, isValid } = useFormValidity(
		data,
		validation.fields,
		validation.form
	);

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
		validity,
		isValid,
		hasUnsavedEdits:
			store.hasUnsavedEdits ||
			compiled.fields.some( ( { id } ) => held.current.has( id ) ),
		onChange: setSettings,
	};

	return (
		<FormContext.Provider value={ form }>{ children }</FormContext.Provider>
	);
}

/**
 * WordPress dependencies.
 */
import { useFormValidity } from '@wordpress/dataviews';
import { useMemo } from '@wordpress/element';

/**
 * Internal dependencies.
 */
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

	// The raw stored values: each compiled field reads its own from them. Built
	// on each call, so an event handler sees what it has just written.
	const getItem = () =>
		Object.fromEntries(
			compiled.fields.map( ( { id } ) => [ id, store.getSetting( id ) ] )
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
			store,
			parent: store,
		} ),
		getItem,
		data,
		validity,
		isValid,
		onChange: ( edits ) => store.setSettings( edits ),
	};

	return (
		<FormContext.Provider value={ form }>{ children }</FormContext.Provider>
	);
}

import { createSocketsWpRoot } from '@andreilupu/wp-sockets-js';
import '@andreilupu/wp-sockets-js/style.css';
import { useEffect, useReducer, useRef } from '@wordpress/element';

const readAnswer = async ( response ) => {
	if ( ! response.ok ) {
		throw new Error( `The server answered ${ response.status }.` );
	}
	const values = await response.json();

	// PHP sends an empty array of values as `[]`, not as `{}`.
	return Array.isArray( values ) ? {} : values;
};

const isSame = ( a, b ) => JSON.stringify( a ) === JSON.stringify( b );

// A store is a React hook. It receives the app id and the page's `storeOptions`.
function useMyStore( appId, { url } ) {
	const [ , render ] = useReducer( ( count ) => count + 1, 0 );

	// The values are kept in a ref and not in React state, so that a value can be
	// read back in the same event handler that wrote it.
	const { current: page } = useRef( {
		isLoading: true,
		loadError: null,
		stored: {},
		edits: {},
		// While a save is pending: what was edited since it was sent.
		editedDuringSave: null,
	} );

	useEffect( () => {
		let isCurrent = true;

		const load = async () => {
			let stored = {};
			let loadError = null;

			try {
				stored = await readAnswer( await window.fetch( url ) );
			} catch ( error ) {
				loadError = error;
			}
			// React's strict mode loads twice. Only the last load counts.
			if ( isCurrent ) {
				Object.assign( page, { stored, loadError, isLoading: false } );
				render();
			}
		};

		load();
		return () => {
			isCurrent = false;
		};
	}, [ page, url ] );

	const hasValues = ! page.isLoading && ! page.loadError;

	const setSettings = ( values ) => {
		if ( ! hasValues ) {
			return;
		}
		Object.assign( page.edits, values );
		if ( page.editedDuringSave ) {
			Object.assign( page.editedDuringSave, values );
		}
		render();
	};

	const saveSettings = async () => {
		if ( ! hasValues || page.editedDuringSave ) {
			return false;
		}

		page.editedDuringSave = {};
		render();
		try {
			page.stored = await readAnswer(
				await window.fetch( url, {
					method: 'POST',
					body: JSON.stringify( page.edits ),
				} )
			);
			// What was sent is stored now. What was edited since is not.
			page.edits = page.editedDuringSave;
			return true;
		} finally {
			page.editedDuringSave = null;
			render();
		}
	};

	return {
		isLoading: page.isLoading,
		loadError: page.loadError,
		getSetting: ( id ) => ( { ...page.stored, ...page.edits } )[ id ],
		setSetting: ( id, value ) => setSettings( { [ id ]: value } ),
		setSettings,
		saveSettings,
		isSaving: !! page.editedDuringSave,
		hasUnsavedEdits: Object.keys( page.edits ).some(
			( id ) => ! isSame( page.edits[ id ], page.stored[ id ] )
		),
	};
}

createSocketsWpRoot( 'my_plugin', {
	title: 'My Plugin',
	withSaveButton: true,
	store: useMyStore,
	storeOptions: { url: window.myPluginSettingsUrl },
	sockets: [
		{ id: 'shop_name', type: 'text', label: 'Shop name', maxLength: 60 },
		{ id: 'low_stock', type: 'integer', label: 'Low stock at', min: 0 },
	],
} );

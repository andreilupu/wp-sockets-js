/**
 * WordPress dependencies.
 */
import apiFetch from '@wordpress/api-fetch';
import { useEffect, useReducer, useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

/**
 * Reads an answer of the route as the page's values.
 *
 * @param {*} answer The body of the answer.
 * @return {Object} The values. PHP sends an empty object as `[]`.
 */
function toValues( answer ) {
	if ( Array.isArray( answer ) ) {
		return {};
	}
	if ( ! answer || typeof answer !== 'object' ) {
		throw new Error(
			__( 'The server did not answer with settings.', 'wp-sockets' )
		);
	}
	return answer;
}

/**
 * What the store holds for one path.
 *
 * @param {string} [path] The REST path.
 * @return {Object} The state before anything is loaded.
 */
const createPage = ( path ) => ( {
	path,
	stored: {},
	edits: {},
	// One object per save under way, with what was written since it was sent.
	saves: new Set(),
	// How many loads were started. Only the latest one counts.
	loads: 0,
	isLoading: !! path,
	loadError: path
		? null
		: new Error( __( 'This store needs a path.', 'wp-sockets' ) ),
} );

/**
 * Drops the edits that equal what is stored. It waits while a save is under
 * way: what is stored is about to change.
 *
 * @param {Object} page The state of one path.
 */
function dropUndone( page ) {
	if ( page.saves.size ) {
		return;
	}
	Object.keys( page.edits ).forEach( ( id ) => {
		if (
			JSON.stringify( page.edits[ id ] ) ===
			JSON.stringify( page.stored[ id ] )
		) {
			delete page.edits[ id ];
		}
	} );
}

/**
 * Keeps a page's values behind a REST path of your own, and saves only what was
 * changed, so that a save does not undo what someone else changed meanwhile.
 * Start here when you write a store.
 *
 * The route answers a `GET` with the object of values. It takes the changed
 * values as a `POST` and answers with all the values it then stores.
 *
 * @param {string} appId        The app id; the path already says whose values these are.
 * @param {Object} options      The page's `storeOptions`.
 * @param {string} options.path The REST path.
 * @return {Object} The store.
 */
export function useRestStore( appId, { path } = {} ) {
	// The values live in a ref, so that `getSetting` is current inside one event
	// handler. `render` shows each change on the screen.
	const [ , render ] = useReducer( ( count ) => count + 1, 0 );
	const ref = useRef();

	// A new path starts over. What is still on its way for the old path changes
	// an object that nothing reads any more.
	if ( ! ref.current || ref.current.path !== path ) {
		ref.current = createPage( path );
	}
	const page = ref.current;

	useEffect( () => {
		const load = async () => {
			const id = ++page.loads;
			let stored = {};
			let loadError = null;

			try {
				stored = toValues( await apiFetch( { path: page.path } ) );
			} catch ( error ) {
				loadError = error;
			}
			// Strict mode loads twice, and the answers can arrive in any order.
			if ( id !== page.loads ) {
				return;
			}
			page.stored = stored;
			page.loadError = loadError;
			page.isLoading = false;
			render();
		};

		if ( page.path ) {
			load();
		}
	}, [ page ] );

	// The page can be neither edited nor saved before its values are there.
	const canWrite = () => ! page.isLoading && ! page.loadError;

	const setSettings = ( settings ) => {
		if ( ! canWrite() ) {
			return;
		}
		Object.assign( page.edits, settings );
		page.saves.forEach( ( written ) => Object.assign( written, settings ) );
		dropUndone( page );
		render();
	};

	const saveSettings = async () => {
		if ( ! canWrite() ) {
			return false;
		}

		const data = { ...page.edits };

		if ( ! Object.keys( data ).length ) {
			return true;
		}

		const written = {};

		page.saves.add( written );
		render();
		try {
			page.stored = toValues(
				await apiFetch( { path: page.path, method: 'POST', data } )
			);
			// What was sent is stored now; what was written since is not.
			page.edits = { ...written };
			return true;
		} finally {
			page.saves.delete( written );
			dropUndone( page );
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
		isSaving: page.saves.size > 0,
		hasUnsavedEdits: Object.keys( page.edits ).length > 0,
	};
}

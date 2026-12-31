/**
 * WordPress dependencies.
 */
import { useReducer } from '@wordpress/element';

const COUNTED = [ 'setSetting', 'setSettings', 'saveSettings' ];

/**
 * A store that keeps its values in memory and meets the store contract.
 *
 * The values live outside React, so `getSetting` is current inside one event
 * handler, and every write re-renders the page, as the real stores do.
 *
 * @param {Object} [initial]   Stored values.
 * @param {Object} [overrides] Keys of the store to replace.
 * @return {{useStore: Function, getValues: Function, calls: Object}} The hook, the current values and how often each writing function was called, overridden ones included.
 */
export function createMemoryStore( initial = {}, overrides = {} ) {
	const calls = { setSetting: 0, setSettings: 0, saveSettings: 0 };
	let values = initial;
	let saved = initial;

	const useStore = () => {
		const [ , rerender ] = useReducer( ( count ) => count + 1, 0 );
		const edit = ( edits ) => {
			values = { ...values, ...edits };
			rerender();
		};

		const store = {
			isLoading: false,
			loadError: undefined,
			isSaving: false,
			hasUnsavedEdits: values !== saved,
			getSetting: ( id ) => values[ id ],
			setSetting: ( id, value ) => edit( { [ id ]: value } ),
			setSettings: edit,
			saveSettings: async () => {
				saved = values;
				rerender();
				return true;
			},
			...overrides,
		};

		COUNTED.forEach( ( name ) => {
			const original = store[ name ];

			store[ name ] = ( ...args ) => {
				calls[ name ]++;
				return original( ...args );
			};
		} );
		return store;
	};

	return { useStore, getValues: () => values, calls };
}

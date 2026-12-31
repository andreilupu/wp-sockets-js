/**
 * Internal dependencies.
 */
import { releaseValue } from '../fields/values';
import { refusesValue } from './compile';

/**
 * Reads and writes settings by id, as the screen shows them.
 *
 * A field of the form goes through its own `getValue` and `setValue`, so its
 * default and stored spelling are handled as in its control. Any other id goes
 * to the parent as it is.
 *
 * @param {Object}   options          Options.
 * @param {Object}   options.compiled The compiled form.
 * @param {Function} options.getItem  Gives the current item of the form.
 * @param {Object}   options.store    Where the edits of the item are written.
 * @param {Object}   options.parent   Where ids that are not fields are read and written.
 * @return {{getSetting: Function, setSetting: Function, setSettings: Function}} The field store.
 */
export function createFieldStore( { compiled, getItem, store, parent } ) {
	const getField = ( id ) =>
		Object.prototype.hasOwnProperty.call( compiled.byId, id )
			? compiled.byId[ id ].field
			: undefined;

	const setSettings = ( map ) => {
		let item = getItem();
		const edits = {};
		const others = {};

		Object.entries( map ).forEach( ( [ id, value ] ) => {
			const field = getField( id );

			if ( ! field ) {
				others[ id ] = value;
				return;
			}

			if ( refusesValue( compiled.appId, field, { item, value } ) ) {
				return;
			}

			// Fields can share one key of the item, so each builds on the last.
			const patch = field.setValue( { item, value } );
			item = { ...item, ...patch };
			Object.assign( edits, patch );
		} );

		if ( Object.keys( edits ).length ) {
			store.setSettings( edits );
		}
		if ( Object.keys( others ).length ) {
			parent.setSettings( others );
		}
	};

	return {
		getSetting: ( id ) => {
			const field = getField( id );

			return field
				? releaseValue( field.getValue( { item: getItem() } ) )
				: parent.getSetting( id );
		},
		setSetting: ( id, value ) => setSettings( { [ id ]: value } ),
		setSettings,
	};
}

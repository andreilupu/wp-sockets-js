/**
 * Field types, stores and section layouts, kept per app id.
 *
 * They live in module state and not in WordPress hooks, so one plugin's
 * registration never reaches another plugin's page. The getters return only
 * what was registered: built-ins are not known here.
 */

/**
 * Internal dependencies.
 */
import { warnOnce } from './utils/warn-once';

const apps = new Map();

const getApp = ( appId ) => {
	if ( ! apps.has( appId ) ) {
		apps.set( appId, {
			fieldTypes: new Map(),
			stores: new Map(),
			sectionLayouts: new Map(),
		} );
	}
	return apps.get( appId );
};

/**
 * Registers a field type for one app, replacing any earlier one of that name.
 *
 * @param {string}   appId                The app the type belongs to.
 * @param {string}   name                 The socket type it draws.
 * @param {Object}   definition           At least one of `edit`, `control` and `type`.
 * @param {Function} [definition.edit]    Component that edits the value.
 * @param {Function} [definition.render]  Component that shows the value.
 * @param {string}   [definition.type]    DataForms type to read, validate and format as.
 * @param {string}   [definition.control] Built-in DataForms control to use.
 */
export function registerFieldType( appId, name, definition ) {
	if ( ! definition?.edit && ! definition?.control && ! definition?.type ) {
		warnOnce(
			appId,
			`The field type "${ name }" was not registered: it needs "edit", "control" or "type".`
		);
		return;
	}
	getApp( appId ).fieldTypes.set( name, definition );
}

/**
 * Registers a store for one app, replacing any earlier one of that name.
 *
 * @param {string}   appId    The app the store belongs to.
 * @param {string}   name     The name used in the `store` page option.
 * @param {Function} useStore The store hook.
 */
export function registerStore( appId, name, useStore ) {
	if ( ! useStore ) {
		warnOnce(
			appId,
			`The store "${ name }" was not registered: it needs a hook.`
		);
		return;
	}
	getApp( appId ).stores.set( name, useStore );
}

/**
 * Registers a section layout for one app, replacing any earlier one of that name.
 *
 * @param {string}   appId     The app the layout belongs to.
 * @param {string}   name      The name used in the `sections` page option.
 * @param {Function} Component The layout component.
 */
export function registerSectionLayout( appId, name, Component ) {
	if ( ! Component ) {
		warnOnce(
			appId,
			`The section layout "${ name }" was not registered: it needs a component.`
		);
		return;
	}
	getApp( appId ).sectionLayouts.set( name, Component );
}

export const getFieldType = ( appId, name ) =>
	apps.get( appId )?.fieldTypes.get( name );

export const getStore = ( appId, name ) =>
	apps.get( appId )?.stores.get( name );

export const getSectionLayout = ( appId, name ) =>
	apps.get( appId )?.sectionLayouts.get( name );

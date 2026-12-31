/**
 * The types of the public API, written by hand. The build copies this file to
 * `dist/`. Where the package takes any value, so do these types.
 */

import type { ComponentType, ReactElement, ReactNode } from 'react';

/** One item of a page's config. */
export interface Socket {
	id?: string;
	type?: string;
	label?: string;
	description?: string;
	/** What a group or a repeater holds. */
	children?: readonly Socket[];
	/** The other keys of its type, and any of your own. */
	[ key: string ]: any;
}

/** Where the values of a page are kept. */
export interface Store {
	isLoading: boolean;
	/** Empty unless loading failed. */
	loadError?: unknown;
	/** Gives `undefined` when nothing is stored. */
	getSetting: ( id: string ) => unknown;
	setSetting: ( id: string, value: any ) => void;
	setSettings: ( values: Record< string, any > ) => void;
	/** Resolves to something truthy when the edits were saved. */
	saveSettings: () => Promise< unknown >;
	isSaving: boolean;
	hasUnsavedEdits: boolean;
}

/** A React hook. It gets the page's `storeOptions`, `{}` when there are none. */
export type StoreHook = ( appId: string, storeOptions: any ) => Store;

export interface PageOptions {
	sockets?: readonly Socket[];
	title?: string;
	/** `option` (default), `user`, `rest`, a registered name, or a hook. */
	store?: string | StoreHook;
	storeOptions?: Record< string, any >;
	/** `stack` (default), `tabs`, or a registered name. */
	sections?: string;
	withSaveButton?: boolean;
	autosave?: boolean;
	savedMessage?: ReactNode;
	saveErrorMessage?: ReactNode;
}

/** What the `render` of a field type receives. */
export interface FieldRenderProps< Value = any, Config = Socket > {
	socket: Config;
	/**
	 * The stored value or the default. With a `type` declared it is read as that
	 * type: `null` for a number that is cleared or not stored, `''` for such a
	 * text. Without a `type` it is as stored, `undefined` when there is none.
	 */
	value?: Value;
}

/** What the `edit` of a field type receives. */
export interface FieldEditProps< Value = any, Config = Socket >
	extends FieldRenderProps< Value, Config > {
	/** Send `null` to clear a number, so give `number | null` as its `Value`. */
	onChange: ( value: Value ) => void;
	/** One entry for each check that failed. */
	validity?: Record< string, { type: string; message?: string } | undefined >;
}

/** Needs at least one of `edit`, `type` and `control`. */
export interface FieldType {
	edit?: ComponentType< FieldEditProps< any, any > >;
	render?: ComponentType< FieldRenderProps< any, any > >;
	/** The DataForms type: how the value is read, checked and formatted. */
	type?: string;
	control?: string;
}

export interface Section {
	id: string;
	label: string;
	description: string;
	/** The group's config; `{}` for a run of fields outside groups. */
	socket: Socket;
}

/** What a section layout receives. */
export interface SectionLayoutProps {
	sections: Section[];
	renderSection: ( section: Section ) => ReactElement;
}

export function createSocketsWpRoot(
	id: string,
	options?: PageOptions & { selector?: string }
): void;

export function SocketsWpApp( props: {
	id: string;
	options?: PageOptions;
	sockets?: readonly Socket[];
} ): ReactElement;

export function registerFieldType(
	appId: string,
	name: string,
	definition: FieldType
): void;

export function registerStore(
	appId: string,
	name: string,
	useStore: StoreHook
): void;

export function registerSectionLayout(
	appId: string,
	name: string,
	Component: ComponentType< SectionLayoutProps >
): void;

/**
 * The value is the one the screen shows. A number that is cleared, or that has
 * neither a stored value nor a default, is `null`: give `number | null` as its
 * `Value`. Outside a page there is no value, nothing is written, and the third
 * item is `null`.
 */
export function useSocketValue< Value = unknown >(
	id: string
): [
	value: Value | undefined,
	setValue: ( value: Value ) => void,
	settings: Pick< Store, 'getSetting' | 'setSetting' | 'setSettings' > | null,
];

export function useOptionStore( appId: string ): Store;

export function useUserStore( appId: string ): Store;

export function useRestStore( appId: string, options: { path: string } ): Store;

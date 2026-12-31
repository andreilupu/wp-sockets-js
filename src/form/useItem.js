/**
 * WordPress dependencies.
 */
import { useRef } from '@wordpress/element';

/**
 * How an `Edit` of this package reads and writes the item it was given.
 *
 * Normally that is the form's own item. A panel modal gives a draft instead,
 * which DataForms keeps to itself and which is as old as the last render. So
 * the latest draft is kept here, for a second write in the same handler to
 * build on the first.
 *
 * @param {Object}   form     The form the field is in.
 * @param {Object}   data     The item the field was given.
 * @param {Function} onChange Takes the edited part of that item.
 * @return {{data: Object, getItem: Function, onChange: Function}} The item as of this render, how to get the latest one, and how to edit it.
 */
export function useItem( form, data, onChange ) {
	const draft = useRef();
	draft.current = data;

	return data === form.data
		? { data, getItem: form.getItem, onChange }
		: {
				data,
				getItem: () => draft.current,
				onChange: ( edits ) => {
					draft.current = { ...draft.current, ...edits };
					onChange( edits );
				},
		  };
}

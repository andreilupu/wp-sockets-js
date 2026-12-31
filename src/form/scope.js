/**
 * Where the values of a set of fields live inside the item DataForms is given.
 *
 * `get` returns the object that holds the raw values, and `set` the partial
 * item to hand to `onChange`. On the page the item is that object.
 */
export const PAGE_SCOPE = {
	get: ( item ) => item,
	set: ( item, patch ) => patch,
};

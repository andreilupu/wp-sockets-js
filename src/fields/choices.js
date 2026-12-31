/**
 * A socket's `choices` as DataForms `elements`.
 */

const toElement = ( choice ) => {
	const { value, label } =
		choice !== null && typeof choice === 'object'
			? choice
			: { value: choice };

	return { value, label: String( label ?? value ) };
};

/**
 * @param {*} choices Plain values or `{ value, label }` objects.
 * @return {Array<{value: *, label: string}>} The elements; none unless given a list.
 */
export const toElements = ( choices ) =>
	Array.isArray( choices ) ? choices.map( toElement ) : [];

const resolvers = new WeakMap();

/**
 * Wraps a `choices` function that returns a promise. The result is kept per
 * function, so DataForms is given the same `getElements` on every render.
 *
 * @param {Function} fn Returns the choices, or a promise of them.
 * @return {{getElements: () => Promise<Array>, current: () => Array}} `current` gives the last elements resolved.
 */
export function asyncChoices( fn ) {
	if ( ! resolvers.has( fn ) ) {
		let elements = [];

		resolvers.set( fn, {
			getElements: async () => {
				elements = toElements( await fn() );
				return elements;
			},
			current: () => elements,
		} );
	}
	return resolvers.get( fn );
}

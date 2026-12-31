/**
 * A socket's `choices` as DataForms `elements`.
 */

/**
 * Internal dependencies.
 */
import { toChoiceValue } from './values';

const toElement = ( choice, rules ) => {
	const { value, label } =
		choice !== null && typeof choice === 'object'
			? choice
			: { value: choice };

	return {
		value: toChoiceValue( value, rules ),
		label: String( label ?? value ),
	};
};

/**
 * @param {*}       choices         Plain values or `{ value, label }` objects.
 * @param {Object}  [rules]         The field's rules, when its own type decides that of its values.
 * @param {boolean} [rules.numeric] Whether the field holds a number.
 * @param {boolean} [rules.textual] Whether the field holds text.
 * @return {Array<{value: *, label: string}>} The elements; none unless given a list.
 */
export const toElements = ( choices, rules = {} ) =>
	Array.isArray( choices )
		? choices.map( ( choice ) => toElement( choice, rules ) )
		: [];

const resolvers = new WeakMap();

/**
 * Wraps a `choices` function that returns a promise. The result is kept per
 * function and value type, so DataForms is given the same `getElements` on
 * every render.
 *
 * @param {Function} fn      Returns the choices, or a promise of them.
 * @param {Object}   [rules] As for `toElements`.
 * @return {{getElements: () => Promise<Array>, current: () => Array}} `current` gives the last elements resolved.
 */
export function asyncChoices( fn, rules = {} ) {
	if ( ! resolvers.has( fn ) ) {
		resolvers.set( fn, new Map() );
	}

	const byType = resolvers.get( fn );
	const type = [ !! rules.numeric, !! rules.textual ].join();

	if ( ! byType.has( type ) ) {
		let elements = [];

		byType.set( type, {
			getElements: async () => {
				elements = toElements( await fn(), rules );
				return elements;
			},
			current: () => elements,
		} );
	}
	return byType.get( type );
}

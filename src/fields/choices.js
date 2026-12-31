/**
 * A socket's `choices` as DataForms `elements`.
 */

/**
 * Internal dependencies.
 */
import { toChoiceValue } from './values';

const EMPTY_OPTION = { value: '', label: '—' };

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
 * @param {*}       choices             Plain values or `{ value, label }` objects.
 * @param {Object}  [rules]             The field's rules, when its own type decides that of its values.
 * @param {boolean} [rules.numeric]     Whether the field holds a number.
 * @param {boolean} [rules.textual]     Whether the field holds text.
 * @param {boolean} [rules.boolean]     Whether the field holds a boolean.
 * @param {boolean} [rules.emptyOption] Whether to put an empty option first, unless a choice is empty itself.
 * @return {Array<{value: *, label: string}>} The elements; none unless given a list.
 */
export const toElements = ( choices, rules = {} ) => {
	if ( ! Array.isArray( choices ) ) {
		return [];
	}

	const elements = choices.map( ( choice ) => toElement( choice, rules ) );

	return rules.emptyOption && ! elements.some( ( { value } ) => value === '' )
		? [ EMPTY_OPTION, ...elements ]
		: elements;
};

const resolvers = new WeakMap();

/**
 * Wraps a `choices` function that returns a promise. The result is kept per
 * function and rules, so DataForms is given the same `getElements` on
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

	const byRules = resolvers.get( fn );
	const key = [
		rules.numeric,
		rules.textual,
		rules.boolean,
		rules.emptyOption,
	]
		.map( Boolean )
		.join();

	if ( ! byRules.has( key ) ) {
		let elements = [];

		byRules.set( key, {
			getElements: async () => {
				elements = toElements( await fn(), rules );
				return elements;
			},
			current: () => elements,
		} );
	}
	return byRules.get( key );
}

/**
 * Interpret a stored setting as a boolean.
 *
 * WordPress options routinely hold `"1"` and `"0"` strings rather than real
 * booleans, and a plain truthiness check gets the second one exactly wrong:
 * `"0"` is falsy in PHP but truthy in JavaScript, so a checkbox reading it
 * directly renders as *checked* for a setting that is off. The same applies to
 * the `"off"` / `"false"` spellings that older forms wrote.
 *
 * Only strings are special-cased; everything else keeps normal truthiness, so
 * real booleans, numbers and `undefined` behave as expected.
 *
 * @param {*} value Stored value.
 * @return {boolean} Whether the setting is on.
 */
export const toBoolean = ( value ) => {
	if ( typeof value === 'string' ) {
		const normalized = value.trim().toLowerCase();

		if ( '' === normalized ) {
			return false;
		}

		return ! [ '0', 'false', 'off', 'no' ].includes( normalized );
	}

	return !! value;
};

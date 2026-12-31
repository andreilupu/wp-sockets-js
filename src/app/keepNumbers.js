/**
 * Keeps the number control of DataForms from changing a value by itself.
 *
 * The control rounds its value to its step when the person presses Enter, and
 * when they leave an input that the browser calls invalid, as it is while it has
 * a message. It does so whether or not anything was typed, so that a visit alone
 * would write to the store.
 */

/**
 * Tells the number control of DataForms from an input of a plugin's own
 * component.
 *
 * @param {HTMLElement} input A form control.
 * @return {boolean} Whether it is one.
 */
export const isNumberControl = ( input ) =>
	input.type === 'number' &&
	!! input.closest( '.dataviews-validated-control' );

// What was taken off the input that is being left.
const relaxed = new WeakMap();

/**
 * Event handlers for an element around the form. React's events also reach it
 * from a modal, which is elsewhere in the document.
 */
export const keepNumbers = {
	// Before the control handles the event: the input is valid.
	onBlurCapture: ( { target } ) => {
		if ( isNumberControl( target ) ) {
			const { step, validity, validationMessage } = target;

			relaxed.set( target, {
				step,
				message: validity.customError ? validationMessage : '',
			} );
			target.step = 'any';
			target.setCustomValidity( '' );
		}
	},
	// After it: the input is as it was.
	onBlur: ( { target } ) => {
		if ( relaxed.has( target ) ) {
			const { step, message } = relaxed.get( target );

			relaxed.delete( target );
			target.step = step;
			target.setCustomValidity( message );
		}
	},
	onKeyDownCapture: ( event ) => {
		if ( event.key === 'Enter' && isNumberControl( event.target ) ) {
			event.stopPropagation();
		}
	},
};

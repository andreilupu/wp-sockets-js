/* eslint-disable jsdoc/require-param, jsdoc/require-param-type, jsdoc/require-param-description */
/**
 * Lightweight stand-ins for the `@wordpress/components` controls.
 *
 * The real package resolves to megabytes of TypeScript source that Jest would
 * have to transform on every run, and its rendering is upstream's concern rather
 * than this framework's. These mocks reproduce the contract the sockets depend
 * on — a labelled control, a `value`/`checked` prop, and an `onChange` receiving
 * the new value — so the tests assert what this framework does: which value is
 * read from the data helper, and what is written back.
 *
 * Labels wrap their control, so `getByLabelText()` works whether the socket
 * labels via `BaseControl` (as the text and textarea sockets do) or passes
 * `label` straight to the control (as the number socket does).
 *
 * Rendering with the real components is covered separately, by exercising the
 * built bundles in actual WordPress installs.
 */

/**
 * WordPress dependencies.
 */
import { createElement } from '@wordpress/element';

/**
 * Associate a label with its control by nesting, when there is a label.
 *
 * @param {string} label   Label text.
 * @param {Object} control Control element.
 * @param {string} [help]  Help text.
 * @return {Object} Element.
 */
const labelled = ( label, control, help ) => {
	const helpNode = help ? createElement( 'p', null, help ) : null;

	if ( ! label ) {
		return createElement( 'div', null, control, helpNode );
	}

	return createElement(
		'div',
		null,
		createElement( 'label', null, label, control ),
		helpNode
	);
};

export const BaseControl = ( { label, help, children } ) =>
	labelled( label, children, help );

export const TextControl = ( {
	label,
	value,
	onChange,
	type = 'text',
	help,
} ) =>
	labelled(
		label,
		createElement( 'input', {
			type,
			value: value ?? '',
			onChange: ( event ) => onChange( event.target.value ),
		} ),
		help
	);

export const TextareaControl = ( { label, value, onChange, help } ) =>
	labelled(
		label,
		createElement( 'textarea', {
			value: value ?? '',
			onChange: ( event ) => onChange( event.target.value ),
		} ),
		help
	);

export const CheckboxControl = ( { label, checked, onChange, help } ) =>
	labelled(
		label,
		createElement( 'input', {
			type: 'checkbox',
			checked: !! checked,
			onChange: ( event ) => onChange( event.target.checked ),
		} ),
		help
	);

export const SelectControl = ( {
	label,
	value,
	options = [],
	onChange,
	help,
} ) =>
	labelled(
		label,
		createElement(
			'select',
			{
				value: value ?? '',
				onChange: ( event ) => onChange( event.target.value ),
			},
			options.map( ( option ) =>
				createElement(
					'option',
					{ key: option.value, value: option.value },
					option.label
				)
			)
		),
		help
	);

/**
 * `__experimentalInputControl`; the number socket passes `label` and `type`.
 * @param root0
 * @param root0.label
 * @param root0.value
 * @param root0.onChange
 * @param root0.type
 * @param root0.help
 */
export const __experimentalInputControl = ( {
	label,
	value,
	onChange,
	type = 'text',
	help,
} ) =>
	labelled(
		label,
		createElement( 'input', {
			type,
			value: value ?? '',
			onChange: ( event ) => onChange( event.target.value ),
		} ),
		help
	);

export const __experimentalNumberControl = ( props ) =>
	__experimentalInputControl( { ...props, type: 'number' } );

export const __experimentalGrid = ( { children } ) =>
	createElement( 'div', null, children );
export const __experimentalHStack = ( { children } ) =>
	createElement( 'div', null, children );
export const __experimentalVStack = ( { children } ) =>
	createElement( 'div', null, children );
export const Button = ( { children, onClick, disabled } ) =>
	createElement( 'button', { onClick, disabled }, children );
export const Spinner = () => createElement( 'span', null, 'loading' );
export const Panel = ( { children } ) => createElement( 'div', null, children );
export const PanelBody = ( { children } ) =>
	createElement( 'div', null, children );

export const Notice = ( { status, children, onRemove, className } ) =>
	createElement(
		'div',
		{ role: 'status', 'data-status': status, className },
		children,
		createElement(
			'button',
			{ type: 'button', onClick: onRemove },
			'Dismiss'
		)
	);

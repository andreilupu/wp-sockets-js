/**
 * WordPress dependencies.
 */
import { DataForm } from '@wordpress/dataviews';
import { useContext, useState } from '@wordpress/element';

/**
 * Internal dependencies.
 */
import { FormContext } from './context';

/**
 * Edits a number with a control that gives text. It keeps the text while that
 * reads as the field's value: a number has no `1.` or `1.0`, and without them
 * nobody could type `1.05`.
 *
 * DataForms does not export its controls, so a form of this one field draws it.
 * Module-level so that its identity never changes.
 *
 * @param {Object}   props                       The props DataForms gives.
 * @param {Object}   props.data                  The item to edit.
 * @param {Object}   props.field                 The DataForms field.
 * @param {Function} props.onChange              Takes the edited part of the item.
 * @param {boolean}  [props.hideLabelFromVision] Whether the label is shown elsewhere.
 * @param {Object}   [props.validity]            The field's validity.
 * @return {Object} The rendered control.
 */
export function TextNumberEdit( {
	data,
	field,
	onChange,
	hideLabelFromVision,
	validity,
} ) {
	const { compiled } = useContext( FormContext );
	const { definition, field: compiledField } = compiled.byId[ field.id ];
	const [ text, setText ] = useState( '' );

	const value = field.getValue( { item: data } );
	const read = ( typed ) =>
		field.getValue( {
			item: field.setValue( { item: data, value: typed } ),
		} );

	return (
		<DataForm
			data={ data }
			fields={ [
				{
					...compiledField,
					Edit: definition.control,
					getValue: () =>
						text !== '' && read( text ) === value
							? text
							: String( value ?? '' ),
					setValue: ( { item, value: typed } ) => {
						setText( typed );
						return field.setValue( { item, value: typed } );
					},
				},
			] }
			form={ {
				layout: {
					type: 'regular',
					labelPosition: hideLabelFromVision ? 'none' : 'top',
				},
				fields: [ field.id ],
			} }
			onChange={ onChange }
			validity={ validity && { [ field.id ]: validity } }
		/>
	);
}

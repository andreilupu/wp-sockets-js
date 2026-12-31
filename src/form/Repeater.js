/**
 * DataForms components for a repeater. Module-level so that their identity
 * never changes.
 */

/**
 * WordPress dependencies.
 */
import { BaseControl, Button, VisuallyHidden } from '@wordpress/components';
import { useInstanceId } from '@wordpress/compose';
import { useContext, useMemo, useRef } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';

/**
 * Internal dependencies.
 */
import { compileSockets } from './compile';
import { FormContext } from './context';
import { createFieldStore } from './fieldStore';
import { rowScope } from './scope';
import { SocketsForm } from './SocketsForm';
import { rowValidity } from './validation';

/**
 * What a new row holds: the declared defaults of its fields, each stored as an
 * edit of that field would store it.
 *
 * @param {string} appId    The app the repeater belongs to.
 * @param {Array}  children The sockets of a row.
 * @return {Object} The row.
 */
const createRow = ( appId, children ) => {
	const { fields, byId } = compileSockets( children, { appId } );

	return fields
		.filter( ( { id } ) => byId[ id ].socket.default !== undefined )
		.reduce(
			( row, field ) => ( {
				...row,
				...field.setValue( {
					item: row,
					value: field.getValue( { item: {} } ),
				} ),
			} ),
			{}
		);
};

/**
 * Keeps a key for each row, so that what a control holds while on screen stays
 * with its row when another one is removed.
 *
 * @param {number} count How many rows there are.
 * @return {{keys: Array<number>, removeKey: Function}} The keys, and what to call when a row is removed.
 */
const useRowKeys = ( count ) => {
	const keys = useRef( [] );
	const next = useRef( 0 );

	while ( keys.current.length < count ) {
		keys.current.push( next.current++ );
	}
	keys.current.length = count;

	return {
		keys: keys.current,
		removeKey: ( index ) => keys.current.splice( index, 1 ),
	};
};

/**
 * How to read and write the item a repeater was given.
 *
 * A panel modal gives a draft, which DataForms keeps to itself and which is as
 * old as the last render. So the latest one is kept here, for a second write in
 * the same handler to build on the first.
 *
 * @param {Object}   form     The form the repeater is in.
 * @param {Object}   data     The item the repeater was given.
 * @param {Function} onChange Takes the edited part of that item.
 * @return {{data: Object, getItem: Function, onChange: Function}} The item as of this render, how to get the latest one, and how to edit it.
 */
const useItem = ( form, data, onChange ) => {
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
};

/**
 * Draws one row with a form of its own.
 *
 * @param {Object}   props          The component props.
 * @param {Object}   props.socket   The repeater's config.
 * @param {number}   props.index    Which row.
 * @param {Object}   props.item     The item the repeater was given, as `useItem` gives it.
 * @param {Object}   props.validity The repeater's validity.
 * @param {Function} props.onRemove Removes the row.
 * @return {Object} The rendered row.
 */
function RepeaterRow( { socket, index, item, validity, onRemove } ) {
	const form = useContext( FormContext );
	const { appId } = form;
	const { scope } = form.compiled;
	const compiled = useMemo(
		() =>
			compileSockets( socket.children, {
				appId,
				scope: rowScope( scope, socket, index ),
			} ),
		[ appId, scope, socket, index ]
	);
	const rowForm = {
		...form,
		...item,
		compiled,
		fieldStore: createFieldStore( {
			compiled,
			getItem: item.getItem,
			// On the page this writes to its store.
			store: { setSettings: item.onChange },
			parent: form.fieldStore,
		} ),
	};

	return (
		<div className="wp-sockets-repeater__row">
			<FormContext.Provider value={ rowForm }>
				<SocketsForm
					compiled={ compiled }
					data={ item.data }
					onChange={ item.onChange }
					validity={ rowValidity( validity, socket.id, index ) }
				/>
			</FormContext.Provider>
			<div className="wp-sockets-repeater__row-actions">
				<Button
					variant="secondary"
					isDestructive
					onClick={ onRemove }
					__next40pxDefaultSize
				>
					{ __( 'Remove row', 'wp-sockets' ) }
				</Button>
			</div>
		</div>
	);
}

/**
 * Edits a list of rows.
 *
 * @param {Object}   props                       The props DataForms gives.
 * @param {Object}   props.data                  The item to edit.
 * @param {Object}   props.field                 The DataForms field.
 * @param {Function} props.onChange              Takes the edited part of the item.
 * @param {boolean}  [props.hideLabelFromVision] Whether the label is shown elsewhere.
 * @param {Object}   [props.validity]            The field's validity, that of its rows included.
 * @return {Object} The rendered field.
 */
export function RepeaterEdit( {
	data,
	field,
	onChange,
	hideLabelFromVision,
	validity,
} ) {
	const form = useContext( FormContext );
	const { socket } = form.compiled.byId[ field.id ];
	const item = useItem( form, data, onChange );
	const rows = field.getValue( { item: data } );
	const { keys, removeKey } = useRowKeys( rows.length );
	const addButton = useRef();
	const descriptionId = useInstanceId(
		RepeaterEdit,
		'wp-sockets-repeater-description'
	);

	const updateRows = ( update ) => {
		const latest = item.getItem();

		item.onChange(
			field.setValue( {
				item: latest,
				value: update( field.getValue( { item: latest } ) ),
			} )
		);
	};
	const addRow = () =>
		updateRows( ( current ) => [
			...current,
			createRow( form.appId, socket.children ),
		] );
	const removeRow = ( index ) => {
		removeKey( index );
		updateRows( ( current ) =>
			current.filter( ( row, position ) => position !== index )
		);
		// The button that had the focus goes away with its row.
		addButton.current?.focus();
	};

	return (
		<fieldset
			className="wp-sockets-repeater"
			aria-describedby={ field.description ? descriptionId : undefined }
		>
			{ hideLabelFromVision ? (
				<VisuallyHidden as="legend">{ field.label }</VisuallyHidden>
			) : (
				<BaseControl.VisualLabel as="legend">
					{ field.label }
				</BaseControl.VisualLabel>
			) }
			{ field.description && (
				<p
					id={ descriptionId }
					className="wp-sockets-repeater__description"
				>
					{ field.description }
				</p>
			) }
			{ rows.map( ( row, index ) => (
				<RepeaterRow
					key={ keys[ index ] }
					socket={ socket }
					index={ index }
					item={ item }
					validity={ validity }
					onRemove={ () => removeRow( index ) }
				/>
			) ) }
			<Button
				ref={ addButton }
				variant="secondary"
				onClick={ addRow }
				__next40pxDefaultSize
			>
				{ __( 'Add row', 'wp-sockets' ) }
			</Button>
		</fieldset>
	);
}

/**
 * Shows how many rows there are, and nothing of what they hold: a row can have
 * a password.
 *
 * @param {Object} props       The props DataForms gives.
 * @param {Object} props.item  The item to show.
 * @param {Object} props.field The DataForms field.
 * @return {?string} The number of rows; nothing for an empty list.
 */
export function RepeaterRender( { item, field } ) {
	const count = field.getValue( { item } ).length;

	return count
		? sprintf(
				// translators: %d: Number of rows in a list.
				_n( '%d row', '%d rows', count, 'wp-sockets' ),
				count
		  )
		: null;
}

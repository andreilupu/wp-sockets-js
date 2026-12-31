/**
 * WordPress dependencies.
 */
import { createElement, useContext } from '@wordpress/element';

/**
 * Internal dependencies.
 */
import { FormContext } from '../../form/context';
import { FormProvider } from '../../form/FormProvider';
import { SocketsForm } from '../../form/SocketsForm';
import { createMemoryStore } from './memory-store';
import { renderAsync } from './render';

/**
 * Renders a page form, without the page around it, on a memory store.
 *
 * @param {Array}  sockets           The socket configs.
 * @param {Object} [options]         Options.
 * @param {string} [options.appId]   App id.
 * @param {Object} [options.initial] Stored values.
 * @return {Promise<Object>} Testing Library's result, plus `getValues()` and `getForm()`, the latest context value.
 */
export async function renderForm(
	sockets,
	{ appId = 'test_app', initial } = {}
) {
	const { useStore, getValues } = createMemoryStore( initial );
	let form;

	const Form = () => {
		form = useContext( FormContext );

		const { compiled, data, onChange, validity } = form;

		return createElement( SocketsForm, {
			compiled,
			data,
			onChange,
			validity,
		} );
	};
	const Page = () =>
		createElement(
			FormProvider,
			{ appId, sockets, store: useStore( appId ) },
			createElement( Form )
		);

	const result = await renderAsync( createElement( Page ) );

	return { ...result, getValues, getForm: () => form };
}

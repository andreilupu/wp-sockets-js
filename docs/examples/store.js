import {
	createSocketsWpRoot,
	registerStore,
	useRestStore,
} from '@andreilupu/wp-sockets-js';

// Keeps the settings of one form, chosen by the page's `storeOptions`.
function useFormStore( appId, { formId } ) {
	return useRestStore( appId, {
		path: `/my-forms/v1/forms/${ formId }/settings`,
	} );
}

registerStore( 'my_forms', 'form', useFormStore );

createSocketsWpRoot( 'my_forms', {
	title: 'Contact form',
	withSaveButton: true,
	store: 'form',
	storeOptions: { formId: 7 },
	sockets: [
		{ id: 'recipient', type: 'email', label: 'Send answers to' },
		{ id: 'thanks', type: 'text', label: 'Thank-you message' },
	],
} );

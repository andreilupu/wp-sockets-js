import { createSocketsWpRoot } from '@andreilupu/wp-sockets-js';

createSocketsWpRoot( 'my_newsletter', {
	title: 'My Newsletter',
	withSaveButton: true,
	store: 'rest',
	storeOptions: { path: '/my-newsletter/v1/settings' },
	sockets: [
		{ id: 'sender', type: 'text', label: 'Sender' },
		{ id: 'subject', type: 'text', label: 'Subject' },
	],
} );

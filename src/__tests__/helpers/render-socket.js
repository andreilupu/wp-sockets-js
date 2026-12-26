/**
 * Test harness for socket components.
 *
 * Sockets do not own their value: they read and write through whichever data
 * helper the app provides, via context. Testing one therefore means providing a
 * helper, and the helper has to behave like the real ones — backed by state, so a
 * write re-renders and the control shows the new value. A plain mutable object is
 * not good enough: without a re-render the control keeps its stale `value` prop
 * and typing three characters stores only the last one.
 *
 * Using an in-memory helper rather than `@wordpress/core-data` keeps these tests
 * about the component under test.
 */

/**
 * External dependencies.
 */
import { render } from '@testing-library/react';

/**
 * WordPress dependencies.
 */
import { createElement, useMemo, useState } from '@wordpress/element';

/**
 * Internal dependencies.
 */
import {
	AppIdContext,
	DataHelperContext,
	SocketListContext,
} from '../../contexts';

/**
 * Providers wrapping the component under test, with a state-backed data helper.
 *
 * @param {Object}   props                  Props.
 * @param {Object}   props.initial          Starting settings.
 * @param {string}   props.appId            App id, used for filter names.
 * @param {Function} props.RenderSocketList Stand-in list renderer.
 * @param {Object}   props.latest           Ref-like box the current settings
 *                                          and call counts are written to, so
 *                                          tests can assert on them.
 * @param {Object}   props.children         Element under test.
 * @return {Object} Element.
 */
const Harness = ( { initial, appId, RenderSocketList, latest, children } ) => {
	const [ settings, setSettings ] = useState( initial );

	latest.store = settings;

	const dataHelper = useMemo(
		() => ( {
			getSetting: ( id ) => settings[ id ],
			setSetting: ( id, value ) => {
				latest.calls.setSetting++;
				setSettings( ( current ) => ( { ...current, [ id ]: value } ) );
			},
			setSettings: ( values ) => {
				latest.calls.setSettings++;
				setSettings( ( current ) => ( { ...current, ...values } ) );
			},
			saveSettings: () => Promise.resolve(),
			isSaving: false,
			isResolving: false,
		} ),
		[ settings, latest ]
	);

	return createElement(
		AppIdContext.Provider,
		{ value: appId },
		createElement(
			DataHelperContext.Provider,
			{ value: dataHelper },
			createElement(
				SocketListContext.Provider,
				{ value: RenderSocketList },
				children
			)
		)
	);
};

/**
 * Render a socket component with the contexts it expects.
 *
 * @param {Object}   ui                         Element to render.
 * @param {Object}   [options]                  Options.
 * @param {Object}   [options.initial]          Starting settings.
 * @param {string}   [options.appId]            App id.
 * @param {Function} [options.RenderSocketList] Stand-in list renderer.
 * @return {Object} Testing Library result, plus `getStore()` and `getCalls()`.
 */
export const renderSocket = ( ui, options = {} ) => {
	const {
		initial = {},
		appId = 'test_app',
		RenderSocketList = null,
	} = options;

	const latest = { store: initial, calls: { setSetting: 0, setSettings: 0 } };

	const result = render(
		createElement(
			Harness,
			{ initial, appId, RenderSocketList, latest },
			ui
		)
	);

	return {
		...result,
		getStore: () => latest.store,
		getCalls: () => latest.calls,
	};
};

/**
 * The page: loads the store, draws the sections, saves and reports how it went.
 */

/**
 * WordPress dependencies.
 */
import { Button, Notice, Spinner } from '@wordpress/components';
import { useDebounce } from '@wordpress/compose';
import {
	useCallback,
	useContext,
	useEffect,
	useReducer,
	useRef,
	useState,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

/**
 * Internal dependencies.
 */
import { FormContext } from '../form/context';
import { FormProvider } from '../form/FormProvider';
import { SocketsForm } from '../form/SocketsForm';
import { invalidIds, invalidLabels } from '../form/validation';
import { getSectionLayout, getStore } from '../registry';
import { getSectionEntries, getSections } from '../sections/getSections';
import { StackLayout } from '../sections/StackLayout';
import { TabsLayout } from '../sections/TabsLayout';
import { useOptionStore } from '../stores/useOptionStore';
import { useRestStore } from '../stores/useRestStore';
import { useUserStore } from '../stores/useUserStore';
import { warnOnce } from '../utils/warn-once';
import { isNumberControl, keepNumbers } from './keepNumbers';

const BUILT_IN_STORES = new Map( [
	[ 'option', useOptionStore ],
	[ 'user', useUserStore ],
	[ 'rest', useRestStore ],
] );

const BUILT_IN_LAYOUTS = new Map( [
	[ 'stack', StackLayout ],
	[ 'tabs', TabsLayout ],
] );

const AUTOSAVE_DELAY = 1000;

const resolveLayout = ( appId, name ) => {
	const Layout =
		getSectionLayout( appId, name ) ?? BUILT_IN_LAYOUTS.get( name );

	if ( ! Layout ) {
		warnOnce(
			appId,
			`The section layout "${ name }" is not registered: "stack" is used.`
		);
	}
	return Layout ?? StackLayout;
};

// The browser counts the steps of a number, and the package does not. Whatever
// the package finds wrong is a custom message.
const isAccepted = ( input ) =>
	input.validity.valid ||
	( isNumberControl( input ) &&
		input.validity.stepMismatch &&
		! input.validity.customError );

/**
 * Makes DataForms show the messages of fields nobody has touched. Its controls
 * show theirs on an `invalid` event; its own hook for this is not exported.
 *
 * @param {HTMLElement} container What the fields are in.
 */
const revealMessages = ( container ) =>
	container
		.querySelectorAll( 'input, textarea, select' )
		.forEach( ( input ) => {
			if ( input.willValidate && ! isAccepted( input ) ) {
				input.dispatchEvent(
					new Event( 'invalid', { cancelable: true } )
				);
			}
		} );

/**
 * Saves the page, when asked to and by itself, one save at a time.
 *
 * @param {Object}   form                 The form, as its context gives it.
 * @param {Object}   form.store           The page's store.
 * @param {Object}   form.data            The page's values.
 * @param {Object}   form.validity        The page's validity.
 * @param {boolean}  form.isValid         Whether the page can be saved.
 * @param {boolean}  form.hasUnsavedEdits Whether the page has edits to save.
 * @param {boolean}  autosave             Whether changes are saved by themselves.
 * @param {Function} showMessages         Shows the message of each invalid field.
 * @return {{outcome: ?string, setOutcome: Function, save: Function}} The outcome to report: `saved`, `error`, or `invalid` when a save was refused.
 */
const useSave = (
	{ store, data, validity, isValid, hasUnsavedEdits },
	autosave,
	showMessages
) => {
	const [ outcome, setOutcome ] = useState( null );
	const [ saveCount, countSave ] = useReducer( ( count ) => count + 1, 0 );
	// A store may take a moment to report that it is saving.
	const isPending = useRef( false );

	const values = JSON.stringify( data );
	const latestValues = useRef();
	latestValues.current = values;
	const hasChangedDuringSave = useRef( false );

	// `useDebounce` cancels the pending call when its callback changes.
	const latestAutosave = useRef();
	const scheduleAutosave = useDebounce(
		useCallback( () => latestAutosave.current(), [] ),
		AUTOSAVE_DELAY
	);

	const canSave = () =>
		! isPending.current &&
		! store.isSaving &&
		! store.isLoading &&
		! store.loadError;

	const send = async ( isSilent ) => {
		let saved;

		// This save has every change made so far.
		scheduleAutosave.cancel();
		isPending.current = true;
		setOutcome( null );
		try {
			saved = await store.saveSettings();
		} catch ( error ) {
			saved = false;
		}
		isPending.current = false;
		hasChangedDuringSave.current = latestValues.current !== values;

		if ( ! saved ) {
			setOutcome( 'error' );
			return;
		}
		setOutcome( isSilent ? null : 'saved' );
		countSave();
	};

	const invalidFields = invalidIds( validity ).join();
	const reportedFields = useRef( '' );

	const refuse = () => {
		reportedFields.current = invalidFields;
		setOutcome( 'invalid' );
		showMessages();
	};

	latestAutosave.current = () => {
		if ( autosave && store.isSaving && ! isPending.current ) {
			// Someone else is saving the same record: another app on the page
			// keeps its values in it too.
			scheduleAutosave();
		} else if ( autosave && hasUnsavedEdits && canSave() ) {
			if ( isValid ) {
				send( true );
			} else if ( invalidFields !== reportedFields.current ) {
				refuse();
			}
		}
	};

	// Not when a save fails, or it would be repeated for ever. After one that
	// succeeds there may be edits made while it was pending.
	useEffect( () => {
		if ( autosave ) {
			scheduleAutosave();
		}
	}, [ autosave, values, saveCount, scheduleAutosave ] );

	const hasUnsaved = hasUnsavedEdits || store.isSaving;
	useEffect( () => {
		if ( hasUnsaved ) {
			setOutcome( ( current ) =>
				current === 'saved' ? null : current
			);
		}
	}, [ hasUnsaved ] );

	// What was edited during the save is not saved, so there is nothing to
	// confirm, also not once it is put back. A store may report unsaved edits for
	// a moment longer, and the server may change values: only both together are
	// taken for such an edit.
	useEffect( () => {
		if (
			outcome === 'saved' &&
			hasUnsaved &&
			hasChangedDuringSave.current
		) {
			setOutcome( null );
		}
	}, [ outcome, hasUnsaved ] );

	useEffect( () => {
		if ( isValid ) {
			reportedFields.current = '';
			setOutcome( ( current ) =>
				current === 'invalid' ? null : current
			);
		}
	}, [ isValid ] );

	const isStale =
		( outcome === 'saved' && hasUnsaved ) ||
		( outcome === 'invalid' && isValid );

	return {
		outcome: isStale || store.isSaving ? null : outcome,
		setOutcome,
		save: () => {
			if ( ! canSave() ) {
				return;
			}
			if ( isValid ) {
				send( false );
			} else {
				refuse();
			}
		},
	};
};

const Frame = ( { title, action, children } ) => (
	<div className="wp-sockets-app">
		<div className="wp-sockets-header">
			{ title && <h1>{ title }</h1> }
			{ action }
		</div>
		{ children }
	</div>
);

const ErrorFrame = ( { title, message, detail } ) => (
	<Frame title={ title }>
		<Notice
			className="wp-sockets-app__notice"
			status="error"
			isDismissible={ false }
		>
			{ message }
			{ detail && <p>{ detail }</p> }
		</Notice>
	</Frame>
);

/**
 * The page once its values are there.
 *
 * @param {Object} props         The component props.
 * @param {Object} props.options The page options.
 * @return {Object} The rendered page.
 */
function LoadedPage( { options } ) {
	const {
		title,
		sections,
		withSaveButton,
		autosave,
		savedMessage = __( 'Settings saved.', 'wp-sockets' ),
		saveErrorMessage = __(
			'Settings could not be saved. Please try again.',
			'wp-sockets'
		),
	} = options;
	const form = useContext( FormContext );
	const { appId, store, compiled, data, onChange, validity } = form;
	const content = useRef();
	const { outcome, setOutcome, save } = useSave( form, autosave, () =>
		revealMessages( content.current )
	);
	const Layout = resolveLayout( appId, sections || 'stack' );

	const messages = {
		saved: savedMessage,
		error: saveErrorMessage,
		invalid: sprintf(
			// translators: %s: The labels of the fields, separated by commas.
			__( 'Some fields need attention: %s', 'wp-sockets' ),
			invalidLabels( compiled, validity ).join( ', ' )
		),
	};

	return (
		<Frame
			title={ title }
			action={
				withSaveButton && (
					<Button
						variant="primary"
						onClick={ save }
						disabled={ store.isSaving }
						__next40pxDefaultSize
					>
						{ store.isSaving
							? __( 'Saving…', 'wp-sockets' )
							: __( 'Save', 'wp-sockets' ) }
					</Button>
				)
			}
		>
			{ store.isSaving && (
				<div className="wp-sockets-app__loader">
					<Spinner className="wp-sockets-app__loader-spinner" />
				</div>
			) }
			{ outcome && (
				<Notice
					className="wp-sockets-app__notice"
					status={ outcome === 'saved' ? 'success' : 'error' }
					onRemove={ () => setOutcome( null ) }
				>
					{ messages[ outcome ] }
				</Notice>
			) }
			<div
				{ ...keepNumbers }
				ref={ content }
				className={
					store.isSaving
						? 'wp-sockets-app__content wp-sockets-app__content--saving'
						: 'wp-sockets-app__content'
				}
			>
				<Layout
					sections={ getSections( compiled, title ) }
					renderSection={ ( section ) => (
						<SocketsForm
							compiled={ compiled }
							entries={ getSectionEntries( compiled, section ) }
							data={ data }
							onChange={ onChange }
							validity={ validity }
						/>
					) }
				/>
			</div>
		</Frame>
	);
}

/**
 * The page on its store. `useStore` is called here, so that it is the same hook
 * for as long as the component lives.
 *
 * @param {Object}   props          The component props.
 * @param {string}   props.appId    The app the page belongs to.
 * @param {Array}    props.sockets  The socket configs.
 * @param {Object}   props.options  The page options.
 * @param {Function} props.useStore The store hook.
 * @return {Object} The rendered page.
 */
function Page( { appId, sockets, options, useStore } ) {
	const { title, storeOptions } = options;
	const store = useStore( appId, storeOptions ?? {} );
	const { loadError } = store;

	// A store may make a new error each time, so its message tells them apart.
	const logged = useRef();
	useEffect( () => {
		const key = loadError ? String( loadError.message ) : undefined;

		if ( loadError && key !== logged.current ) {
			// eslint-disable-next-line no-console
			console.error(
				`WP Sockets (${ appId }): the settings could not be loaded.`,
				loadError
			);
		}
		logged.current = key;
	}, [ appId, loadError ] );

	if ( loadError ) {
		const message = __( 'The settings could not be loaded.', 'wp-sockets' );

		return (
			<ErrorFrame
				title={ title }
				message={ message }
				detail={ loadError.message !== message && loadError.message }
			/>
		);
	}
	if ( store.isLoading ) {
		return (
			<Frame title={ title }>
				<p role="status">
					<Spinner />
					{ __( 'Loading…', 'wp-sockets' ) }
				</p>
			</Frame>
		);
	}
	return (
		<FormProvider appId={ appId } sockets={ sockets } store={ store }>
			<LoadedPage options={ options } />
		</FormProvider>
	);
}

/**
 * A settings page.
 *
 * Its options, all optional:
 *
 * - `sockets`: the socket configs, when they are not given as a prop;
 * - `title`: the page's heading;
 * - `store`: a store hook, or the name of one: a registered name, `option` (default), `user` or `rest`;
 * - `storeOptions`: given to the store;
 * - `sections`: how sections are arranged: a registered name, `stack` (default) or `tabs`;
 * - `withSaveButton`: whether there is a save button;
 * - `autosave`: whether changes are saved by themselves, a second after the last one;
 * - `savedMessage`, `saveErrorMessage`: shown after a save.
 *
 * @param {Object} props           The component props.
 * @param {string} props.id        App id, also the key the `option` and `user` stores keep the values under.
 * @param {Object} [props.options] The page options.
 * @param {Array}  [props.sockets] The socket configs.
 * @return {Object} The rendered page.
 */
export function SocketsWpApp( {
	id,
	options = {},
	sockets = options.sockets,
} ) {
	const store = options.store || 'option';
	const isHook = typeof store === 'function';
	const useStore = isHook
		? store
		: getStore( id, store ) ?? BUILT_IN_STORES.get( store );

	if ( options.mode !== undefined ) {
		warnOnce(
			id,
			'The page option "mode" was removed: use sections; panel is now called stack.'
		);
	}

	if ( ! useStore ) {
		return (
			<ErrorFrame
				title={ options.title }
				message={ sprintf(
					// translators: %s: The name of a store.
					__( 'Unknown settings store: %s', 'wp-sockets' ),
					String( store )
				) }
			/>
		);
	}

	return (
		<Page
			// Another store is another hook, which needs a new component.
			key={ JSON.stringify( [ id, isHook ? null : store ] ) }
			appId={ id }
			sockets={ sockets }
			options={ options }
			useStore={ useStore }
		/>
	);
}

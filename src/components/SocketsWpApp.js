/**
 * WordPress dependencies.
 */
import { Notice } from '@wordpress/components';
import { useDebounce } from '@wordpress/compose';
import { useEffect, useState } from '@wordpress/element';

/**
 * Internal dependencies.
 */
import {
	AppIdContext,
	DataHelperContext,
	SocketListContext,
} from './../contexts';
import { useOptionDataHelper, useSocketSetup } from './../hooks';
import { renderSocketsWpMode } from './../renders';

const SocketsWpApp = ( { id, sockets, options, RenderSocketList } ) => {
	const {
		mode,
		title,
		withSaveButton,
		autosave,
		savedMessage = 'Settings saved.',
		saveErrorMessage = 'Settings could not be saved. Please try again.',
	} = options;
	// null, 'saved' or 'error': the outcome of the last save, shown as a notice.
	const [ saveStatus, setSaveStatus ] = useState( null );
	const isReady = useSocketSetup( id );

	// @TODO move this to an action that allows the user to pick between saving data to options or user meta. +docs
	const defaultDataHelper = useOptionDataHelper( id );

	/**
	 * Save and report the outcome.
	 *
	 * `saveEntityRecord` resolves with the saved record, or with nothing when
	 * the request failed, so a missing result is treated as an error. A
	 * successful autosave stays quiet; a failed one is always reported.
	 *
	 * @param {boolean} silent Whether to skip the success notice.
	 */
	const runSave = async ( silent ) => {
		let saved;
		try {
			saved = await defaultDataHelper.saveSettings();
		} catch ( error ) {
			saved = undefined;
		}

		if ( ! saved ) {
			setSaveStatus( 'error' );
		} else {
			setSaveStatus( silent ? null : 'saved' );
		}
	};

	const saveData = () => runSave( false );

	const debouncedSave = useDebounce( () => runSave( true ), 1000 );

	// A "saved" notice is stale as soon as something is edited again.
	useEffect( () => {
		if ( defaultDataHelper.hasUnsavedEdits ) {
			setSaveStatus( ( status ) =>
				status === 'saved' ? null : status
			);
		}
	}, [ defaultDataHelper.hasUnsavedEdits ] );

	useEffect( () => {
		if (
			autosave &&
			defaultDataHelper.hasUnsavedEdits &&
			! defaultDataHelper.isSaving
		) {
			debouncedSave();
		}
	}, [
		autosave,
		defaultDataHelper.hasUnsavedEdits,
		defaultDataHelper.isSaving,
		debouncedSave,
	] );

	if ( ! isReady ) {
		return <div>Loading...</div>;
	}

	return (
		<AppIdContext.Provider value={ id }>
			<DataHelperContext.Provider value={ defaultDataHelper }>
				<SocketListContext.Provider value={ RenderSocketList }>
					<div
						className="wp-sockets-app"
						style={ { position: 'relative' } }
					>
						{ defaultDataHelper.isSaving && (
							<div
								style={ {
									position: 'absolute',
									top: 0,
									left: 0,
									right: 0,
									bottom: 0,
									backgroundColor: 'rgba(255, 255, 255, 0.6)',
									zIndex: 100,
									display: 'flex',
									alignItems: 'center',
									justifyContent: 'center',
									cursor: 'wait',
								} }
							>
								<span
									className="spinner is-active"
									style={ { float: 'none', margin: 0 } }
								></span>
							</div>
						) }
						<div className="wp-sockets-header">
							<h1>{ title }</h1>
							{ withSaveButton && (
								<button
									type="button"
									className="button button-primary"
									onClick={ saveData }
									disabled={ defaultDataHelper.isSaving }
								>
									{ defaultDataHelper.isSaving
										? 'Saving...'
										: 'Save' }
								</button>
							) }
						</div>
						{ saveStatus && ! defaultDataHelper.isSaving && (
							<Notice
								className="wp-sockets-app__notice"
								status={
									saveStatus === 'error' ? 'error' : 'success'
								}
								onRemove={ () => setSaveStatus( null ) }
							>
								{ saveStatus === 'error'
									? saveErrorMessage
									: savedMessage }
							</Notice>
						) }
						<div
							style={ {
								opacity: defaultDataHelper.isSaving ? 0.5 : 1,
								pointerEvents: defaultDataHelper.isSaving
									? 'none'
									: 'auto',
							} }
						>
							{ renderSocketsWpMode( id, mode, sockets ) }
						</div>
					</div>
				</SocketListContext.Provider>
			</DataHelperContext.Provider>
		</AppIdContext.Provider>
	);
};

export { SocketsWpApp };

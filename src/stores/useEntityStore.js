/**
 * WordPress dependencies.
 */
import { store as coreStore } from '@wordpress/core-data';
import { useRegistry, useSelect } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

/**
 * Keeps a page's values under one key, the app id, of a WordPress record.
 *
 * Values are read and merged when a function is called, not when the component
 * rendered, so writes that follow each other in one event handler build on each
 * other.
 *
 * @param {string}  appId               The app id, the key of the record that holds the values.
 * @param {Object}  options             Options.
 * @param {string}  options.name        The core-data entity: `site` or `user`.
 * @param {number}  [options.recordId]  The record's id; the site has none.
 * @param {boolean} [options.isLoading] Whether it is not known yet which record to use.
 * @param {*}       [options.loadError] Why it cannot be known which record to use.
 * @return {Object} The store.
 */
export function useEntityStore(
	appId,
	{ name, recordId, isLoading = false, loadError = null }
) {
	const registry = useRegistry();
	const isRecordKnown = ! isLoading && ! loadError;

	const getRecord = ( select ) =>
		isRecordKnown
			? select( coreStore ).getEntityRecord( 'root', name, recordId )
			: undefined;
	const getEdits = ( select ) =>
		select( coreStore ).getEntityRecordEdits( 'root', name, recordId )?.[
			appId
		];

	const status = useSelect(
		( select ) => {
			const { getResolutionError, hasFinishedResolution } =
				select( coreStore );
			const resolution = [
				'getEntityRecord',
				[ 'root', name, recordId ],
			];
			const record = getRecord( select );
			const edits = getEdits( select );

			return {
				// The values are here to render again when they change.
				stored: record?.[ appId ],
				edits,
				hasRecord: !! record,
				hasFinished: hasFinishedResolution( ...resolution ),
				error: getResolutionError( ...resolution ),
				isSaving: select( coreStore ).isSavingEntityRecord(
					'root',
					name,
					recordId
				),
			};
		},
		// eslint-disable-next-line react-hooks/exhaustive-deps -- the two getters depend on nothing else.
		[ appId, name, recordId, isRecordKnown ]
	);

	const { hasRecord, hasFinished, error } = status;
	const recordError = useMemo( () => {
		if ( ! hasFinished ) {
			return null;
		}
		// When the site's configuration cannot be loaded, core-data ends without
		// an error and without a record.
		return error || hasRecord
			? error
			: new Error(
					__( 'The settings could not be loaded.', 'wp-sockets' )
			  );
	}, [ hasRecord, hasFinished, error ] );

	const getValues = () => ( {
		...getRecord( registry.select )?.[ appId ],
		...getEdits( registry.select ),
	} );

	// The whole object is written, so writing before the stored values are known
	// would replace them.
	const canWrite = () => !! getRecord( registry.select );

	const setSettings = ( settings ) => {
		if ( canWrite() ) {
			registry
				.dispatch( coreStore )
				.editEntityRecord( 'root', name, recordId, {
					[ appId ]: { ...getValues(), ...settings },
				} );
		}
	};

	return {
		isLoading: isLoading || ( isRecordKnown && ! hasFinished ),
		loadError: loadError ?? recordError,
		getSetting: ( id ) => getValues()[ id ],
		setSetting: ( id, value ) => setSettings( { [ id ]: value } ),
		setSettings,
		saveSettings: async () =>
			canWrite() &&
			registry.dispatch( coreStore ).saveEntityRecord(
				'root',
				name,
				{
					...( recordId && { id: recordId } ),
					[ appId ]: getValues(),
				},
				{ throwOnError: true }
			),
		isSaving: status.isSaving,
		hasUnsavedEdits: status.edits !== undefined,
	};
}

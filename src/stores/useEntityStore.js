/**
 * WordPress dependencies.
 */
import { store as coreStore } from '@wordpress/core-data';
import { useRegistry, useSelect } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

/**
 * The saves under way, each with what was written since it was sent. core-data
 * drops an edit that equals the record as it was before the save, so such an
 * edit is kept here until the save ends. Shared by every component that uses
 * the same record.
 */
const pendingSaves = new Set();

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
 * @param {string}  options.missing     What to say when the record has no key for the app.
 * @return {Object} The store.
 */
export function useEntityStore(
	appId,
	{ name, recordId, isLoading = false, loadError = null, missing }
) {
	const registry = useRegistry();
	const isRecordKnown = ! isLoading && ! loadError;

	const getRecord = ( select ) =>
		isRecordKnown
			? select( coreStore ).getEntityRecord( 'root', name, recordId )
			: undefined;
	// WordPress gives a registered option or field also when nothing is stored.
	// It ignores a key it does not know, and a save of one looks like a success.
	const isRegistered = ( record ) => !! record && appId in record;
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
				hasValues: isRegistered( record ),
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

	const { hasRecord, hasValues, hasFinished, error } = status;
	const recordError = useMemo( () => {
		if ( ! hasFinished ) {
			return null;
		}
		if ( error || hasValues ) {
			return error;
		}
		// When the site's configuration cannot be loaded, core-data ends without
		// an error and without a record.
		return new Error(
			hasRecord
				? missing
				: __( 'The settings could not be loaded.', 'wp-sockets' )
		);
	}, [ hasRecord, hasValues, hasFinished, error, missing ] );

	const getStored = () => getRecord( registry.select )?.[ appId ];
	const getPendingSaves = () =>
		[ ...pendingSaves ].filter(
			( save ) =>
				save.registry === registry &&
				save.name === name &&
				save.recordId === recordId &&
				save.appId === appId
		);
	const getValues = () =>
		Object.assign(
			{ ...getStored(), ...getEdits( registry.select ) },
			...getPendingSaves().map( ( { written } ) => written )
		);

	// The whole object is written, so writing before the stored values are known
	// would replace them.
	const canWrite = () => isRegistered( getRecord( registry.select ) );

	const edit = ( values, options ) =>
		registry
			.dispatch( coreStore )
			.editEntityRecord(
				'root',
				name,
				recordId,
				{ [ appId ]: values },
				options
			);

	const setSettings = ( settings ) => {
		if ( ! canWrite() ) {
			return;
		}
		getPendingSaves().forEach( ( { written } ) =>
			Object.assign( written, settings )
		);
		edit( { ...getValues(), ...settings } );
	};

	const saveSettings = async () => {
		if ( ! canWrite() ) {
			return false;
		}
		// Every value is sent, so a save without edits could only undo what
		// someone else changed.
		if ( ! getEdits( registry.select ) && ! getPendingSaves().length ) {
			return true;
		}

		const values = getValues();
		const save = { registry, name, recordId, appId, written: {} };
		let saved;

		pendingSaves.add( save );
		try {
			saved = await registry
				.dispatch( coreStore )
				.saveEntityRecord(
					'root',
					name,
					{ ...( recordId && { id: recordId } ), [ appId ]: values },
					{ throwOnError: true }
				);
			return saved;
		} finally {
			pendingSaves.delete( save );

			// What the server stored replaces what was sent; what was written
			// since goes on top. `undefined` clears the edits.
			const base = saved ? getStored() : getValues();

			if ( Object.keys( save.written ).length ) {
				edit( { ...base, ...save.written }, { undoIgnore: true } );
			} else if ( saved ) {
				edit( undefined, { undoIgnore: true } );
			}
		}
	};

	return {
		isLoading: isLoading || ( isRecordKnown && ! hasFinished ),
		loadError: loadError ?? recordError,
		getSetting: ( id ) => getValues()[ id ],
		setSetting: ( id, value ) => setSettings( { [ id ]: value } ),
		setSettings,
		saveSettings,
		isSaving: status.isSaving,
		hasUnsavedEdits: status.edits !== undefined,
	};
}

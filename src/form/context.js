/**
 * WordPress dependencies.
 */
import { createContext } from '@wordpress/element';

/**
 * The form a component is drawn in; `null` outside one. `FormProvider` gives
 * its value.
 */
export const FormContext = createContext( null );

/**
 * WordPress dependencies.
 */
import { Component } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

/**
 * Shows a notice in place of children that throw, so the rest of the page
 * keeps working. React logs the error itself.
 */
export class ErrorBoundary extends Component {
	constructor( props ) {
		super( props );
		this.state = { hasError: false };
	}

	static getDerivedStateFromError() {
		return { hasError: true };
	}

	render() {
		if ( this.state.hasError ) {
			return (
				<div className="notice notice-error inline">
					<p>
						{ __(
							'Something went wrong rendering this socket.',
							'wp-sockets'
						) }
					</p>
				</div>
			);
		}

		return this.props.children;
	}
}

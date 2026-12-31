# WP Sockets (JS)

WP Sockets draws settings pages in the WordPress admin. You describe a page as a list of fields, and the package shows the form, loads the values, checks them and saves them.

Each item in that list is called a **socket**: a plain object such as `{ id: 'shop_name', type: 'text', label: 'Shop name' }`. Most sockets are fields. Two kinds hold other sockets: a group, and a repeater, which is a list of rows.

The form itself is drawn by DataForms, the form component of WordPress's own `@wordpress/dataviews` package. WP Sockets adds what a settings page needs around it: storage, saving, sections, repeaters, and a way to add your own field types.

- [Requirements](#requirements)
- [Installation](#installation)
- [Using it alone, with your own store](#using-it-alone-with-your-own-store)
- [Using it through the Composer package](#using-it-through-the-composer-package)
- [Fields](#fields)
- [Groups and layouts](#groups-and-layouts)
- [Repeaters](#repeaters)
- [Sections](#sections)
- [Page options](#page-options)
- [Saving and checking](#saving-and-checking)
- [Built-in stores](#built-in-stores)
- [Extending it](#extending-it)
- [Upgrading from 0.1](#upgrading-from-01)

## Requirements

**WordPress 7.0 or newer.** DataForms needs a script that WordPress registers under the name `wp-theme`, and WordPress has it only from 7.0 on.

On an older version the page stays blank, without an error on the screen. WordPress does not print a script when something it depends on is missing, so your script never runs. Put this line in your plugin's header, so that WordPress refuses to activate the plugin there:

```php
/**
 * Plugin Name:       My Plugin
 * Requires at least: 7.0
 */
```

## Installation

```bash
npm install @andreilupu/wp-sockets-js
```

The examples use JSX and `import`, so your script needs a build step. They assume [`@wordpress/scripts`](https://www.npmjs.com/package/@wordpress/scripts), whose build uses the copies of React and the `@wordpress/*` packages that WordPress already has. DataViews is not one of those: WordPress does not offer it as a script, so it becomes part of your file.

The package has one stylesheet, for its own styles and those of DataForms. Import it once, in your script:

`import '@andreilupu/wp-sockets-js/style.css';`

The build then writes a CSS file next to your script, which you enqueue in PHP as shown below. The other examples in this document leave that line out.

## Using it alone, with your own store

A **store** is what loads and saves the values of a page. The package has three, listed under [Built-in stores](#built-in-stores). You can also write one, and keep the values wherever you like.

This script is a whole settings page. Its store talks to an address of your own.

```js
import { createSocketsWpRoot } from '@andreilupu/wp-sockets-js';
import '@andreilupu/wp-sockets-js/style.css';
import { useEffect, useReducer, useRef } from '@wordpress/element';

const readAnswer = async ( response ) => {
	if ( ! response.ok ) {
		throw new Error( `The server answered ${ response.status }.` );
	}
	const values = await response.json();

	// PHP sends an empty array of values as `[]`, not as `{}`.
	return Array.isArray( values ) ? {} : values;
};

const isSame = ( a, b ) => JSON.stringify( a ) === JSON.stringify( b );

// A store is a React hook. It receives the app id and the page's `storeOptions`.
function useMyStore( appId, { url } ) {
	const [ , render ] = useReducer( ( count ) => count + 1, 0 );

	// The values are kept in a ref and not in React state, so that a value can be
	// read back in the same event handler that wrote it.
	const { current: page } = useRef( {
		isLoading: true,
		loadError: null,
		stored: {},
		edits: {},
		// While a save is pending: what was edited since it was sent.
		editedDuringSave: null,
	} );

	useEffect( () => {
		let isCurrent = true;

		const load = async () => {
			let stored = {};
			let loadError = null;

			try {
				stored = await readAnswer( await window.fetch( url ) );
			} catch ( error ) {
				loadError = error;
			}
			// React's strict mode loads twice. Only the last load counts.
			if ( isCurrent ) {
				Object.assign( page, { stored, loadError, isLoading: false } );
				render();
			}
		};

		load();
		return () => {
			isCurrent = false;
		};
	}, [ page, url ] );

	const hasValues = ! page.isLoading && ! page.loadError;

	const setSettings = ( values ) => {
		if ( ! hasValues ) {
			return;
		}
		Object.assign( page.edits, values );
		if ( page.editedDuringSave ) {
			Object.assign( page.editedDuringSave, values );
		}
		render();
	};

	const saveSettings = async () => {
		if ( ! hasValues || page.editedDuringSave ) {
			return false;
		}

		page.editedDuringSave = {};
		render();
		try {
			page.stored = await readAnswer(
				await window.fetch( url, {
					method: 'POST',
					body: JSON.stringify( page.edits ),
				} )
			);
			// What was sent is stored now. What was edited since is not.
			page.edits = page.editedDuringSave;
			return true;
		} finally {
			page.editedDuringSave = null;
			render();
		}
	};

	return {
		isLoading: page.isLoading,
		loadError: page.loadError,
		getSetting: ( id ) => ( { ...page.stored, ...page.edits } )[ id ],
		setSetting: ( id, value ) => setSettings( { [ id ]: value } ),
		setSettings,
		saveSettings,
		isSaving: !! page.editedDuringSave,
		hasUnsavedEdits: Object.keys( page.edits ).some(
			( id ) => ! isSame( page.edits[ id ], page.stored[ id ] )
		),
	};
}

createSocketsWpRoot( 'my_plugin', {
	title: 'My Plugin',
	withSaveButton: true,
	store: useMyStore,
	storeOptions: { url: window.myPluginSettingsUrl },
	sockets: [
		{ id: 'shop_name', type: 'text', label: 'Shop name', maxLength: 60 },
		{ id: 'low_stock', type: 'integer', label: 'Low stock at', min: 0 },
	],
} );
```

`createSocketsWpRoot( appId, options )` draws the page. The **app id**, here `my_plugin`, names the page: choose one that no other plugin uses. The page is drawn in the element with the id `wp-sockets-root-{appId}`; use the option `selector` to name another one. If the element is not there when the script runs, nothing happens, so load the script in the footer.

The PHP side prints that element, loads the script and answers the requests:

```php
add_action( 'admin_menu', function () {
	$hook = add_menu_page(
		'My Plugin',
		'My Plugin',
		'manage_options',
		'my-plugin',
		function () {
			echo '<div class="wrap"><div id="wp-sockets-root-my_plugin"></div></div>';
		}
	);

	add_action( 'admin_enqueue_scripts', function ( $current ) use ( $hook ) {
		if ( $current !== $hook ) {
			return;
		}

		$asset = include plugin_dir_path( __FILE__ ) . 'build/index.asset.php';
		$url   = add_query_arg(
			array(
				'action'      => 'my_plugin_settings',
				'_ajax_nonce' => wp_create_nonce( 'my_plugin_settings' ),
			),
			admin_url( 'admin-ajax.php' )
		);

		wp_enqueue_script( 'my-plugin', plugins_url( 'build/index.js', __FILE__ ), $asset['dependencies'], $asset['version'], true );
		wp_add_inline_script( 'my-plugin', 'window.myPluginSettingsUrl = ' . wp_json_encode( $url ) . ';', 'before' );
		wp_enqueue_style( 'my-plugin', plugins_url( 'build/index.css', __FILE__ ), array( 'wp-components' ), $asset['version'] );
	} );
} );

add_action( 'wp_ajax_my_plugin_settings', function () {
	check_ajax_referer( 'my_plugin_settings' );
	if ( ! current_user_can( 'manage_options' ) ) {
		wp_send_json_error( null, 403 );
	}

	$values = get_option( 'my_plugin', array() );

	if ( 'POST' === $_SERVER['REQUEST_METHOD'] ) {
		// Only what was changed is sent.
		$changed = (array) json_decode( file_get_contents( 'php://input' ), true );

		if ( isset( $changed['shop_name'] ) ) {
			$values['shop_name'] = sanitize_text_field( $changed['shop_name'] );
		}
		if ( array_key_exists( 'low_stock', $changed ) ) {
			// A cleared number arrives as null.
			$values['low_stock'] = is_numeric( $changed['low_stock'] ) ? max( 0, (int) $changed['low_stock'] ) : null;
		}
		update_option( 'my_plugin', $values );
	}

	wp_send_json( $values );
} );
```

The names in the script match those in PHP: the root element, `window.myPluginSettingsUrl` and the field ids.

You can copy this store and change the two requests. The rules it keeps, and why, are in [EXTENSIBILITY.md](EXTENSIBILITY.md#stores). It expects its `url` to stay the same while the page is open.

If you have a React app already, use the component `SocketsWpApp` in place of `createSocketsWpRoot`. It takes the props `id`, `options` and, if you prefer, `sockets`.

## Using it through the Composer package

The Composer package [`andreilupu/wp-sockets`](https://github.com/andreilupu/wp-sockets-composer) lets you describe a page in PHP and needs no JavaScript from you. It adds the menu item, loads a copy of this script and saves the values in an option.

**The Composer package has to ship this version of the script first.** Until it does, its pages are drawn by version 0.1, and what this document says about the screen does not apply to them.

```php
use function WPSockets\Core\wp_sockets_register_page;

add_action( 'init', function () {
	wp_sockets_register_page(
		'my-shop',
		array(
			'id'         => 'my_shop',
			'page_title' => 'My Shop',
			'menu_title' => 'My Shop',
			'sockets'    => array(
				array(
					'id'        => 'name',
					'type'      => 'text',
					'label'     => 'Shop name',
					'maxLength' => 60,
				),
				array(
					'id'      => 'currency',
					'type'    => 'select',
					'label'   => 'Currency',
					'choices' => array( 'EUR', 'USD' ),
					'default' => 'EUR',
				),
			),
		)
	);
} );
```

The sockets are the same as in JavaScript, written as arrays. The app id is the page's `id`, or its slug (`my-shop` here) when it has none. The values are kept in the option of that name.

What to know about such a page:

- The Composer package passes on `page_title` (as `title`), `withSaveButton` (on unless you turn it off), `autosave` and `store`. It does not yet pass on `sections`, `storeOptions`, `savedMessage` or `saveErrorMessage`, and it still sends the removed option `mode`, which this version ignores with a console warning.
- A field that declares its own `schema` in PHP is a custom field there, even when its type has the name of a built-in one. The screen does not know that: it draws and reads the field as the built-in, unless you [register a field type](EXTENSIBILITY.md#extending-a-page-the-php-package-draws) of that name in JavaScript.
- A `prepare_callback` in PHP changes what abilities read (see [EXTENSIBILITY.md](EXTENSIBILITY.md#fields-that-abilities-can-describe)). The screen shows the raw stored value.
- When the page is saved, the PHP package checks every field of a built-in type and every field with a `schema`. A field it refuses keeps its stored value, and the other fields are saved. The save as a whole does not fail, so the page says "Settings saved." and shows the old value again.
- One invalid value in a repeater row makes it refuse the whole repeater. It also refuses a repeater with more than 100 rows, the limit by default, which the screen does not know.
- It refuses a malformed `email`, and a `url` that WordPress's `esc_url_raw()` cannot use.
- It does not check `step`, the `min` and `max` of a `date` or `datetime`, or the `maxLength` of an `email`, `url` or `password`. If one of these matters, give the field a `sanitize_callback` that returns `null` for a value to refuse. A cleared number reaches it as `null` as well, and returning `null` refuses that too, so return `''` for a cleared number.
- The PHP package drops repeater entries that are not rows at the next save that sends the repeater.

To add your own field types to such a page, see [Extending a page the PHP package draws](EXTENSIBILITY.md#extending-a-page-the-php-package-draws).

## Fields

This page uses each field type once. It has no `store` option, so its values are kept in the WordPress option `my_shop`; [Built-in stores](#built-in-stores) shows how to register that option in PHP.

```js
import { createSocketsWpRoot } from '@andreilupu/wp-sockets-js';

const currencies = [
	{ value: 'EUR', label: 'Euro' },
	{ value: 'USD', label: 'US dollar' },
];

createSocketsWpRoot( 'my_shop', {
	title: 'My Shop',
	withSaveButton: true,
	savedMessage: 'The shop is up to date.',
	sockets: [
		// Fields outside a group.
		{
			id: 'name',
			type: 'text',
			label: 'Shop name',
			placeholder: 'Corner shop',
			maxLength: 60,
		},
		{
			id: 'about',
			type: 'textarea',
			label: 'About',
			description: 'Shown under the shop name.',
		},
		{
			type: 'group',
			id: 'contact',
			label: 'Contact',
			description: 'How customers reach you.',
			layout: { type: 'card', isCollapsible: false },
			children: [
				{ id: 'email', type: 'email', label: 'Email' },
				{ id: 'website', type: 'url', label: 'Website' },
				{ id: 'map_key', type: 'password', label: 'Map key' },
			],
		},
		{
			type: 'group',
			id: 'orders',
			label: 'Orders',
			children: [
				{ id: 'open', type: 'toggle', label: 'Take orders' },
				{ id: 'guests', type: 'checkbox', label: 'Allow guests' },
				{ id: 'gifts', type: 'boolean', label: 'Offer gift wrap' },
				{
					id: 'currency',
					type: 'select',
					label: 'Currency',
					choices: currencies,
					default: 'EUR',
				},
				{
					id: 'per_page',
					type: 'radio',
					label: 'Products per page',
					choices: [ 12, 24, 48 ],
					default: 24,
				},
				{
					id: 'size',
					type: 'toggleGroup',
					label: 'Picture size',
					choices: [ 'small', 'large' ],
				},
				{
					type: 'group',
					id: 'amounts',
					layout: 'row',
					children: [
						{
							id: 'tax',
							type: 'number',
							label: 'Tax rate',
							min: 0,
							max: 100,
							step: 0.1,
						},
						{
							id: 'max_items',
							type: 'integer',
							label: 'Items per order',
							min: 1,
						},
					],
				},
			],
		},
		{
			type: 'group',
			id: 'sale',
			label: 'Sale',
			children: [
				{ id: 'sale_color', type: 'color', label: 'Badge color' },
				{ id: 'sale_day', type: 'date', label: 'Sale day' },
				{ id: 'sale_end', type: 'datetime', label: 'Sale ends' },
			],
		},
		{
			id: 'links',
			type: 'repeater',
			label: 'Links',
			children: [
				{ id: 'text', type: 'text', label: 'Link text' },
				{ id: 'target', type: 'url', label: 'Link address' },
			],
		},
	],
} );
```

### Field types

| `type` | DataForms type | Control | Value | When cleared |
|---|---|---|---|---|
| `text` | `text` | one line | string | `""` |
| `textarea` | `text` | `textarea` | string | `""` |
| `number` | `number` | number input | number | `null` |
| `integer` | `integer` | number input | whole number | `null` |
| `checkbox`, `boolean` | `boolean` | checkbox | `true` or `false` | `false` |
| `toggle` | `boolean` | `toggle`, a switch | `true` or `false` | `false` |
| `select` | `text` | select | the choice, with its own type | `""` |
| `radio` | `text` | `radio` | the choice, with its own type | `""` |
| `toggleGroup` | `text` | `toggleGroup`, a row of buttons | the choice, with its own type | `""` |
| `email`, `url`, `password` | same name | the control of that type | string | `""` |
| `color` | `color` | text input with a picker | string: `"#112233"` from the picker, `"#112233f2"` when it is transparent; typed text as typed, such as `"red"` | `""` |
| `date` | `date` | date input with a calendar | string such as `"2026-03-04"` | `""` |
| `datetime` | `datetime` | date and time input with a calendar | string such as `"2026-03-04T05:06:00.000Z"`, in UTC. The screen shows it in the site's time zone. | `""` |
| `repeater` | none | rows, see [Repeaters](#repeaters) | list of objects | `[]` |

Text is stored as it was typed. Nothing is removed from it, so escape it when you print it.

A field of any other type shows the notice "Unknown socket type" in its place, unless you [register the type](#a-field-type-of-your-own).

### Field keys

| Key | Meaning |
|---|---|
| `id` | Required. The name the value is stored under. A field without one, or with an id that is already used on the page, is skipped with a console warning. The fields of a repeater row have their own set of ids. |
| `type` | One of the types above, or one you registered. |
| `label` | The field's name on the screen. Without one the `id` is shown. |
| `description` | Help text near the field. `help` is read when there is no `description`. It is not shown for a read-only field. |
| `placeholder` | Shown in an empty control, where the control has room for it. |
| `default` | Shown while nothing is stored, or when the stored value cannot be read as the field's type. Showing it does not store it. |
| `readOnly` | `true` shows the value without a control. See [Read-only fields](#read-only-fields). |
| `choices` | The values to choose from. See [Choices](#choices). |
| `control` | The DataForms control to use instead of the one in the table: `adaptiveSelect`, `array`, `checkbox`, `color`, `combobox`, `date`, `datetime`, `email`, `integer`, `number`, `password`, `radio`, `select`, `telephone`, `text`, `textarea`, `time`, `toggle`, `toggleGroup` or `url`. Any other name is ignored with a console warning. The control does not change what is stored: a `number` with `control: 'text'` stores a number, and text that is not one makes the page invalid and is not stored. A control that can never give the type, such as `toggle` for a `text`, is ignored with a warning too. |
| `min`, `max` | Limits of a `number`, `integer`, `date` or `datetime`. |
| `maxLength` | Longest text of a `text`, `textarea`, `email`, `url` or `password`. |
| `step` | For a `number` only. See below. |

You can add keys of your own. The package ignores them, and your own field types can read them.

There is no `required` key and no pattern key. A field can always be left empty.

**`step`** never stops a save and never changes what was typed. It only sets how far the arrow keys move a `number`: by `0.01`, unless `step` changes that:

- A power of ten below 1, such as `0.1` or `0.0001`, becomes the step of the control.
- Another step with more than two decimals gives the control that many decimals: with `0.125` it works in steps of `0.001`.
- Any other step, such as `5` or `0.25`, changes nothing. The control still works in steps of `0.01`.

An arrow key also rounds: in steps of `0.01`, the up arrow takes `1.125` to `1.14`. It does not stop at `min` or `max`. An `integer` always moves in steps of 1.

**A number stays as it was typed.** Leaving the field or pressing Enter does not round it and does not set it to a limit, and a field that is only visited keeps its stored value. A number beyond `min` or `max`, or an `integer` with decimals, is reported when the page is saved.

If values have to be multiples of your `step`, check that on the server.

### Old spellings

The screen reads values that were stored in another form, as older code often did. `"1"`, `1`, `"on"` and `"true"` are shown as checked, and `"5"` as the number 5. The page does not rewrite such a value until someone edits the field.

### Choices

`choices` is a list of plain values, or of objects such as `{ value: 'EUR', label: 'Euro' }`.

- A `select`, `radio` or `toggleGroup` stores the choice with the type you declared: choosing `24` from `[ 12, 24, 48 ]` stores the number 24. A `text`, `number` or `integer` field can have `choices` too. It is drawn as a select and stores its own type, so a `text` field stores `"24"`. Choices can be strings, numbers, `true` and `false`.
- A select gets an empty option, shown as "—", so that the value can be cleared. To name it yourself, include a choice with the value `''`.
- `checkbox` and `boolean` fields with `choices` and no `control` are drawn as a select. This is a rule of DataForms.
- Do not give a boolean field an empty choice such as `{ value: '', label: 'Choose' }`. An empty value reads as `false`, so the field would get two choices valued `false`.
- `choices` can be a function that returns the list, or a promise of it. The value is then **not checked** against the list, so the server has to do that. From PHP you cannot send a function.

### Read-only fields

A read-only field shows its value as text. It never stops a save, whatever its value, because the person could not correct it.

A field named or declared `password` never shows its value when it is read-only: you see a mask of fixed length. The one exception is a field type with a `render` of its own, described in [EXTENSIBILITY.md](EXTENSIBILITY.md#showing-a-value).

## Groups and layouts

A group arranges fields and stores nothing itself. Its fields are stored under their own ids, as if the group were not there.

| Key | Meaning |
|---|---|
| `type` | `group`. A socket with `children` and no `type` is a group too. |
| `id` | Optional, but recommended. |
| `label` | The heading. |
| `description` | Shown **only by the `card` layout**. The other layouts of DataForms do not draw it. |
| `layout` | A layout's name, or an object with its options. `regular` when left out. |
| `children` | The sockets inside, groups included. A group with nothing in it is not drawn. |

The layouts are those of DataForms, and their options are passed on as you give them:

| `layout` | Draws | Some options |
|---|---|---|
| `regular` | fields one under another, under a heading | none |
| `card` | a box with a header that can be folded | `isOpened`, `isCollapsible`, `withHeader`, `summary` |
| `row` | fields next to each other | `alignment`, `styles` |
| `panel` | a summary that opens the fields | `openAs` (`'dropdown'` or `'modal'`), `summary`, `labelPosition` |
| `details` | a line that unfolds the fields | `summary` |

For example: `layout: { type: 'card', isOpened: false }`.

With `openAs: 'modal'` the fields open in a modal with the buttons "Apply" and "Cancel". Edits reach the page only on "Apply", with one exception: [a custom field in a repeater row that writes a field of the page](EXTENSIBILITY.md#fields-in-a-modal). The modal does not check choices or repeater rows. The page does, before it saves.

**Give groups an `id`** when the config can change while the page is open. A group without one is named `group-1`, `group-2` and so on by its position, so a new group before it changes its name, and the open tab can move to another group.

## Repeaters

A repeater is a list of rows. Every row has the fields in `children`, and is stored as an object keyed by their ids: `[ { text: 'Home', target: 'https://example.com' } ]`. Its keys are `id`, `label`, `description`, `default`, `readOnly` and `children`. The children can be groups, custom fields and other repeaters.

- A new row starts with the defaults of its fields, and these are stored with it. Existing rows are never filled in.
- One invalid value in a row stops the save of the page.
- A stored entry that is not a row (a string, a number or `null`) is drawn as an empty row that shows the defaults of its fields. It can be removed. Editing it replaces only that entry.
- A read-only repeater shows how many rows it has, such as "3 rows", and never stops a save.

## Sections

The page is split at its top level into sections. Each group is a section, and so is each run of fields between groups. The page option `sections` says how they are arranged:

- `stack`, the default: one under another, in the order of the config.
- `tabs`: one tab for each group, named by its label. All fields outside groups go into a first tab, named after the page's `title`.

A `card` group shown in a tab has no header and is always open, because the tab already shows its name. `isCollapsible`, `isOpened: false` and `summary` have no effect there.

You can also [write a section layout](#a-section-layout-of-your-own).

## Page options

These are the options of `createSocketsWpRoot( appId, options )` and of `SocketsWpApp`. All are optional.

| Option | Meaning | Default |
|---|---|---|
| `sockets` | The list of sockets. | none |
| `title` | The page's heading. Without one there is no heading. | none |
| `selector` | A CSS selector for the root element. Only for `createSocketsWpRoot`. | `#wp-sockets-root-{appId}` |
| `store` | Where the values are kept: `'option'`, `'user'`, `'rest'`, a name you registered, or a store hook. An unknown name shows an error and no form. | `'option'` |
| `storeOptions` | An object passed to the store. | `{}` |
| `sections` | `'stack'`, `'tabs'` or a name you registered. An unknown name gives a console warning and `stack`. | `'stack'` |
| `withSaveButton` | Whether there is a Save button. | `false` |
| `autosave` | Whether changes are saved without the button. | `false` |
| `savedMessage` | The notice after a save. | "Settings saved." |
| `saveErrorMessage` | The notice after a save that failed. | "Settings could not be saved. Please try again." |

With neither `withSaveButton` nor `autosave`, nothing is ever saved.

## Saving and checking

While the values are loading the page shows a spinner. If they cannot be loaded it shows an error, with the store's own message under it, and writes that error to the browser's console. In both cases there is no form and no Save button.

**What is checked.** Before a save the page checks `min`, `max`, `maxLength`, that a chosen value is one of `choices`, and what DataForms checks for the type itself, such as the form of an email address. The form of a `url` is not: for a malformed address the control shows the browser's own error, but Save still sends the value. An empty field is valid. Every section counts, also a tab that is not open, and every repeater row. If something is wrong, Save sends nothing and shows a notice that names the fields; each field then shows its own message.

A text input stops at `maxLength`. A number beyond `min` or `max` can be typed: it [stays as it is](#field-keys) and is not saved. A value that was already stored and is not valid is shown as it is too, with its message after you press Save or leave the field.

**The server decides what is valid.** The checks on the screen are there to help the person. Anyone can send a request without the screen, so check every value again in PHP.

**Autosave** saves one second after the last change, and once more after a save during which something was edited. It waits while a field is invalid, also one that nobody edited, and says so as Save does: a notice names the fields, and each shows its message. The notice comes once for the same fields, and goes away when the page is valid again. A save that fails shows a notice too, and is tried again only after the next edit. A save that succeeds shows none.

**An edit made during a save** is kept, and applied again when the save is done.

**Two apps on one admin page.** `option` keeps all apps' values in one WordPress record, the site settings, and `user` in another, the current user. `isSaving` describes the whole record. So if two apps on a page both use `option`, or both use `user`, a save by one delays the autosave of the other and hides its "Settings saved." notice.

## Built-in stores

| `store` | Keeps the values in | A save sends |
|---|---|---|
| `option` | the WordPress option named by the app id | all values of the page |
| `user` | a field named by the app id on the current user | all values of the page |
| `rest` | a REST route of your own | only the changed values |

Because `option` and `user` send everything, a save also puts back old values of fields that someone else changed since the page was loaded. `rest` does not have this problem.

A save with nothing edited sends no request with any of the three, and counts as a save that succeeded: the page says "Settings saved.".

All three ignore edits while the values are loading and after a failed load. `saveSettings()` then sends nothing and resolves to `false`.

### `option`

It uses WordPress's settings route, `/wp/v2/settings`, which only people with the capability `manage_options` can use. WordPress offers an option there only if you register it with `show_in_rest`. List every field in the schema, because WordPress refuses a value with a key that the schema does not know:

```php
add_action( 'init', function () {
	register_setting(
		'my_plugin',
		'my_plugin',
		array(
			'type'         => 'object',
			'default'      => array(),
			'show_in_rest' => array(
				'schema' => array(
					'type'       => 'object',
					'properties' => array(
						'shop_name' => array( 'type' => 'string' ),
						// A cleared number is null.
						'low_stock' => array( 'type' => array( 'integer', 'null' ) ),
					),
				),
			),
		)
	);
} );
```

The second argument is the option's name, and has to be the app id. If the option is not registered in this way, the page shows an error that names it, and no form.

You can set `'additionalProperties' => true` in the schema instead of listing the fields. WordPress then accepts any key with any value, so check the values yourself in a `sanitize_callback`. The Composer package registers the option for you in this way, and checks each field itself.

### `user`

It reads and writes a field named by the app id on the REST record of the current user. The field sits next to `name` and `email`, not inside `meta`, so `register_meta()` is not enough. Without the field the page shows an error that names it, and no form. Add it yourself:

```php
add_action( 'rest_api_init', function () {
	register_rest_field(
		'user',
		'my_plugin',
		array(
			'get_callback'    => function ( $user ) {
				return get_user_meta( $user['id'], 'my_plugin', true ) ?: array();
			},
			'update_callback' => function ( $values, $user ) {
				// Everything is sent. Keep the fields you know, cleaned.
				$clean = array( 'compact' => ! empty( $values['compact'] ) );

				update_user_meta( $user->ID, 'my_plugin', $clean );
			},
			'schema'          => array(
				'type'    => 'object',
				'context' => array( 'edit' ),
			),
		)
	);
} );
```

### `rest`

It needs `storeOptions.path`, the path of a REST route that you write:

```js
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
```

The route answers a `GET` with an object of values. It takes a `POST` with only the values that were changed, and answers with **all** values as they are now stored. What it answers is what the screen then shows, so a value you clean on the server is seen cleaned.

```php
add_action( 'rest_api_init', function () {
	$respond = function () {
		return rest_ensure_response( get_option( 'my_newsletter', array() ) );
	};
	$can_manage = function () {
		return current_user_can( 'manage_options' );
	};

	register_rest_route(
		'my-newsletter/v1',
		'/settings',
		array(
			array(
				'methods'             => 'GET',
				'permission_callback' => $can_manage,
				'callback'            => $respond,
			),
			array(
				'methods'             => 'POST',
				'permission_callback' => $can_manage,
				'callback'            => function ( WP_REST_Request $request ) use ( $respond ) {
					$values = get_option( 'my_newsletter', array() );

					foreach ( array( 'sender', 'subject' ) as $id ) {
						if ( isset( $request[ $id ] ) ) {
							$values[ $id ] = sanitize_text_field( $request[ $id ] );
						}
					}
					update_option( 'my_newsletter', $values );

					return $respond();
				},
			),
		)
	);
} );
```

If a path is loaded more than once, only the latest load counts, for the values and for the error. React's strict mode, which is used in development, loads twice.

## Extending it

There are three things you can add: field types, stores and section layouts. Each has a function that takes the app id first. What you register belongs to that app only, so it cannot change another plugin's page. Register before the page is drawn.

This section has one example of each. [EXTENSIBILITY.md](EXTENSIBILITY.md) has the details.

### A field type of your own

A field type is a React component that gets the value and a function to change it.

```js
import {
	createSocketsWpRoot,
	registerFieldType,
} from '@andreilupu/wp-sockets-js';
import { RangeControl } from '@wordpress/components';

function PercentEdit( { socket, value, onChange, validity } ) {
	const problem = Object.values( validity ?? {} ).find(
		( { type } ) => type === 'invalid'
	);

	return (
		<RangeControl
			label={ socket.label }
			help={ problem?.message ?? socket.description }
			value={ value }
			onChange={ onChange }
			min={ 0 }
			max={ 100 }
			__next40pxDefaultSize
			__nextHasNoMarginBottom
		/>
	);
}

registerFieldType( 'my_gallery', 'percent', {
	edit: PercentEdit,
	type: 'number',
} );

createSocketsWpRoot( 'my_gallery', {
	title: 'My Gallery',
	withSaveButton: true,
	sockets: [
		{
			id: 'quality',
			type: 'percent',
			label: 'Picture quality',
			min: 0,
			max: 100,
			default: 80,
		},
	],
} );
```

`type: 'number'` tells the page to read the value as a number, so that a stored `"80"` arrives as 80, and to check it with the socket's `min` and `max`. The component receives the result as `validity` and shows it itself.

### A store of your own

A store is a React hook. [The first example](#using-it-alone-with-your-own-store) has one written in full and passes it as the option `store`. To use a store by name, register it with `registerStore`, as [EXTENSIBILITY.md](EXTENSIBILITY.md#registering-a-store) shows. If you can write a REST route, you may not need your own store: [`rest`](#rest) already works with any route that follows its two rules.

### A section layout of your own

A section layout decides where the sections go. This one puts a list of links above them. It also reads `helpUrl`, a key that the package does not know.

```js
import {
	createSocketsWpRoot,
	registerSectionLayout,
} from '@andreilupu/wp-sockets-js';

function ContentsLayout( { sections, renderSection } ) {
	return (
		<>
			<nav aria-label="Contents">
				{ sections.map( ( { id, label } ) => (
					<a key={ id } href={ `#${ id }` }>
						{ label }
					</a>
				) ) }
			</nav>
			{ sections.map( ( section ) => (
				<section key={ section.id } id={ section.id }>
					<h2>{ section.label }</h2>
					{ section.socket.helpUrl && (
						<a href={ section.socket.helpUrl }>Help</a>
					) }
					{ renderSection( { ...section, label: '' } ) }
				</section>
			) ) }
		</>
	);
}

registerSectionLayout( 'my_forum', 'contents', ContentsLayout );

createSocketsWpRoot( 'my_forum', {
	title: 'My Forum',
	withSaveButton: true,
	sections: 'contents',
	sockets: [
		{ id: 'forum_name', type: 'text', label: 'Forum name' },
		{
			type: 'group',
			id: 'posting',
			label: 'Posting',
			helpUrl: 'https://example.com/help/posting',
			children: [
				{ id: 'max_links', type: 'integer', label: 'Links per post' },
			],
		},
	],
} );
```

## Upgrading from 0.1

Version 0.2 draws every page with DataForms and replaces naming conventions with functions. The names below are gone. The page option `mode`, the type `dataform`, and `grid`, `itemStyle` and `responsive` on a group or repeater each give one console warning that names the replacement. The others give none.

| In 0.1 | Now |
|---|---|
| Page option `mode: 'tabs'` | `sections: 'tabs'` |
| Page option `mode: 'panel'` | `sections: 'stack'`, the default |
| Socket type `dataform` | `group` with a `layout`. The old type shows the "Unknown socket type" notice, and its children are not drawn. |
| `grid`, `itemStyle` and `responsive` on a group or repeater | A DataForms layout such as `row` |
| `style` and `responsive` on a field, `style` on a repeater | Nothing. They are ignored without a warning. |
| In tabs, a group's `title`, used before its `label` | Only `label` is used. `title` is ignored without a warning. |
| In tabs, a tab for each field outside a group | All these fields share the first tab, named after the page's `title`. Put a field in a group to give it a tab. |
| Filter `{appId}Sockets.socketType{Type}` and action `sockets.loadTypes` | `registerFieldType( appId, name, … )`. The component gets `value` and `onChange` as props. |
| The prop `options` of a component of your own, which held the field's configuration | The prop `socket` |
| The third item of `useSocketValue()`, which was the whole data helper, with `saveSettings`, `isSaving` and the rest | An object with only `getSetting`, `setSetting` and `setSettings` |
| `getSetting()` gives `null` for a setting without a value | It gives `undefined` |
| The prop `RenderSocketList` of `SocketsWpApp` | Nothing. The component draws its fields itself. |
| Filter `sockets_data_helper_{appId}` | The page option `store` |
| `useOptionDataHelper` | `useOptionStore` |
| `useUserDataHelper` | `useUserStore` |
| `useApiFetchDataHelper` | `useRestStore`, the store `rest` |
| A data helper of your own | A [store](EXTENSIBILITY.md#stores). The contract gained `isLoading` and `loadError`, and has no `undo`, `redo`, `hasUndo` or `hasRedo`. |
| `@andreilupu/wp-sockets-js/legacy` and `legacy/style.css` | Nothing. WordPress 6.x is not supported. |
| `DataFormSocket`, `DataFormLegacySocket`, `canUseDataForms`, `compileSockets`, `isCompilable`, `NAMED_CONTROLS`, `NATIVE_TYPE_MAP`, `UNSUPPORTED_TYPES`, `useSocketSetup`, `useSocketEntities` | Nothing. They were internal. |

The filters do not warn: a function hooked to one is simply never called. The npm package no longer sets a global variable either, so import what you need.

What is stored changes too, when a field is edited:

- A number is stored as a number. In 0.1 a `number` field outside a `dataform` stored what was typed, as a string such as `"5"`.
- A cleared number is stored as `null`.
- A choice is stored with the type you declared. In 0.1 a `select` outside a `dataform` stored a string.
- Inside a `dataform`, a `number` was a whole number. It now accepts decimals: use the type `integer` for whole numbers.
- Inside a `dataform`, a `date` stored a date and a time, such as `"2026-03-04T05:06:00.000Z"`. It now stores `"2026-03-04"`, and shows the old form as an empty input. Use the type `datetime` to keep the old form.
- Inside a `dataform`, `url` and `color` were plain text fields. Both are still stored as strings. They now have a control of their own, and a text that is not a color is refused.
- A new repeater row is stored with the defaults of its fields. In 0.1 it started empty.

Look for strict comparisons in your PHP code that rely on the old forms, such as `'5' === $value`.

## License

GPL-2.0-or-later

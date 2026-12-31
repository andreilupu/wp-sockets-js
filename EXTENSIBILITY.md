# Extending WP Sockets (JS)

[Readme.md](Readme.md) explains how to describe a settings page. This document is for adding what the package does not have: a field type, a place to keep the values, or another arrangement of the page.

A few words used throughout:

- A **socket** is one item of a page's config, most often a field.
- The **app id** names one settings page. It is the first argument of `createSocketsWpRoot`.
- **DataForms** is the form component of WordPress's `@wordpress/dataviews` package. It draws every form here.

- [The three functions](#the-three-functions)
- [Field types](#field-types)
- [Stores](#stores)
- [Section layouts](#section-layouts)
- [Fields that abilities can describe](#fields-that-abilities-can-describe)
- [Extending a page the PHP package draws](#extending-a-page-the-php-package-draws)

## The three functions

| Function | Adds |
|---|---|
| `registerFieldType( appId, name, { edit, render, type, control } )` | A value for `type` in a socket |
| `registerStore( appId, name, useStore )` | A value for the page option `store` |
| `registerSectionLayout( appId, name, Component )` | A value for the page option `sections` |

- A registration belongs to one app id. Two plugins can use the same name without affecting each other.
- Call them before the page is drawn.
- Registering a name again replaces the earlier registration. This includes the names of built-in types, stores and layouts, for that app only.
- A registration with nothing in it is ignored, with a console warning.

## Field types

`registerFieldType` takes an object with at least one of `edit`, `type` and `control`:

| Key | Meaning |
|---|---|
| `edit` | A React component that edits the value. |
| `render` | A React component that shows the value without editing it. Optional. |
| `type` | The DataForms type of the value, such as `number`, `date` or `email`. It decides how the value is read, checked and formatted. Optional. |
| `control` | The name of a DataForms control, to use instead of an `edit` component. |

Without `edit`, the field is drawn by DataForms: `{ type: 'telephone' }` is a complete field type. Without `edit` and `type`, the type is `text`, so `{ control: 'toggle' }` alone gives a text input and a console warning: a toggle needs `type: 'boolean'`.

### Editing a value

An `edit` component receives four props and nothing else:

| Prop | Meaning |
|---|---|
| `socket` | The socket's whole config, with any keys of your own. |
| `value` | The current value, or the `default` when nothing is stored. Its form depends on the declared `type`, see below. |
| `onChange( value )` | Stores the new value as an edit. It is saved with the page. |
| `validity` | What is wrong with the value, or `undefined`. |

[The Readme](Readme.md#a-field-type-of-your-own) has an example. With an `edit` of your own, these things are up to you:

- **The label, the description and the messages.** Draw `socket.label` and `socket.description` yourself. `validity` is an object with one entry for each check that failed, such as `{ max: { type: 'invalid', message: 'Value is above the maximum.' } }`. If you do not show the message, the person only sees the field's name in the notice after pressing Save.
- **What is checked.** Without a `type` nothing is. With one, the checks of that DataForms type apply, together with those of `min`, `max` and `maxLength` that the type knows. `choices` are never checked for you.
- **The form of the value.** With a `type`, you get what a built-in field of that type would get. For `number`, a stored `"5"` arrives as 5, and for `boolean`, `"1"`, `"on"` and `"true"` arrive as `true`. When nothing is stored and there is no `default`, or when the value is cleared, you get `null` for `number` and `integer`, `false` for `boolean`, and `''` for the types that hold text. Note that a default such as `{ value = 0 }` in your component's props does not replace `null`. **Without a `type`** you get the stored value as it is, and `undefined` when there is none; so also with the types `array` and `media`, which hold lists and objects. Reading a value never rewrites what is stored. What you give to `onChange` is stored in the declared type as well: `"5"` becomes 5 for `number`. A value that cannot be read as the type is not stored, and the page is invalid until it is replaced. In a read-only field, which the person could not correct, such a value is ignored instead: the field keeps the value it had, the page can be saved, and the console has a warning. Only your own code can cause this, with `useSocketValue` or with a `default` in a new repeater row.
- **Clearing.** Never call `onChange( undefined )`. JSON leaves out keys that are `undefined`, so the server would not hear about the change. Send `null` for a number and `''` for text or a choice.

If a component throws an error, a notice takes its place and the rest of the page keeps working.

### Showing a value

DataForms shows a value without a control in a read-only field, in the summary of a `panel` group, and in the header of a `card` or `details` group whose layout names the field as its `summary`. Your `render` is used in all of them. It receives `{ socket, value }`.

```js
import {
	createSocketsWpRoot,
	registerFieldType,
} from '@andreilupu/wp-sockets-js';
import { CheckboxControl } from '@wordpress/components';

const DAYS = { fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };

function DaysEdit( { socket, value = [], onChange } ) {
	return (
		<fieldset>
			<legend>{ socket.label }</legend>
			{ Object.entries( DAYS ).map( ( [ day, name ] ) => (
				<CheckboxControl
					key={ day }
					label={ name }
					checked={ value.includes( day ) }
					onChange={ ( isChecked ) =>
						onChange(
							isChecked
								? [ ...value, day ]
								: value.filter( ( other ) => other !== day )
						)
					}
					__nextHasNoMarginBottom
				/>
			) ) }
		</fieldset>
	);
}

function DaysRender( { value = [] } ) {
	return <span>{ value.map( ( day ) => DAYS[ day ] ).join( ' and ' ) }</span>;
}

registerFieldType( 'my_events', 'days', {
	edit: DaysEdit,
	render: DaysRender,
} );

createSocketsWpRoot( 'my_events', {
	title: 'My Events',
	withSaveButton: true,
	sockets: [
		{ id: 'event_days', type: 'days', label: 'Event days' },
		{
			id: 'office_days',
			type: 'days',
			label: 'Office days',
			default: [ 'fri', 'sat' ],
			readOnly: true,
		},
	],
} );
```

Without a `render`, a field with an `edit` of its own is shown like this:

| Value | Shown as |
|---|---|
| a simple value | text, or as DataForms shows the declared `type`; "Yes" or "No" for a boolean without one |
| a list of simple values | the values, joined: "fri, sat" |
| a list of rows | "3 rows" |
| an object | "3 values" |

**Passwords.** A field whose socket type is `password`, or whose registration has `type: 'password'`, never shows its value when it is read-only. A single value becomes a mask. For a list or an object only a count is shown ("3 rows", "3 values"), and only if the registration declares no `type` or one that holds lists; otherwise nothing is shown. But a `render` that you register is used as given and receives the real value, so hiding it is then your job.

### Replacing a built-in type

Register the name of a built-in type to change how it is drawn on your page. Other apps keep the original.

```js
import {
	createSocketsWpRoot,
	registerFieldType,
} from '@andreilupu/wp-sockets-js';
import { BaseControl, ColorPalette } from '@wordpress/components';

const BRAND_COLORS = [
	{ name: 'Ink', color: '#1d2327' },
	{ name: 'Sea', color: '#2271b1' },
];

function BrandColorEdit( { socket, value, onChange } ) {
	return (
		<BaseControl __nextHasNoMarginBottom>
			<BaseControl.VisualLabel>{ socket.label }</BaseControl.VisualLabel>
			<ColorPalette
				aria-label={ socket.label }
				colors={ BRAND_COLORS }
				value={ value }
				// The palette gives `undefined` when the color is cleared.
				onChange={ ( color ) => onChange( color ?? '' ) }
				disableCustomColors
			/>
		</BaseControl>
	);
}

// A component of your own in place of the color control.
registerFieldType( 'my_theme', 'color', {
	edit: BrandColorEdit,
	type: 'color',
} );

// Another control of DataForms in place of the select.
registerFieldType( 'my_theme', 'select', { control: 'radio' } );

createSocketsWpRoot( 'my_theme', {
	title: 'My Theme',
	withSaveButton: true,
	sockets: [
		{ id: 'accent', type: 'color', label: 'Accent color' },
		{
			id: 'columns',
			type: 'select',
			label: 'Columns',
			choices: [ 1, 2, 3 ],
			default: 2,
		},
	],
} );
```

The first registration has an `edit`, so the rules above apply to it. The second only changes the control. It still behaves as a `select`, and stores a choice with its declared type.

### Reading and writing another field

`useSocketValue( id )` gives a component the value of any field and a function to change it, like React's `useState`. For the component's own value use the props.

```js
import {
	createSocketsWpRoot,
	registerFieldType,
	useSocketValue,
} from '@andreilupu/wp-sockets-js';
import { Button } from '@wordpress/components';

function BannerPreset( { socket, onChange } ) {
	const [ width, setWidth ] = useSocketValue( 'width' );
	const [ height, setHeight ] = useSocketValue( 'height' );

	const choose = ( preset ) => {
		onChange( preset.name );
		setWidth( preset.width );
		setHeight( preset.height );
	};

	return (
		<div role="group" aria-label={ socket.label }>
			<p>{ `Now ${ width } by ${ height } pixels` }</p>
			{ socket.presets.map( ( preset ) => (
				<Button
					key={ preset.name }
					variant="secondary"
					onClick={ () => choose( preset ) }
					__next40pxDefaultSize
				>
					{ preset.name }
				</Button>
			) ) }
		</div>
	);
}

registerFieldType( 'my_banner', 'bannerPreset', { edit: BannerPreset } );

createSocketsWpRoot( 'my_banner', {
	title: 'My Banner',
	withSaveButton: true,
	sockets: [
		{
			id: 'preset',
			type: 'bannerPreset',
			label: 'Preset',
			presets: [
				{ name: 'Wide', width: 1200, height: 300 },
				{ name: 'Square', width: 600, height: 600 },
			],
		},
		{ id: 'width', type: 'integer', label: 'Width', default: 800 },
		{ id: 'height', type: 'integer', label: 'Height', default: 200 },
	],
} );
```

- The value is the one the screen shows, so defaults are applied. `800` above is a default that is not stored.
- Writes that follow each other in one event handler are all kept.
- The hook returns a third item, an object with `getSetting( id )`, `setSetting( id, value )` and `setSettings( { id: value } )`, for when the ids are not known in advance or several values change at once.
- **Inside a repeater row an id means the row first.** `useSocketValue( 'width' )` is the `width` of the same row if the row has such a field. If not, it is that of the row around it when repeaters are nested, and then that of the page.
- An id that is no field at all is read from and written to the store as it is.
- Outside a page the hook gives `undefined` and a function that does nothing, and the third item is `null`.

### Fields in a modal

A group with the layout `{ type: 'panel', openAs: 'modal' }` opens its fields in a modal with the buttons "Apply" and "Cancel". While it is open, your component works on a draft: "Apply" stores what it wrote, "Cancel" drops it. This holds for the field's own value, and for `useSocketValue` with a field of the same scope: the same row inside a repeater, the page elsewhere.

There are three cases where it does not work as you would expect:

- A field **in a repeater row** that writes a field **of the page** writes straight to the store. "Cancel" does not undo it.
- With a repeater inside a repeater, a field in a modal of an inner row that writes a field of the **outer row** loses that write on "Apply".
- If **two custom fields** in a modal inside a row both write before the next render, for example each in an effect when it mounts, the second overwrites the first.

## Stores

A store loads and saves the values of a page. It is a React hook that is called with the app id and the page's `storeOptions`, and returns an object:

| Key | Meaning |
|---|---|
| `isLoading` | `true` until the stored values have arrived. |
| `loadError` | The error if loading failed. Otherwise empty. The page shows its `message` and writes the error to the console. |
| `getSetting( id )` | The current value, edited or stored. `undefined` when nothing is stored, `null` for a number that was cleared. |
| `setSetting( id, value )` | Edits one value. |
| `setSettings( values )` | Edits several values in one step. `values` is an object keyed by id. |
| `saveSettings()` | Saves the edits. Returns a promise that resolves to something truthy when they were saved. When not, it resolves to something falsy or rejects. |
| `isSaving` | Whether a save is under way. |
| `hasUnsavedEdits` | Whether there are edits that are not saved. |

[The Readme](Readme.md#using-it-alone-with-your-own-store) has a store written in full that keeps all the rules below. `src/stores/useRestStore.js` in this package is another.

### The rules of a store

- **`getSetting` is current at once.** After `setSetting( 'a', 1 )`, `getSetting( 'a' )` gives 1 in the same event handler, before React renders again. A custom field may write twice in a row, and the second write builds on the first. React state alone is not enough, because it changes only with the next render. Keep the values in a ref.
- **`setSettings` merges.** It changes the ids it is given in the latest values, and leaves the others. The value of each id is replaced whole: a repeater's list is not merged with the old list.
- **`undefined` means that nothing is stored**, and the field's default is shown. A cleared number is `null`. Do not store `undefined` to clear a value, because JSON drops it.
- **Ignore edits while there are no values**: while loading, and after a failed load. A save of a page that never loaded could replace the stored values with empty ones. `saveSettings()` should then send nothing and resolve to `false`, as in the built-in stores.
- **Keep what is edited during a save.** When the save is done, put it on top of what the server stored.
- **Drop the saved edits before `saveSettings()` settles.** Autosave looks at `hasUnsavedEdits`. If it stays `true` after a save that succeeded, the page saves again every second. If it becomes `false` only a moment later, the "Settings saved." notice may not appear.
- **Keep the edits when a save fails**, so that the person can try again.
- **Take PHP's empty array as an empty object.** PHP sends `[]` for an array of values with nothing in it.

The page keeps its side too. It never calls `saveSettings()` while `isLoading`, `loadError` or `isSaving` is set. If you use a store outside a page, do the same. With `option` and `rest`, a second save sent while one is pending goes out at once, and the two answers can arrive in either order.

### Registering a store

You can pass the hook itself as the page option `store`, with no registration. Register it to use it by name, for example when the config is JSON, which cannot hold a function.

A store can also use a built-in one, and then it has all the rules above already:

```js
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
```

The built-in stores are exported as `useOptionStore`, `useUserStore` and `useRestStore`.

A hook passed as `store` has to **stay the same function** for as long as the page is open, so define it outside your components. React cannot change the hook that a component calls. To switch stores while the page is open, register them and change the name.

## Section layouts

A page is split into sections: each top-level group, and each run of fields between groups. A section layout is a component that arranges them. [The Readme](Readme.md#a-section-layout-of-your-own) has an example. It receives two props:

- `sections`, a list in the order of the config. Each section has:

  | Key | Meaning |
  |---|---|
  | `id` | The group's id. Made up by the package when the group has none, and for a run of fields. |
  | `label` | The group's label, or `''`. For a run of fields it is the page's title, or "General" if there is none. |
  | `description` | The group's description, or `''`. |
  | `socket` | The group's whole config, with any keys of your own. **For a run of fields it is an empty object**, `{}`. |

- `renderSection( section )`, which gives the form of that section.

Some rules:

- `renderSection` draws the `label` and `description` of the section it is given. If your layout shows the label itself, pass `{ ...section, label: '' }`, or it appears twice. A run of fields never gets a heading from `renderSection`.
- Pass on the `id` unchanged. An id that the page does not know gives an empty form, without an error.
- A `card` group with an empty label has no header, so it cannot be folded. For a `panel` group, and for a `details` group without a `summary`, the label is what the person clicks, so keep it. A `details` group with a `summary` shows the value of that field there, and not the label.
- Only the `card` layout draws a group's description. If you want it for the others, show `section.description` yourself.
- You do not have to draw every section at once. The page checks all of them before a save, drawn or not.

## Fields that abilities can describe

WordPress has an Abilities API, through which other programs can use a site. AI assistants reach it over MCP. The Composer package `andreilupu/wp-sockets`, in versions that support it, can offer a page's settings as abilities, so that an assistant can read and change them. It does so only for pages that use the `option` store.

The framework promises that the screen and such a client are equals: what a person can change on the page, the client can change too, under the same rules. A field type that exists only in JavaScript breaks this promise, because PHP knows nothing about its value and leaves it out.

So **do not put a field that abilities cannot describe on a page with a built-in store.** Describe it instead: give the socket a `schema` in PHP, which is a JSON Schema of its value. For the `days` field above:

```php
array(
	'id'     => 'event_days',
	'type'   => 'days',
	'label'  => 'Event days',
	'schema' => array(
		'type'  => 'array',
		'items' => array(
			'type' => 'string',
			'enum' => array( 'fri', 'sat', 'sun' ),
		),
	),
)
```

The PHP package then offers the field to abilities, and also checks it against the schema when the settings screen saves. Without a schema it stores what it receives, unchecked. If a value can be cleared, the schema has to allow the cleared form as well: `null` or `''`.

With a store of your own the rule does not apply: how other programs reach those values is up to you.

## Extending a page the PHP package draws

A page registered in PHP is drawn by the copy of this script that the Composer package loads. The Composer package has to ship version 0.2 first; the functions in this document do not exist in 0.1.

That script puts the whole public API on `window.WPSockets`. Take the functions from there:

```js
import { AnglePickerControl } from '@wordpress/components';

const { registerFieldType } = window.WPSockets;

function AngleEdit( { socket, value, onChange } ) {
	return (
		<AnglePickerControl
			label={ socket.label }
			// It is `null` when nothing is stored.
			value={ value ?? 0 }
			onChange={ onChange }
		/>
	);
}

registerFieldType( 'my_slider', 'angle', { edit: AngleEdit, type: 'integer' } );
```

**Do not import `@andreilupu/wp-sockets-js` in such a script.** The import would put a second copy of the package in your file. Each copy has its own registrations, so the page would never see yours.

The first argument is the app id. For a page registered in PHP that is its `id`, or its slug when it has no `id`.

Load your script on that page only, and make it depend on the handle `wp-sockets-js`:

```php
add_action( 'admin_enqueue_scripts', function ( $hook ) {
	// "my-slider" is the page's slug.
	if ( 'toplevel_page_my-slider' !== $hook ) {
		return;
	}

	$asset = include plugin_dir_path( __FILE__ ) . 'build/index.asset.php';

	wp_enqueue_script(
		'my-slider-fields',
		plugins_url( 'build/index.js', __FILE__ ),
		array_merge( $asset['dependencies'], array( 'wp-sockets-js' ) ),
		$asset['version'],
		true
	);
} );
```

The dependency makes your script run after the package's. The page is drawn a little later, once the document is ready. So call `registerFieldType` directly in your script, not inside `wp.domReady()` or another callback, or it may come too late.

The page's config then uses the new type:

```php
use function WPSockets\Core\wp_sockets_register_page;

add_action( 'init', function () {
	wp_sockets_register_page(
		'my-slider',
		array(
			'id'         => 'my_slider',
			'page_title' => 'My Slider',
			'menu_title' => 'My Slider',
			'sockets'    => array(
				array(
					'id'     => 'tilt',
					'type'   => 'angle',
					'label'  => 'Tilt',
					'schema' => array(
						'type'    => 'integer',
						'minimum' => 0,
						'maximum' => 360,
					),
				),
			),
		)
	);
} );
```

If you load the script file yourself (`dist/index.umd.js` in the npm package), keep two things in mind:

- It uses the scripts of WordPress through its globals, `wp.apiFetch` included, so all of them have to be loaded before it.
- It sets `window.WPSockets` only when no AMD loader, such as RequireJS, is on the page.

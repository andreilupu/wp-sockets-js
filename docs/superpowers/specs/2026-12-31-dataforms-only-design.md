# DataForms only, with explicit extension points: design

Date: 2026-12-31. Status: proposal for Andrei's approval. Package: `@andreilupu/wp-sockets-js`.

## Intent

WP Sockets is meant to become a trusted framework for admin options, proposed to the WordPress community, with full extensibility: a plugin developer can create their own store, fields or sections. This change makes the JavaScript package fit that goal:

- every built-in field is drawn by WordPress's DataForms, and nothing else;
- a plugin registers its own field types, stores and section layouts through functions, not naming conventions;
- the package can be used alone, with a store the developer writes.

## The framework's promises (Andrei, 2026-12-31)

1. **The JavaScript package stands alone.** Install it, use it, store values your own way. Possible and documented.
2. **The Composer package is drop-in.** A config is enough.
3. **Plugins do not break each other,** also in different versions of the framework.
4. **Use what WordPress already has.** DataViews and DataForms are part of the core vision.
5. **The screen and AI clients are equals.** What a person can do on the settings screen, an AI client can do through abilities (MCP), under the same rules. A change must not break the abilities.

## Decisions already made by Andrei

- DataForms is the only renderer. The WordPress 6.x build and the hand-made text, number, checkbox and select controls are removed. The package's minimum is WordPress 7.0.
- Supporting older WordPress is the plugin developer's choice, not the framework's.
- One list of built-in field types, valid anywhere on a page.
- The storage standard (see `wp-sockets-composer`, `docs/superpowers/specs/2026-12-31-storage-standard-design.md`) applies to built-in stores only. A custom store is free. Text is stored as typed.

## Goals

- A page is drawn by DataForms whether or not its config uses a container.
- Field types, stores and section layouts are registered with exported functions.
- Limits declared on a field (`min`, `max`, `maxLength`, `choices`) are checked on the screen, with a message next to the field.
- The screen shows the same value an AI client reads through abilities: defaults applied, old stored spellings read as their type.
- Two plugins cannot change each other's screens, whether each bundles the package or both use the copy the PHP package ships.
- The README shows the package used alone, with a store written by the developer.

## Non-goals

- New field types that the PHP package does not know yet (`telephone`, `time`, `array`, `media`). They are added to both packages together, later (promise 5: a field the screen can edit must be describable to abilities).
- Any change to the PHP package. What it must do to adopt this version is listed at the end.
- Per-field errors returned by the server. They come with the PHP package's own save route.
- Loading translations. Strings are made translatable; shipping translation files is later work.
- Undo and redo on the screen.

## Anti-goals

- A second way to draw built-in fields.
- An extension point that works only by knowing a naming pattern.
- A plugin's registration leaking into another plugin's screen.
- A field the screen can edit but abilities cannot describe, on a page that uses a built-in store.
- The screen undoing a change an AI client made at the same time to a field the person did not touch, on a store that can avoid it.
- Plugin authors having to follow every DataViews release: their custom field components talk to this package's contract, not to DataForms directly.

## Constraints (from the installed `@wordpress/dataviews` 21.0.1)

- `DataForm` takes `data`, `fields`, `form`, `onChange`, `validity`. `onChange` gives a partial; the caller merges.
- Built-in field types: `text`, `email`, `url`, `telephone`, `password`, `integer`, `number`, `boolean`, `date`, `datetime`, `time`, `color`, `array`, `media`. `textarea`, `radio`, `select`, `toggle`, `toggleGroup` are edit controls, not types.
- A field's `Edit` may be a component, the name of a built-in control, or `{ control, ...config }`. A component must be a plain function: `memo` and `forwardRef` objects are not recognised. Read-only fields and `panel` summaries use the field's `render`, not `Edit`.
- DataForms drops keys it does not know from a field definition, so a custom `Edit` never sees them.
- Validation rules: `required`, `elements`, `pattern`, `minLength`, `maxLength` (text-like types), `min`, `max` (numbers, dates), `custom`. `useFormValidity( item, fields, form )` returns `{ validity, isValid }`.
- The `elements` rule is on by default for a field with choices and rejects an empty value.
- The number control has no `step`: it derives the step from `format.decimals`, so only powers of ten are possible.
- Layouts: `regular`, `panel`, `card`, `row`, `details`, each with its own options. Groups nest with `children`, and each group can have its own layout. Only `card` draws a group's description.
- No tabs and no repeater. There is no public way to register controls or types.
- An empty `integer` or `number` is `undefined`.
- DataViews is not a WordPress script, so it is bundled. It needs the `wp-theme` and `wp-private-apis` script handles, which is why the minimum is WordPress 7.0.
- DataViews releases a major version every few months. The form API had breaking changes in 18 and 19.

## Approaches

1. **The page is made of DataForms (chosen).** The package compiles the socket tree: fields become DataForms fields, groups become DataForms groups with their layout, and the two things DataForms lacks, repeaters and custom fields, become fields with an `Edit` component supplied by the package, so they sit in place inside the form. Section layouts (stacked, tabs) arrange the top-level sections, each drawn by its own DataForm.
2. **One small DataForm per field.** Each socket wraps a single-field form. Rejected: it throws away DataForms' layouts, grouping and validation summary, which are the reason to rely on it.
3. **Keep the explicit `dataform` container.** Developers wrap fields in it, as today. Rejected: a page without the container would draw nothing once the hand-made controls are gone, and there would be two ways to build a page.

## Design

### Config vocabulary

A page is a list of sockets.

**Fields.** `{ id, type, label, description, placeholder, readOnly, choices, control, min, max, step, maxLength, default }`.

| Socket type | DataForms type | Edit control |
|---|---|---|
| `text` | `text` | default |
| `textarea` | `text` | `textarea` |
| `number` | `number` | default |
| `integer` | `integer` | default |
| `checkbox`, `boolean` | `boolean` | default (checkbox) |
| `toggle` | `boolean` | `toggle` |
| `select` | `text` | DataForms' default for a field with choices |
| `radio` | `text` | `radio` |
| `toggleGroup` | `text` | `toggleGroup` |
| `email`, `url`, `password`, `color`, `date`, `datetime` | same name | default |

- `choices` become DataForms `elements`. A socket's `control` overrides the control in the table.
- A `select`, `radio` or `toggleGroup` value keeps the type of the choice it matches, as the storage standard requires.
- An emptied `number` or `integer` is written to the store as `null` (DataForms gives `undefined`, which JSON would drop, and the storage standard says a cleared number is `null`).
- `step`: when it is a power of ten below 1 (`0.1`, `0.01`), it sets the number of decimals of the control. Any other `step` is not enforced on the screen; the server enforces it.

**What the screen shows (promise 5).** Between the store and the form sits one normalising step, so that a person sees what an AI client reads:

- a field with nothing stored shows its `default`;
- a stored value in an older spelling is shown as its type: `"1"`, `"on"`, `1` as checked; `"5"` as the number 5. The rules are the ones the PHP package uses when abilities read.

Only what the person changes is an edit. A default that was merely shown is not written.

**Groups.** `{ type: 'group', id?, label, description?, layout, children }`. `layout` is a DataForms layout: a name (`regular`, `card`, `panel`, `row`, `details`) or an object with that layout's options, passed through as given. Default `regular`. Groups nest. A group stores nothing. A group's `description` appears where the chosen DataForms layout draws it, which today is `card`.

**Repeater.** `{ type: 'repeater', id, label, children }` stays the package's own field. It is a field inside the form, with an `Edit` supplied by the package. Each row is drawn by its own DataForm built from `children`, and a row's values are an object keyed by child id.

**Page options.** `sockets`, `title`, `store`, `storeOptions`, `sections`, `withSaveButton`, `autosave`, `savedMessage`, `saveErrorMessage`.

**Removed, with no alias.** Each logs one console warning that names the replacement:

- the page option `mode`: use `sections` (`panel` was the old name of `stack`);
- the socket type `dataform`: use `group` with a `layout`;
- a group's grid, `itemStyle` and responsive overrides: use a DataForms layout such as `row`.

### Sections

A section is one top-level group, or a run of top-level fields that sit outside any group. Top-level order is kept. Every section is drawn by its own DataForm.

`sections` picks how they are arranged:

- `stack` (default): one under another. A run of loose fields is a section without a heading, in place.
- `tabs`: each group is a tab named by its label. All loose fields are collected into a first tab named after the page title.

### Extension points

Three exported functions. Registrations belong to one app (one page), named by its id, so a plugin cannot change another plugin's screen even when both use the same copy of the script.

```js
registerFieldType( appId, name, { edit, render, type, control } );
registerStore( appId, name, useStore );
registerSectionLayout( appId, name, Component );
```

They are called before the app is mounted.

**Field types.**

- `edit`: a React component that receives `{ socket, value, onChange, validity }`: the socket's whole config, the current value, a function that takes the new value, and the field's validity.
- `render` (optional): a component that receives `{ socket, value }`, used where DataForms shows a value without editing it (a read-only field, a `panel` summary). Without one, the package shows text for a simple value and a short summary such as "3 rows" for a list or object.
- `type` (optional): the DataForms type whose validation and formatting apply.
- `control` (optional): the name of a built-in DataForms control to use instead of `edit`.
- `useSocketValue( id )` stays, for a component that reads or writes another field.
- Registering a name that exists replaces it for that app, built-in names included. This matches the PHP rule that a socket with its own `schema` is custom whatever its type is called.
- A socket whose type nobody registered shows the "Unknown socket type" notice in place.
- The filter `{appId}Sockets.socketType{Type}` and the action `sockets.loadTypes` are removed.

**Stores.** A store is a React hook `( appId, storeOptions ) => store`, where `store` has:

| Key | Meaning |
|---|---|
| `isLoading` | `true` until the stored values have arrived |
| `loadError` | an error once loading failed, otherwise empty |
| `getSetting( id )` | current value, saved or edited; also while saving |
| `setSetting( id, value )` | edit one value |
| `setSettings( map )` | edit several values in one step |
| `saveSettings()` | returns a promise; resolves truthy on success, rejects or resolves falsy on failure |
| `isSaving` | boolean |
| `hasUnsavedEdits` | boolean |

While a store is loading the page shows a spinner and cannot be saved. If loading failed it shows an error and no form.

The page option `store` is a registered name or the hook itself. Passing the hook needs no registration, which is the short path for a developer using the package alone.

Built-in stores:

- `option` (default): the WordPress site settings endpoint, as today. That endpoint takes the page's whole object, so a save sends every value, changed or not.
- `user`: user meta, as today, brought up to the contract.
- `rest`: new, replaces the empty `apiFetch` stub. `storeOptions.path` is a REST route. `GET` returns the object of values. `POST` sends only the values the person changed and returns the whole stored object. It is the worked example of a custom store, and what the PHP package's own save route will use, so that a save from the screen does not undo an AI client's change to another field.

`undo`, `redo`, `hasUndo` and `hasRedo` leave the contract: nothing uses them and they are wired to the wrong selectors.

**Section layouts.** A component that receives `{ sections, renderSection }`. Each item of `sections` is `{ id, label, description, socket }`, where `socket` is the top-level group's whole config (empty for a run of loose fields). `renderSection( section )` returns that section's form. `stack` and `tabs` are built the same way.

### Instances do not share state

- Registrations are kept per app id, as module state inside the bundle, not as WordPress hooks. A plugin that bundles the package has its own copy.
- The module entry writes nothing to `window`. Only the UMD build, the one the PHP package ships, exposes `window.WPSockets`, with the whole public API on it. A plugin extending a page drawn by the PHP package's script uses that global and does not bundle a second copy.

### Validation on the screen

- The page is valid when every section's form is valid. Messages appear next to the field, in the shape DataForms draws.
- Checked: `maxLength`, `min`, `max`, and that a non-empty choice value is one of `choices`. An empty choice field is valid, because the storage standard's cleared value for it is `""`; DataForms' own `elements` rule is therefore not used as it is.
- A repeater is valid when every row's form is valid. An invalid value in a row blocks the save like any other, because the server would refuse the whole repeater and the person's row edits would be lost.
- Save does nothing while the page is invalid except show a notice that some fields need attention. Autosave waits.
- The server stays the authority. The screen's check is a convenience.

### Public API

`createSocketsWpRoot`, `SocketsWpApp`, `registerFieldType`, `registerStore`, `registerSectionLayout`, `useSocketValue`, `useOptionStore`, `useUserStore`, `useRestStore`.

- `SocketsWpApp` works on its own; it no longer needs a list renderer passed in.
- The "data helper" name becomes "store" everywhere, in code and docs.
- Removed exports: the legacy entry (`./legacy`, `./legacy/style.css`), `DataFormSocket`, `DataFormLegacySocket`, `canUseDataForms`, `compileSockets`, `isCompilable`, the compile constants, `useSocketSetup`, `useSocketEntities`, the three `use*DataHelper` names.
- Every string shown on screen goes through `@wordpress/i18n` with the text domain `wp-sockets`.
- Version: `0.2.0-alpha.1`.

### Documentation

- README: what the package is, the WordPress 7.0 minimum, using it alone with your own store (promise 1), using it through the Composer package (promise 2), the config vocabulary, the three extension points with one example each.
- `EXTENSIBILITY.md` is rewritten around the three functions. Every example is run by a test.
- The package name in the docs is the published one.

### Tests

Jest, as today. Covered: the compile step for every built-in type and for nested groups; the normalising step (defaults, old spellings); a repeater's rows, including an invalid row blocking save; a custom field type inside a group, with and without `render`; replacing a built-in type for one app without affecting another app; each store against the contract, including loading and a failed load (network mocked); `rest` sending only changed values; `stack` and `tabs`, including loose fields; a custom section layout; an empty choice field being valid; the console warnings for removed keys. The tests for the removed controls and the legacy build are deleted.

## Left to the builder

- File layout inside `src/`, and what happens to the files the survey found unused.
- How the compile step is split into functions, and how row and choice validity is merged with DataForms' own.
- Exact wording of on-screen messages and console warnings.
- Whether `peerDependencies` lists every external the build expects, as long as installing the package gives no missing-peer surprises.

## What the PHP package must do to adopt this version

Not part of this change; listed so nothing is lost. It belongs to the build pipeline work.

- Ship this version's UMD build, with its real dependency list, and require WordPress 7.0.
- Pass the new page options to the script: `sections` (today it sends `mode`), `store`, `storeOptions`, `savedMessage`, `saveErrorMessage`.
- Send each field's `default` and limits in the socket config, as it already does, so the screen and abilities agree.

## Calls made in this document, for Andrei to check

1. `mode` is renamed `sections`, with `stack` and `tabs`. The old name is a hard break with a console warning, no alias.
2. The `dataform` socket type goes away; `group` with a `layout` replaces it.
3. Function names and shape: `registerFieldType`, `registerStore`, `registerSectionLayout`, each taking the app id first, so registrations never cross pages.
4. A custom field component receives `{ socket, value, onChange, validity }` from this package, not DataForms' own props.
5. "Data helper" is renamed "store"; the contract gains `isLoading` and `loadError`, and loses undo and redo.
6. A new `rest` store replaces the `apiFetch` stub and sends only changed values.
7. Save is blocked while a field is invalid, rows of a repeater included.
8. The screen shows defaults and reads old stored spellings the way abilities do.
9. New field types (`telephone`, `time`, `array`, `media`) wait until the PHP package can describe them.

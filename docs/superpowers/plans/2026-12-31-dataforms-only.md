# DataForms Only, With Explicit Extension Points: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every settings page is drawn by WordPress's DataForms, and plugins add field types, stores and section layouts through three exported functions scoped to one app id.

**Architecture:** `compileSockets` turns a socket tree into DataForms `fields` and `form`. Each compiled field reads the raw stored value through its own `getValue` (default and old spellings applied) and writes through its own `setValue`, so the item given to DataForms is always the raw stored data. Repeaters and custom fields are fields with an `Edit` of ours. One page-level `useFormValidity` call validates every section and every repeater row, mounted or not. New code goes into new files next to the old code; Task 10 switches the entry point, Task 11 deletes the old files.

**Tech Stack:** React 18, `@wordpress/dataviews` 21.0.1 (bundled), `@wordpress/core-data`, `@wordpress/api-fetch`, Jest through `wp-scripts` 31, microbundle.

**Spec:** `docs/superpowers/specs/2026-12-31-dataforms-only-design.md`. Read it before any task. It is binding; where this plan had to choose, see "Rulings".

**Baseline (2026-12-31, commit 6984a82):** `npm run test:unit` gives 7 suites, 70 tests, all passing. `npx wp-scripts lint-js src` is clean.

## Global Constraints

- WordPress 7.0 minimum. DataForms is the only renderer. The legacy build and the hand-made controls are removed.
- Stored values: a cleared number is `null`; a choice keeps its type; a cleared choice is `""`; text is stored as typed; booleans are `true` or `false`; a repeater is a list of rows keyed by child id.
- Only what the person changes is written. A default that was merely shown is not.
- Registrations are kept per app id in module state, never as WordPress hooks. The module entry writes nothing to `window`; only the UMD build exposes `window.WPSockets`.
- Every on-screen string goes through `@wordpress/i18n` with the text domain `wp-sockets`. Console messages are not translated.
- Removed config keys have no alias: one console warning each, naming the replacement.
- Version becomes `0.2.0-alpha.1`. Never run `npm publish`, never push, never switch branches, no `git stash`.
- Do not run `npm install`. `package-lock.json` is git-ignored; leave it alone.
- Every task ends green: `npm run test:unit` passes and `npx wp-scripts lint-js src` is clean. Each task is one commit, ending with the attribution line the session gives.
- Tests render the real DataForm. Mock only the network (`@wordpress/api-fetch`). `@wordpress/jest-console` fails a test on any unexpected `console.warn` or `console.error`; assert expected ones with `expect( console ).toHaveWarned()`.

## Review Focus

Inputs the spec does not name that are most likely to bite. Each has a test in the task shown.

1. **An invalid value the person cannot see or fix:** in a tab that is not open, the blocked save names the field; on a `readOnly` field or repeater it never blocks. Tasks 4, 6 and 10.
2. **The config array is rebuilt on every render** (`<SocketsWpApp sockets={ [ ... ] } />` inline): typing in a custom field or a repeater row keeps focus. Tasks 5 and 6.
3. **Two writes in one event handler:** both survive, in every built-in store and inside a repeater row. Tasks 5 to 8.
4. **PHP's empty array:** a settings object with nothing in it arrives as `[]`, and a list with gaps in its keys as an object. Both are read correctly. Tasks 3 and 8.
5. **An autosave that fails:** it is reported once and tried again only after the next edit, not every second. Task 10.

## Rulings

Where the spec meets the real DataForms 21 API or is silent. Implementers follow these; reviewers do not reopen them.

1. **Invalid stored values are shown, not replaced by the default.** PHP's abilities read an out-of-range value or an unlisted choice as the field's default. The screen cannot: the store contract does not tell a stored value from one being typed, so a number typed over `max` would jump to the default. The screen applies PHP's rules for defaults and spellings, falls back to the default only when a value cannot be read as the type at all, and shows anything else with its message.
2. **`getSetting( id )` returns `undefined` when nothing is stored.** `null` is a cleared number, so the two must differ. Built-in stores return `undefined`; the docs say so.
3. **A new repeater row starts with its children's declared defaults, stored.** Adding the row is the person's edit, and abilities read a row's missing key as missing, so an empty row would show values an AI client cannot see. Existing rows are never filled in.
4. **A select gets an empty option.** DataForms' select lists only `elements`, so an empty value would look like the first choice and could never be chosen. So `{ value: '', label: '—' }` is put first, unless a choice already has the value `''`, for every field with choices that has no control (DataForms draws it as `adaptiveSelect`: `select`, and `text`, `number` or `integer` with `choices`) and for the controls `select`, `adaptiveSelect` and `combobox`. Any other control, such as radio or toggle group, gets none. A `number` or `integer` cleared this way stores `null`, as any cleared number.
5. **`step` that is not a power of ten below 1:** `format.decimals` is raised to the step's own number of decimals when that is above DataForms' default of 2, so the control does not flag a valid value such as `0.125`. No `step` leaves DataForms' default.
6. **DataForms' own limits on the control stay.** Its number control clamps to `min` and `max` on blur, and its text inputs stop at `maxLength` while typing. Messages therefore appear mostly for stored values. Not worked around.
7. **The `custom` rule replaces a type's own check** in DataForms (`rules.custom ?? type.custom`). Set it only for choices, read-only fields and unknown types, never next to a type check that must keep working.
8. **Panel layout with `openAs: 'modal'`** validates inside the modal without `custom` rules or repeater rows. The page check still blocks the save after "Apply". Not worked around.
9. **A loose-fields section** has `socket: {}` and the page title as its `label`. DataForms draws no heading for it in `stack`, and `tabs` uses the label for the first tab.
10. **`renderSection( section )` uses the `label` and `description` of the section it is given,** so a layout that shows the label itself passes `{ ...section, label: '' }`.
11. **Kept though the spec does not list them:** `choices` as a function returning a promise (DataForms `getElements`; not checked against the list), `help` read when `description` is absent, and a socket with `children` and no `type` treated as a group. The PHP package reads the last two the same way.
12. **An unknown `store` or `sections` name** shows an error for `store` (falling back could write to the wrong place), and warns and uses `stack` for `sections`.
13. **`webpack.config.js` and the `build` and `start` scripts are deleted.** Nothing consumes `build/`: the PHP package copies `dist/index.umd.js`. Keeping it would mean a second build that has to write to `window`.

## File Structure

| File | Responsibility |
|---|---|
| `jest.config.js`, `jest.resolver.js`, `jest.setup.js` | Run the real WordPress packages in Jest |
| `src/index.js` | Public exports and the stylesheet, nothing else |
| `src/registry.js` | Field types, stores and section layouts per app id |
| `src/fields/types.js` | Built-in types; which definition a socket resolves to |
| `src/fields/choices.js` | `choices` to DataForms `elements` |
| `src/fields/values.js` | Stored value to shown value, and back |
| `src/form/compile.js` | Socket tree to DataForms `fields` and `form` |
| `src/form/scope.js` | Where a field's value lives: the page, or a repeater row |
| `src/form/FormProvider.js`, `context.js`, `fieldStore.js`, `useSocketValue.js` | Page form state and access to it |
| `src/form/SocketsForm.js` | One DataForm in an error boundary |
| `src/form/CustomField.js`, `UnknownField.js`, `Repeater.js`, `ErrorBoundary.js` | The package's own `Edit` and `render` components |
| `src/form/validation.js` | Validation form including repeater rows; labels of invalid fields |
| `src/sections/` | `getSections.js`, `StackLayout.js`, `TabsLayout.js` |
| `src/stores/` | `useEntityStore.js`, `useOptionStore.js`, `useUserStore.js`, `useRestStore.js` |
| `src/app/` | `SocketsWpApp.js`, `createSocketsWpRoot.js` |
| `src/utils/warn-once.js` | One console warning per app and message |
| `docs/examples/*.js` | The code shown in the docs, run by a test |
| `scripts/package.test.js`, `jest.package.config.js` | Checks on the built package |

---

### Task 1: Run the real WordPress packages in Jest

Today `@wordpress/components` is mocked and DataForm does not load at all: Jest does not transform `.mjs`, and `node_modules` holds two incompatible sets of WordPress packages. The configuration below was tried against the installed packages and renders the real DataForm, `@wordpress/components` and `@wordpress/core-data`.

**Files:**
- Create: `jest.resolver.js`, `jest.setup.js`, `src/__tests__/helpers/render.js`, `src/__tests__/harness.test.js`
- Modify: `jest.config.js`, `package.json`, `src/__tests__/save-notice.test.js`
- Delete: `src/__mocks__/wordpress-components.js`, `src/__tests__/sockets.test.js` (it tests controls that Task 11 deletes), `src/__tests__/sanity.test.js`

**Interfaces:**
- Produces: `renderAsync( ui ): Promise<RenderResult>` in `src/__tests__/helpers/render.js`: Testing Library's `render` inside `await act( async () => ... )`. Every test that renders a DataForm uses it, or React reports updates outside `act`.
- Produces: `@wordpress/i18n` and `@wordpress/api-fetch` importable from `src/`.

- [ ] **Step 1: Write the failing test** `harness.test.js`: render a `DataForm` from `@wordpress/dataviews` with a field `{ id: 'name', type: 'text', label: 'Name' }` and data `{ name: 'Ada' }`.

```js
expect( screen.getByLabelText( 'Name' ) ).toHaveValue( 'Ada' );
fireEvent.change( screen.getByLabelText( 'Name' ), { target: { value: 'Bo' } } );
expect( onChange ).toHaveBeenCalledWith( { name: 'Bo' } );
```

- [ ] **Step 2: Run it.** `npm run test:unit -- harness`. Expected: FAIL, "Cannot use import statement outside a module".

- [ ] **Step 3: Configure Jest.** `jest.resolver.js` gives every WordPress package the one copy that DataViews uses, as WordPress does at runtime:

```js
const path = require( 'path' );
const dataviews = path.dirname( require.resolve( '@wordpress/dataviews/package.json' ) );
const SHARED = /^@wordpress\/(?!dataviews|jest-|scripts)[^/]+$/;

module.exports = ( request, options ) =>
	options.defaultResolver(
		request,
		SHARED.test( request ) ? { ...options, basedir: dataviews } : options
	);
```

`jest.setup.js` defines `global.ResizeObserver` (a class with empty `observe`, `unobserve`, `disconnect`) and `global.TextEncoder` / `global.TextDecoder` from `util`, each only when missing. In `jest.config.js`: add `resolver: '<rootDir>/jest.resolver.js'`; `transform: { '\\.m?[jt]sx?$': require.resolve( '@wordpress/scripts/config/babel-transform' ) }`; `setupFiles` with the defaults plus `<rootDir>/jest.setup.js`; replace the `@wordpress/components` mapping by `'^@andreilupu/wp-sockets-js$': '<rootDir>/src/index.js'`; add `'<rootDir>/scripts/'` to `testPathIgnorePatterns`, because Task 13 puts a test there that needs a build; add `marked` and `parsel-js` to the package list in `transformIgnorePatterns`; rewrite the header comment to match.

- [ ] **Step 4: Declare the two packages** in `package.json`: `devDependencies` `"@wordpress/api-fetch": "^7.51.0"`, `"@wordpress/i18n": "^6.30.0"`; `peerDependencies` both `"*"`. Both are already installed. Without this, lint fails with `import/no-extraneous-dependencies`.

- [ ] **Step 5: Adapt `save-notice.test.js`** to the real `Notice`: it has the class `components-notice` with `is-success` or `is-error`, no `status` role, and a close button named "Close". Same seven behaviours. The notice text is also copied into an `a11y-speak` region, so query inside `.components-notice`.

- [ ] **Step 6: Run everything.** `npm run test:unit && npx wp-scripts lint-js src`. Expected: PASS.

- [ ] **Step 7: Commit.** `test: run the real WordPress packages in Jest`

---

### Task 2: Registry

**Files:**
- Create: `src/registry.js`, `src/utils/warn-once.js`
- Test: `src/__tests__/registry.test.js`

**Interfaces:**
- Produces, in `src/registry.js`:
  - `registerFieldType( appId: string, name: string, definition: { edit?, render?, type?, control? } ): void`
  - `registerStore( appId: string, name: string, useStore: Function ): void`
  - `registerSectionLayout( appId: string, name: string, Component ): void`
  - `getFieldType( appId, name )`, `getStore( appId, name )`, `getSectionLayout( appId, name )`: the registration, or `undefined`. They know nothing of built-ins.
- Produces, in `src/utils/warn-once.js`: `warnOnce( appId: string, message: string ): void`: `console.warn( 'WP Sockets (<appId>): <message>' )`, once per pair of app id and message.

- [ ] **Step 1: Write the failing tests**
  - `returns what was registered for the app`, for each of the three kinds.
  - `keeps apps apart`: registered for `a`, `getFieldType( 'b', 'x' )` is `undefined`.
  - `replaces an earlier registration of the same name`.
  - `is not confused by names such as "constructor"`: `getFieldType( 'a', 'constructor' )` is `undefined`.
  - `refuses a field type with none of edit, control and type`: `getFieldType` gives `undefined` and `expect( console ).toHaveWarned()`. The same for a store or a layout that is missing (`undefined`).
  - `accepts memo and forwardRef components`: `registerFieldType( 'a', 'm', { edit: memo( X ) } )` is stored without a warning.
  - `warns once per app and message`: two equal `warnOnce` calls give one `console.warn`; another app id gives a second.
- [ ] **Step 2: Run.** `npm run test:unit -- registry`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement.** One module-level `Map` of app id to three `Map`s.
- [ ] **Step 4: Run.** `npm run test:unit && npx wp-scripts lint-js src`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat: register field types, stores and section layouts per app`

---

### Task 3: Built-in types and the normalising step

**Files:**
- Create: `src/fields/types.js`, `src/fields/choices.js`, `src/fields/values.js`
- Test: `src/__tests__/field-types.test.js`, `src/__tests__/field-values.test.js`

**Interfaces:**
- Consumes: `getFieldType( appId, name )` from `src/registry.js`.
- Produces, in `src/fields/types.js`:
  - `resolveType( appId, socket ): { kind, type, control, edit, render } | null`. `kind` is one of `text`, `number`, `integer`, `boolean`, `choice`, `repeater`, `custom`. `type` is the DataForms type or `undefined`. `null` means the type is unknown.
  - `CONTROLS: string[]`, the names DataForms accepts: `adaptiveSelect`, `array`, `checkbox`, `color`, `combobox`, `date`, `datetime`, `email`, `integer`, `number`, `password`, `radio`, `select`, `telephone`, `text`, `textarea`, `time`, `toggle`, `toggleGroup`, `url`. DataForms silently drops a field whose control it does not know.
- Produces, in `src/fields/choices.js`:
  - `toElements( choices ): Array<{ value, label: string }>` from plain values or `{ value, label }` objects; anything but an array gives `[]`.
  - `asyncChoices( fn ): { getElements: () => Promise<Array>, current: () => Array }`, cached per function in a `WeakMap` so that `getElements` keeps its identity; `current()` is the last list resolved, `[]` before.
- Produces, in `src/fields/values.js`, with `rules = { default, choices, numeric }`, `choices` an elements array and `numeric` `true` for a `number` or `integer` field that has choices:
  - `normalizeValue( kind, value, rules )`: what the screen shows.
  - `toStoredValue( kind, value, rules )`: what an edit writes.
  - `toRows( value ): Array | undefined`.

**Resolution order** in `resolveType`: a registration wins, built-in names included. With `edit`: `{ kind: 'custom', type, edit, render }`. Without `edit`: `type` defaults to `text`, `control` and `render` are kept, and `kind` follows the type (`number`, `integer`, `boolean`; `custom` for `array` and `media`; else `text`). `media` with neither `edit` nor `control` has no DataForms control, so it gives `null`. Then the built-in table of the spec, plus `repeater`. A text-like or numeric socket that has `choices` gets the kind `choice`, as do `select`, `radio` and `toggleGroup` always. A socket's own `control` replaces the table's, unless the kind is `custom` or `repeater`.

**`normalizeValue`:** `undefined` means the default. A value that cannot be read as its kind also gives the default. The default goes through the same reading; without a readable one, the empty value applies.

| Kind | Reads | Cannot be read | Empty |
|---|---|---|---|
| `text` | strings; numbers and booleans as PHP casts them (`true` is `"1"`, `false` is `""`) | `null`, objects, arrays | `""` |
| `number`, `integer` | finite numbers; numeric strings; `""` and `null` as `null` | anything else, booleans included | `null` |
| `boolean` | `true, 1, "1", "on", "true"`; `false, 0, "0", "", "false", "off", null` | anything else | `false` |
| `choice` | the choice with the same `String()`, with its type; another string or number as it is; `""`; with `numeric`, `null` as `""` | `null`, objects, arrays, booleans | `""` |
| `repeater` | `toRows( value )` | what is not a list | `[]` |
| `custom` | anything, unchanged | never | `undefined` |

A numeric string matches `/^\s*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?\s*$/`, which is PHP's `is_numeric()`: `"0x1A"` does not count. An `integer` with a fraction reads as that number; DataForms then reports it. `toRows`: an array as it is; a non-empty object whose keys are all whole numbers as its values; else `undefined`.

**`toStoredValue`:** number kinds turn `undefined`, `""` and non-finite into `null`; `text` and `choice` turn `undefined` and `null` into `""`; with `numeric`, a `choice` turns them and `""` into `null` instead; a `choice` becomes the matching choice with its type (DataForms' select and radio hand back strings); `boolean` becomes a boolean; `repeater` and `custom` are unchanged.

- [ ] **Step 1: Write the failing tests.** `field-types.test.js`:
  - `maps every built-in type`: `it.each` over all 16 rows of the spec's table (`text` to `datetime`, `checkbox` and `boolean` apart), asserting `type`, `control` and `kind`.
  - `lets a socket name its control`; `lets a registration replace a built-in type`; `gives a registration without edit the behaviour of its type`; `returns null for an unknown type`, for a missing type, for `dataform`, and for a registration `{ type: 'media' }` with neither `edit` nor `control`.

  `field-values.test.js`: `it.each` tables with one row per cell above, and by name:

```js
expect( normalizeValue( 'number', null, { default: 3 } ) ).toBeNull(); // cleared, not unset
expect( normalizeValue( 'number', undefined, { default: 3 } ) ).toBe( 3 );
expect( normalizeValue( 'number', '5', {} ) ).toBe( 5 );
expect( normalizeValue( 'number', 'abc', { default: '7' } ) ).toBe( 7 );
expect( normalizeValue( 'boolean', 'on', {} ) ).toBe( true );
expect( normalizeValue( 'boolean', 'maybe', { default: true } ) ).toBe( true );
expect( normalizeValue( 'choice', '2', { choices: toElements( [ 1, 2 ] ) } ) ).toBe( 2 );
expect( normalizeValue( 'choice', 'gone', { choices: toElements( [ 1 ] ), default: 1 } ) ).toBe( 'gone' );
expect( normalizeValue( 'repeater', { 0: { a: 1 }, 2: { a: 2 } }, {} ) ).toEqual( [ { a: 1 }, { a: 2 } ] );
expect( toStoredValue( 'number', undefined, {} ) ).toBeNull();
expect( toStoredValue( 'choice', '2', { choices: toElements( [ 1, 2 ] ) } ) ).toBe( 2 );
expect( toStoredValue( 'choice', undefined, {} ) ).toBe( '' );
expect( toStoredValue( 'choice', '', { numeric: true } ) ).toBeNull();
expect( normalizeValue( 'choice', null, { numeric: true, default: 1 } ) ).toBe( '' ); // cleared, not unset
expect( toStoredValue( 'text', ' <b> ', {} ) ).toBe( ' <b> ' );
expect( asyncChoices( fn ).getElements ).toBe( asyncChoices( fn ).getElements );
```

- [ ] **Step 2: Run.** `npm run test:unit -- field-`. Expected: FAIL, modules not found.
- [ ] **Step 3: Implement the three files.** No React in them.
- [ ] **Step 4: Run.** `npm run test:unit && npx wp-scripts lint-js src`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat: built-in field types and the normalising step`

---

### Task 4: Compile sockets into a DataForms form

**Files:**
- Create: `src/form/compile.js`, `src/form/scope.js`, `src/form/CustomField.js`, `src/form/UnknownField.js`, `src/form/Repeater.js`
- Test: `src/__tests__/compile.test.js`

**Interfaces:**
- Consumes: `resolveType`, `CONTROLS`, `toElements`, `asyncChoices`, `normalizeValue`, `toStoredValue` (Task 3); `getFieldType` and `warnOnce` (Task 2).
- Produces, in `src/form/scope.js`: `PAGE_SCOPE = { get( item ): Object, set( item, patch ): Object }`. `get` gives the object that holds the fields' raw values, `set` the partial item to hand to `onChange`. For the page they return `item` and `patch`.
- Produces, in `src/form/compile.js`: `compileSockets( sockets, { appId, scope = PAGE_SCOPE } ): Compiled`, where `Compiled` is

```js
{
	appId, scope,
	fields,   // DataForms field definitions, groups flattened
	form,     // { layout: { type: 'regular', labelPosition: 'top' }, fields: entries }
	byId,     // { [ fieldId ]: { socket, definition, field } }
	topLevel, // [ { socket, entry } ] in config order, skipped sockets left out
}
```

  An entry is a field id, or `{ id, label, description, layout, children }` for a group.
- Produces placeholders that Tasks 5 and 6 fill, all plain named functions returning `null`: `CustomEdit`, `CustomRender` (`CustomField.js`), `UnknownField` (`UnknownField.js`), `RepeaterEdit`, `RepeaterRender` (`Repeater.js`). They are module-level so that their identity never changes; a new function per compile would remount the control and lose focus.

**Verified DataForms 21 facts.** A field is `{ id, type, label, description, placeholder, readOnly, elements, getElements, Edit, render, format, isValid, getValue( { item } ), setValue( { item, value } ) }`; unknown keys are dropped. The default `getValue` splits an id at dots, so always pass both functions. `isValid.elements` is on unless `false`. `min` and `max` must be numbers for numeric types and strings for dates, else they are ignored. `layout` must be an object with `type`; a bare name is ignored inside `form`. Group children do not inherit the group's layout.

**Field rules:**
- `label` is `socket.label ?? socket.id`; `description` is `socket.description ?? socket.help`.
- `getValue` is `normalizeValue( kind, scope.get( item )[ id ], rules )`, with `rules.numeric` set when the definition's `type` is `number` or `integer`; `setValue` is `scope.set( item, { [ id ]: toStoredValue( kind, value, rules ) } )`.
- A `choice` with a static list gets the empty option of ruling 4 when it has no control or the control `select`, `adaptiveSelect` or `combobox`.
- `isValid` always has `elements: false`, plus `maxLength`, `min`, `max` when set, with numeric strings turned into numbers for `maxLength` and numeric types.
- A `choice` with a static list gets a `custom` rule: valid when the value is `''` or one of the choices, else `__( 'Choose one of the listed options.', 'wp-sockets' )`.
- A `readOnly` field and an unknown type get `isValid: { elements: false, custom: () => null }` and no limits.
- `number` with `step`: `0.1`, `0.01` and so on set `format.decimals` to 1, 2 and so on; other steps follow ruling 5. Count decimals so that `1e-7` works.
- Kinds: `repeater` uses `RepeaterEdit` and `RepeaterRender`, no `type`. `custom` keeps the definition's `type`. With an `edit` it uses `CustomEdit`, and `CustomRender` when the definition has a `render` or no `type`. Without an `edit` it uses the definition's `control`, or no `Edit` at all, so that DataForms uses the type's own. Unknown uses `UnknownField` for both `Edit` and `render`. Any other definition with a `render` uses `CustomRender`.
- A `control` not in `CONTROLS` warns once and is ignored.

**Tree rules:** `group`, or no type with `children`, is a group unless a plugin registered that name. `layout` is a name or an object, default `regular`. A missing or repeated group id becomes `group-1`, `group-2` and so on. A group with nothing in it is left out. A field without an id, and a second field with the same id, are skipped with a warning. Malformed entries are ignored.

**Warnings,** once each: type `dataform` ("use a group with a layout"), unless a plugin registered it, and it then compiles as an unknown type; `grid`, `itemStyle`, `responsive` on a group or repeater ("use a DataForms layout such as row").

- [ ] **Step 1: Write the failing tests**
  - `compiles every built-in type`: `it.each` over the spec's table, asserting `type` and `Edit`.
  - `flattens nested groups into fields and keeps them in the form`: a card group holding a row group; assert `form.fields` exactly, and `fields.map( ( f ) => f.id )`.
  - `passes a layout object through as given`: `{ type: 'panel', openAs: 'modal' }`.
  - `reads raw data and writes raw data`: `getValue( { item: {} } )` gives the default; `setValue( { item: {}, value: undefined } )` of a number is `{ n: null }`.
  - `handles an id with a dot`: `setValue` of `a.b` is `{ 'a.b': 'x' }`.
  - `puts an empty option first where DataForms draws a select`: a select, and a `text`, a `number` and an `integer` with choices, have `''` first; a radio and a toggle group do not; a select with its own `''` choice has one.
  - `accepts an empty choice and rejects an unlisted one`: call `isValid.custom( { c: '' }, field )` and `( { c: 'x' }, field )`.
  - `never blocks on a read-only field`: `isValid` equals `{ elements: false, custom: expect.any( Function ) }` for a read-only number with `max`.
  - `turns step into decimals`: `0.1` gives 1, `0.01` gives 2, `0.125` gives 3, `5` gives no `format`.
  - `keeps the same Edit across compiles`: two compiles of an equal config with a custom field, `Edit` is the same function.
  - `skips a field without an id and a repeated id`; `names groups without an id`; `survives malformed input` (`null`, `[ null, 'x' ]`); one test per warning; `ignores an unknown control`.
  - `leaves a registration without edit to DataForms`: registered as `{ type: 'array' }`, the field has `type` `array` and no `Edit`; as `{ type: 'media' }`, its `Edit` is `UnknownField`.
- [ ] **Step 2: Run.** `npm run test:unit -- compile.test`. Expected: the new file FAILS, module not found; `dataform-compile` still passes.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** `npm run test:unit && npx wp-scripts lint-js src`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat: compile a socket tree into a DataForms form`

---

### Task 5: Page form, custom fields and `useSocketValue`

**Files:**
- Create: `src/form/context.js`, `src/form/FormProvider.js`, `src/form/fieldStore.js`, `src/form/SocketsForm.js`, `src/form/ErrorBoundary.js`, `src/form/useSocketValue.js`, `src/__tests__/helpers/memory-store.js`, `src/__tests__/helpers/render-form.js`
- Modify: `src/form/CustomField.js`, `src/form/UnknownField.js`
- Test: `src/__tests__/custom-fields.test.js`

The old `src/hooks/useSocketValue.js` and `src/contexts/` stay until Task 11.

**Interfaces:**
- Consumes: `compileSockets` and `Compiled` (Task 4); `registerFieldType` (Task 2); `renderAsync` (Task 1).
- Produces:
  - `FormContext` in `context.js`, default `null`. Its value: `{ appId, store, compiled, fieldStore, getItem, data, validity, isValid, onChange }`.
  - `FormProvider( { appId, sockets, store, children } )`. `compiled` is memoised on `appId` and `sockets`. `getItem()` builds `{ [ id ]: store.getSetting( id ) }` for every page field when called; `data` is its result for this render. `onChange` is `( edits ) => store.setSettings( edits )`. `validity` and `isValid` come from `useFormValidity( data, compiled.fields, compiled.form )`.
  - `createFieldStore( { compiled, getItem, store, parent } ): { getSetting( id ), setSetting( id, value ), setSettings( map ) }` in `fieldStore.js`. For an id in `compiled.byId` it reads `field.getValue( { item: getItem() } )` and writes `field.setValue(...)` results through `store.setSettings`, folding each into the item before the next. Other ids go to `parent`, which for the page is `store`.
  - `SocketsForm( { compiled, entries, data, onChange, validity } )`: one `DataForm` in an `ErrorBoundary`; `entries` defaults to `compiled.form.fields`.
  - `useSocketValue( id ): [ value, setValue, fieldStore ]`; outside a form `[ undefined, noop, null ]`.
  - Test helpers: `createMemoryStore( initial = {}, overrides = {} ): { useStore, getValues(), calls }`, a store that meets the spec's contract, backed by React state and a ref so that `getSetting` is current inside one handler; `calls` is `{ setSetting, setSettings, saveSettings }`, each a count, kept for overridden functions too; `renderForm( sockets, { appId = 'test_app', initial } )`, async, mounting a `FormProvider` with one `SocketsForm`, returning the Testing Library result plus `getValues()` and `getForm()` (the latest context value).

**Component behaviour.** DataForms gives `Edit` `{ data, field, onChange, validity, hideLabelFromVision }` and `render` `{ item, field }`. `CustomEdit` finds `byId[ field.id ]` in `FormContext` (only fields whose definition has an `edit` use it) and renders the plugin's `edit` as an element (so `memo` and `forwardRef` work) with exactly `{ socket, value, onChange, validity }`, inside its own `ErrorBoundary`. Its `onChange` sends `field.setValue( { item, value } )`, where `item` is the context's `getItem()` when the `data` it received is the context's `data`, and that `data` otherwise (a panel modal's draft). Built from `data` always, it would undo a write made to a sibling earlier in the same handler. `CustomRender` renders the plugin's `render` with `{ socket, value }`; without one it shows text for a simple value, "Yes" or "No" for a boolean, nothing for an empty value, "3 rows" for a list and "3 values" for an object, using `_n`. `UnknownField` is the notice of today's `RenderedSocket`, translated. `ErrorBoundary` is today's `SocketErrorBoundary`, translated, without `fallback`.

- [ ] **Step 1: Write the failing tests**
  - `gives a custom field its socket, value, onChange and validity, and nothing else`: `Object.keys( props ).sort()` equals `[ 'onChange', 'socket', 'validity', 'value' ]` and `socket` is the whole config, extra keys included.
  - `draws a custom field in place inside a group`: its label sits between those of its neighbours in document order.
  - `writes what the custom field sends`; `accepts a memo component`.
  - `shows a read-only custom field with its render`, and `without a render`: `[ {}, {}, {} ]` shows "3 rows".
  - `shows a custom field's value in a panel summary`.
  - `replaces a built-in type for one app only`: `text` registered for `a`; an app `b` still has the DataForms input.
  - `shows the notice for an unknown type in place`: /Unknown socket type/ and the type's name.
  - `keeps the rest of the form when a custom field throws` (`expect( console ).toHaveErrored()`).
  - `keeps focus while the config is rebuilt on every render`: a parent that passes a new `sockets` array each render; `userEvent.type( input, 'abc' )` ends with `abc` and the input still has focus.
  - `shows defaults without writing them`: the control shows the default, `getValues()` is `{}`; after editing another field only that id is present.
  - `writes null for an emptied number`: `getValues()` equals `{ n: null }`, and the default does not come back.
  - `stores a choice with its type`: a select with choices 1 and 2, `fireEvent.change` to `'2'`, stored `2`. The same for a radio.
  - `lets a custom field read and write another field`: `useSocketValue( 'other' )` reads its default.
  - `keeps both of two writes in one handler`.
  - `does not throw outside a form`.
- [ ] **Step 2: Run.** `npm run test:unit -- custom-fields`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** `npm run test:unit && npx wp-scripts lint-js src`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat: draw a page form with custom field types in place`

---

### Task 6: Repeater, and validation that covers its rows

**Files:**
- Create: `src/form/validation.js`
- Modify: `src/form/scope.js`, `src/form/Repeater.js`, `src/form/FormProvider.js`, `src/style.scss`
- Test: `src/__tests__/repeater.test.js`, `src/__tests__/validation.test.js`

**Interfaces:**
- Consumes: `compileSockets`, `Compiled` (Task 4); `FormContext`, `createFieldStore`, `SocketsForm`, `renderForm` (Task 5); `toRows` (Task 3).
- Produces:
  - `rowScope( scope, socket, index ): Scope` in `scope.js`. `get` gives the raw row, or `{}` when it is not an object. `set( item, patch )` gives `scope.set( item, { [ socket.id ]: rows } )` with only that row replaced by `{ ...row, ...patch }`. Rows nest to any depth because each scope wraps its parent.
  - `buildValidation( compiled, data ): { fields, form }` in `validation.js`.
  - `rowValidity( validity, repeaterId, index ): FormValidity | undefined`.
  - `invalidLabels( compiled, validity ): string[]`: labels of the invalid fields in form order; for a repeater, its own label once.
  - `FormProvider` now calls `useFormValidity( data, validation.fields, validation.form )` with `buildValidation`'s result. The context value is unchanged in shape.

**How rows are validated.** `useFormValidity` is a hook and there is no exported plain validator, so rows of an unopened tab or panel could not be checked by their own forms. Instead the page's validation form, which is never drawn, holds the rows: a repeater entry, unless its socket is `readOnly`, becomes a group `{ id: 'rows', children: [ { id: 'rows/0', children: [ ...the row's entries, each id prefixed 'rows/0/' ] } ] }`, and `fields` holds the row's fields under the same prefixed ids, compiled with `rowScope`. DataForms then returns, and hands to `RepeaterEdit` as `validity`,

```js
{ children: { 'rows/0': { children: { 'rows/0/title': { maxLength: { type: 'invalid', message } } } } } }
```

`rowValidity` takes `validity.children[ 'rows/0' ].children` and strips the prefix `rows/0/` from every key at every depth. This was tried with a repeater in a repeater in a card. Before a `custom` rule runs, DataForms deep-merges the item with the field's own partial, which doubles arrays; row fields still read the right row, because the first copy comes first.

**`RepeaterEdit`:** a `fieldset` with the label and description, and per row a `SocketsForm` built from `compileSockets( socket.children, { appId, scope: rowScope( scope, socket, index ) } )`, given the same `data` and `onChange` it received itself, inside a `FormContext.Provider` whose `compiled` and `fieldStore` are the row's and whose `fieldStore` has the page's as `parent`. `data` and `getItem` stay the page's, so `CustomEdit` in a row builds its write from current values too (Task 5). Buttons "Add row" and "Remove row". A new row is the children's declared defaults (ruling 3). Rows write raw values: a default shown in an existing row is not stored by editing its neighbour. `RepeaterRender` shows "3 rows".

- [ ] **Step 1: Write the failing tests.** `repeater.test.js`:
  - `edits one row and leaves the others as they were stored`: rows `[ { a: '1', x: 'keep' }, { a: '2' } ]`; editing the second leaves the first deep-equal to the original, `x` included.
  - `adds a row with its children's defaults`: `{ a: 'd' }` for a child with a default, no key for one without.
  - `removes the row asked for`: three rows, remove the second, the other two remain.
  - `sits in place inside a group`; `draws groups and custom fields in a row`; `edits a repeater inside a repeater`.
  - `scopes useSocketValue to the row, then to the page`: a custom child reads its sibling, and an id only the page has.
  - `keeps both of two writes in one handler`, from a custom child to two siblings; and from a custom child to a sibling through `useSocketValue`, then through its own `onChange`.
  - `keeps focus while typing in a row when the config is rebuilt on every render`.
  - `shows the default for a value that is not a list`; `shows "2 rows" when read-only`.

  `validation.test.js`. Use `fireEvent.change` for values over a limit: `userEvent.type` obeys `maxLength`. A message shows once the field was blurred.
  - `shows the message next to the field`: over `maxLength`, then blur, "Value is too long." is visible and `getForm().isValid` is `false`.
  - `checks min and max`: change without blurring; on blur DataForms' control clamps the number.
  - `accepts an empty choice`: `isValid` is `true` for a select with nothing stored.
  - `is invalid when one row is`, `when a row of a nested repeater is`, and `becomes valid when that row is removed`.
  - `never blocks on a read-only repeater`: a row over `maxLength` in a `readOnly` repeater, `isValid` is `true`.
  - `shows a row's message in that row`.
  - `names the invalid fields`: `invalidLabels` gives `[ 'Title', 'Rows' ]` for an invalid title in a group and two invalid rows.
- [ ] **Step 2: Run.** `npm run test:unit -- repeater validation`. Expected: FAIL.
- [ ] **Step 3: Implement.** Keep the row styles of `style.scss` under the same class names, `wp-sockets-repeater__row` and `__row-actions`.
- [ ] **Step 4: Run.** `npm run test:unit && npx wp-scripts lint-js src`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat: repeater as a DataForms field, with rows checked by the page`

---

### Task 7: The `option` and `user` stores

**Files:**
- Create: `src/stores/useEntityStore.js`, `src/stores/useOptionStore.js`, `src/stores/useUserStore.js`, `src/__tests__/helpers/api-mock.js`, `src/__tests__/helpers/store-contract.js`
- Test: `src/__tests__/entity-stores.test.js`

**Interfaces:**
- Produces:
  - `useOptionStore( appId, storeOptions ): Store` and `useUserStore( appId, storeOptions ): Store`, with exactly the keys of the spec's contract table: `isLoading`, `loadError`, `getSetting`, `setSetting`, `setSettings`, `saveSettings`, `isSaving`, `hasUnsavedEdits`.
  - `useEntityStore( appId, { name: 'site' | 'user', recordId, isLoading = false, loadError = null } ): Store`, internal.
  - `mockApi( handler )` in `api-mock.js`, for tests that `jest.mock( '@wordpress/api-fetch' )`: `handler( { path, method, data } )` returns the body or throws. core-data loads records with `parse: false`, so for those calls it wraps the body as `{ json: async () => body, headers: new Map( [ [ 'allow', 'GET, POST' ] ] ) }`.
  - `describeStoreContract( name, { setup } )` in `store-contract.js`, reused by Task 8. `setup( { stored, failLoad, failSave, holdLoad, holdSave, answer } )` resolves to `{ store(), requests, release() }`. `store()` is the current store object and `requests` the write requests as `{ method, data }`. `holdLoad` and `holdSave` keep that request pending until `release()`, which is async and settles inside `act`; with `holdLoad`, `setup` resolves while the store is still loading, otherwise once loading ended. `answer( values )` gives the values the server stores and returns; by default they are unchanged.

**Verified core-data facts.** `getEntityRecord( 'root', 'site' )` first asks for the entity configuration with `OPTIONS /wp/v2/settings`. When that fails, the resolution finishes *without* an error and with no record. So: `isLoading` is `! hasFinishedResolution( 'getEntityRecord', args )`; `loadError` is `getResolutionError(...)`, or a new `Error` when the resolution finished and there is no record. A save does not reset the resolution. `getCurrentUser()` is `{}` until it resolves, so the user store is loading until there is an id, and reports an error when that resolution finished without one. `isSavingEntityRecord` for a user needs the id. `saveEntityRecord` resolves `undefined` on failure unless `{ throwOnError: true }` is passed: pass it in both.

**Behaviour.** The settings are the record's `appId` key. A save sends the whole object, stored values with edits on top, as today. Read and merge at call time through `useRegistry().select( coreStore )`, not from the render's snapshot, so that two writes in one handler both survive and `getSetting` is current. `getSetting` works while saving and gives `undefined` for what is not stored.

- [ ] **Step 1: Write the contract** in `store-contract.js`, one `it` each:
  - `is loading until the values arrive`: with `holdLoad`, `isLoading` is `true`, and `false` after `release()`.
  - `reads stored values, and undefined for what is not stored`
  - `reads an empty PHP array as no values`: stored `[]`.
  - `edits one value` and `edits several in one step`; `hasUnsavedEdits` turns `true`.
  - `keeps both of two edits in one handler`
  - `keeps reading values while saving`: `getSetting` returns the edited value and `isSaving` is `true` while `holdSave` keeps the request pending.
  - `resolves truthy, clears the edits and shows what the server stored`: `answer` returns a cleaned value and `getSetting` gives it.
  - `rejects or resolves falsy when the save fails, and keeps the edits`
  - `reports a failed load`: `isLoading` is `false`, `loadError` truthy.
- [ ] **Step 2: Write `entity-stores.test.js`:** run the contract for both, each in a fresh registry (`createRegistry()`, `registry.register( coreStore )`, `RegistryProvider`), plus `option: reports a load that failed before the settings were asked for` (the `OPTIONS` request throws), `option: sends the whole object`, `user: saves under the current user's id`, `user: reports that the current user could not be loaded`.
- [ ] **Step 3: Run.** `npm run test:unit -- entity-stores`. Expected: FAIL.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run.** `npm run test:unit && npx wp-scripts lint-js src`. Expected: PASS.
- [ ] **Step 6: Commit.** `feat: option and user stores on one contract`

---

### Task 8: The `rest` store

**Files:**
- Create: `src/stores/useRestStore.js`
- Test: `src/__tests__/rest-store.test.js`

**Interfaces:**
- Consumes: `mockApi`, `describeStoreContract` (Task 7).
- Produces: `useRestStore( appId, { path } ): Store`. Load: `apiFetch( { path } )`. Save: `apiFetch( { path, method: 'POST', data } )`, `data` being a flat object of the changed values only.

**Behaviour.** An answer that is an array counts as `{}`. A value put back to what is stored is no longer an edit (compare with `JSON.stringify`). After a save the answer replaces the stored values, and edits made since the request was sent are kept. An answer that is not an object is a failure. `saveSettings` with nothing changed resolves `true` without a request. No `path` gives a `loadError` and no request. A new `path` loads again, and an answer to the old one is ignored. This hook is the worked example for authors of stores: keep it short, on React and `apiFetch` alone.

- [ ] **Step 1: Write the failing tests:** the contract, with a `setup` that takes every option Task 7 lists, plus
  - `sends only what changed`: stored `{ a: 1, b: 2 }`, edit `b`; the request is `{ method: 'POST', data: { b: 3 } }`.
  - `sends a cleared number as null`: `data` equals `{ n: null }`.
  - `drops an edit that was undone`: `hasUnsavedEdits` is `false`.
  - `takes over what another client changed`: the answer has a new value for `a`; `getSetting( 'a' )` gives it.
  - `keeps an edit made while saving`; `treats an answer that is not an object as a failure`; `needs a path`; `ignores a late answer for an old path`; `does not send anything when nothing changed`.
- [ ] **Step 2: Run.** `npm run test:unit -- rest-store`. Expected: FAIL.
- [ ] **Step 3: Implement.** Hold the stored values and edits in a ref mirrored to state, so `getSetting` is current inside one handler.
- [ ] **Step 4: Run.** `npm run test:unit && npx wp-scripts lint-js src`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat: rest store that sends only changed values`

---

### Task 9: Sections, stack and tabs

**Files:**
- Create: `src/sections/getSections.js`, `src/sections/StackLayout.js`, `src/sections/TabsLayout.js`
- Test: `src/__tests__/sections.test.js`

**Interfaces:**
- Consumes: `Compiled.topLevel` (Task 4).
- Produces:
  - `getSections( compiled, title ): Section[]`, with `Section = { id, label, description, socket }`. A group gives its entry's id, its `label` (`''` if none), its `description` (`''` if none) and its whole config. A run of loose fields gives `fields-1`, `fields-2` and so on, the page title as `label` (falling back to `__( 'General', 'wp-sockets' )`), `''` and `{}`.
  - `getSectionEntries( compiled, section ): Array`: what to pass to `SocketsForm` as `entries`. For a group, its entry with the `label` and `description` of the section given; for a run, its field ids.
  - `StackLayout( { sections, renderSection } )` and `TabsLayout( { sections, renderSection } )`.

**Behaviour.** `StackLayout` renders each section in a `div.wp-sockets-section`. `TabsLayout` uses `TabPanel` from `@wordpress/components`: one tab per group in order, and all runs of loose fields together in one tab, first, named by their label; no such tab without loose fields. A tab is named by the section's label, or its id when there is none. A tab already shows the name, so it passes `{ ...section, label: '' }` to `renderSection`, except for the layouts `panel` and `details`, where DataForms uses the label as the thing to click. Give `TabPanel` a `key` or tab list that does not reset the open tab when the config is rebuilt.

- [ ] **Step 1: Write the failing tests** (a stub `renderSection` that prints the section's id and label is enough, except where a form is named)
  - `keeps the top-level order`: field, group, field, field gives `fields-1`, the group, `fields-2`.
  - `gives a layout the group's whole config, and an empty one for loose fields`.
  - `gives a group without a label an empty one`: `label` is `''`, and `stack` shows no "group-1".
  - `uses the label it is given`: `getSectionEntries( compiled, { ...section, label: '' } )[ 0 ].label` is `''`.
  - `stack: draws every section in order`; with a real form, `draws a run of loose fields without a heading`.
  - `tabs: names a tab after each group`, and by its id when it has no label; `tabs: collects loose fields in a first tab named after the page`; `tabs: has no such tab without loose fields`; `tabs: keeps the label of a details group`.
  - `tabs: stays on the open tab when the config is rebuilt`.
- [ ] **Step 2: Run.** `npm run test:unit -- sections`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** `npm run test:unit && npx wp-scripts lint-js src`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat: stack and tabs as section layouts`

---

### Task 10: The app, and the new public API

**Files:**
- Create: `src/app/SocketsWpApp.js`, `src/app/createSocketsWpRoot.js`
- Modify: `src/index.js`, `src/style.scss`
- Test: `src/__tests__/app.test.js`, `src/__tests__/public-api.test.js`

**Interfaces:**
- Consumes: `getStore`, `getSectionLayout`, `warnOnce` (Task 2); `FormProvider`, `FormContext`, `SocketsForm`, `createMemoryStore` (Task 5); `invalidLabels` (Task 6); the stores (Tasks 7, 8); `getSections`, `getSectionEntries`, the layouts (Task 9).
- Produces:
  - `SocketsWpApp( { id, sockets, options = {} } )`; `sockets` defaults to `options.sockets`.
  - `createSocketsWpRoot( id, options ): void`, mounting into `options.selector` or `#wp-sockets-root-${ id }`; it does nothing when there is no such element, as today.
  - `src/index.js` exports exactly: `SocketsWpApp`, `createSocketsWpRoot`, `registerFieldType`, `registerSectionLayout`, `registerStore`, `useOptionStore`, `useRestStore`, `useSocketValue`, `useUserStore`. It imports `@wordpress/dataviews/build-style/style.css` and `./style.scss`, and does not touch `window`.

**Behaviour.**
- `options.store` is a hook, or a name: the app's registration first, then `option` (default), `user`, `rest`. It is called as `useStore( id, options.storeOptions ?? {} )` in an inner component, so the hook order is stable. `options.sections` is looked up the same way: registration, then `stack` (default), `tabs`. Unknown names follow ruling 12.
- Loading: a spinner, no form, no save button. Failed load: an error notice, no form, no save button.
- `options.mode` warns once and is ignored: "use sections; panel is now called stack".
- `renderSection( section )` gives a `SocketsForm` with `getSectionEntries`, the page's `data`, `onChange` and `validity`.
- **Save:** when the page is invalid, nothing is sent and a notice says "Some fields need attention:" with `invalidLabels`; it goes away once the page is valid. To show messages on fields nobody has touched, dispatch `new Event( 'invalid', { cancelable: true } )` on every `input`, `textarea` and `select` in the page whose `willValidate` is true and `validity.valid` false. That is what DataForms' own unexported `useRevealValidity` does.
- **Outcome:** as today's `SocketsWpApp`: rejected or falsy is an error, success shows `savedMessage`, a silent autosave shows only errors, and a "saved" notice goes when something is edited.
- **Autosave** runs one second after the last change of `data`, when there are unsaved edits and the page is valid. It depends on the data (`JSON.stringify( data )`), not on `isSaving`: today a failed autosave is repeated every second. `useDebounce` cancels a pending call when its callback changes identity, so give it a stable callback that reads refs.
- While saving, the overlay uses the existing classes `wp-sockets-app__loader`, `__loader-spinner` and `__content--saving` in place of inline styles.

- [ ] **Step 1: Write the failing tests.** `app.test.js`, with `createMemoryStore().useStore` as `options.store` unless a store is the point:
  - `works without a list renderer`; `uses a hook passed as the store`; `uses a registered store by name, for that app only`; `passes the app id and storeOptions to the store`; `shows an error for an unknown store`.
  - `shows a spinner and no save button while loading`; `shows an error and no form when loading failed`.
  - `uses a registered section layout`: it gets `sections` and `renderSection`, and draws one section's form.
  - `draws loose fields and groups in tabs`.
  - `does not save an invalid page`: `calls.saveSettings` is `0` and the notice holds the field's label.
  - `names an invalid field in a tab that is not open`.
  - `shows the message of a stored invalid value after a blocked save`.
  - `does not save when a repeater row is invalid`; `saves again once the value is fixed`, the notice gone.
  - The seven behaviours of `save-notice.test.js`, copied here; Task 11 deletes the old file.
  - With fake timers: `autosaves once, one second after the last change`; `waits while the page is invalid`; `does not repeat a failed autosave until the next edit`.
  - `warns once about mode`.

  `public-api.test.js`: `exports exactly the public API` (sorted keys against the nine names) and `writes nothing to window` (`window.WPSockets` is `undefined` after the import).
- [ ] **Step 2: Run.** `npm run test:unit -- app.test public-api`. Expected: FAIL.
- [ ] **Step 3: Implement,** then switch `src/index.js`.
- [ ] **Step 4: Run.** `npm run test:unit && npx wp-scripts lint-js src`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat!: draw every page with DataForms`

---

### Task 11: Remove the legacy build and the old code

**Files:**
- Delete: `src/index-legacy.js`, `src/bootstrap.js`, `src/actions.js`, `src/filters.js`, `src/renders.js`, `src/enums.js`, `src/components/`, `src/contexts/`, `src/dataform/`, `src/hooks/`, `src/utils/coerce.js`, `webpack.config.js`, `src/__tests__/dataform-capability.test.js`, `dataform-compile.test.js`, `dataform-socket.test.js`, `extensibility.test.js`, `save-notice.test.js`, `helpers/render-socket.js` (all under `src/__tests__/`)
- Modify: `package.json`, `src/style.scss`
- Test: `src/__tests__/manifest.test.js`

**Interfaces:**
- Consumes: the public API of Task 10.
- Produces: `package.json` as below. No `src/` name changes.

**`package.json`:** `version` `0.2.0-alpha.1`. `exports`: `.`, `./style.css`, `./package.json` only. Scripts: remove `build`, `start`, `build:package:legacy`; `prepare` is `npm run build:package`; `build:package` starts with `rm -rf dist && ` (stale `legacy.*` files would be published otherwise), gains `@wordpress/api-fetch` in `--external` and `@wordpress/api-fetch=wp.apiFetch` in `--globals`. Remove `@wordpress/hooks` from `peerDependencies` and `devDependencies`: only the deleted files import it. Leave it in the build's external list, where it does no harm. Add to `peerDependencies` what the built file imports but the package never declared: `react` and `react-dom` (`>=18`), `@wordpress/a11y`, `@wordpress/date`, `@wordpress/primitives`, `@wordpress/private-apis` and `@wordpress/theme` (`*`). Today they resolve only by luck of hoisting. Keep `@wordpress/dataviews` at `^21.0.1`.

- [ ] **Step 1: Write the failing test** `manifest.test.js`, reading `package.json`: `exports` has exactly the three keys; `version` is `0.2.0-alpha.1`; no script contains `legacy`; `build:package` names `@wordpress/api-fetch=wp.apiFetch`; every bare package imported by a non-test file in `src/` is in `dependencies` or `peerDependencies` (a scan of `from '…'` and `import '…'`).
- [ ] **Step 2: Run.** `npm run test:unit -- manifest`. Expected: FAIL.
- [ ] **Step 3: Delete and edit.** Remove rules from `style.scss` that no component uses.
- [ ] **Step 4: Check nothing refers to a deleted file.** `grep -rnE "legacy|DataHelper|SocketListContext|socketType|loadTypes|canUseDataForms|coerce" --exclude-dir=__tests__ src package.json`. Expected: no output.
- [ ] **Step 5: Run.** `npm run test:unit && npx wp-scripts lint-js src`. Expected: PASS.
- [ ] **Step 6: Commit.** `feat!: remove the legacy build and the hand-made controls`

---

### Task 12: Documentation, with every example run

**Files:**
- Create: `docs/examples/standalone.js`, `config.js`, `field-type.js`, `field-type-render.js`, `replace-built-in.js`, `other-field.js`, `store.js`, `rest-store.js`, `section-layout.js`, `extend-php-page.js` (all in `docs/examples/`)
- Modify: `Readme.md`, `EXTENSIBILITY.md` (both rewritten)
- Test: `src/__tests__/docs.test.js`

**Interfaces:**
- Consumes: the public API, imported in examples as `@andreilupu/wp-sockets-js` (Jest maps it to `src/index.js`).
- Produces: nothing for later tasks.

**Convention.** Every ` ```js ` block in the two documents is one file of `docs/examples/`, character for character after trimming. Each example uses its own app id, because registrations live as long as the module. PHP blocks are `php` and shell blocks `bash`; they cannot run here.

**`Readme.md`:** what the package is; WordPress 7.0 minimum, with the reason (DataViews needs the `wp-theme` handle) and the consequence (WordPress does not print a script whose dependency is missing, so the page stays blank on older versions); install as `@andreilupu/wp-sockets-js` and the stylesheet import; using it alone with your own store (`standalone.js`: a store hook written in full, passed as `store`); using it through the Composer package (PHP, with `wp_sockets_register_page`, and a note that the Composer package has to ship this version first); the config vocabulary: the spec's field table, every field key, groups and layouts, repeater, sections, every page option (`config.js` uses each field type once); the three extension points with one example each (`field-type.js`, `rest-store.js`, `section-layout.js`); upgrading from 0.1: `mode`, `dataform`, grids, the filter, the helper names, the legacy build.

**`EXTENSIBILITY.md`:** the three functions; props of `edit` and `render`; replacing a built-in type; `useSocketValue`, and that inside a repeater row it means the row first; the store contract table, with `undefined` for nothing stored and `null` for a cleared number, and `setSettings` for several values at once; what a section layout receives, `socket: {}` and the empty-label rule included; the promise that a field abilities cannot describe does not belong on a page with a built-in store, and how a PHP `schema` describes it; extending a page the PHP package draws, through `window.WPSockets`, from a script that depends on the handle `wp-sockets-js`, without bundling a second copy (`extend-php-page.js`).

State the limits plainly: which layouts draw a description (`card`), that `step` is only enforced for powers of ten below 1, that a function in `choices` is not checked, and that the server is the authority on what is valid.

- [ ] **Step 1: Write the failing tests** in `docs.test.js`:
  - `shows only code that is tested`: every `js` block of both documents equals one file, and every file is shown at least once.
  - `names the published package`: neither document contains `@wp-sockets/js`.
  - One behaviour test per example. Each adds the root element, sets what the example needs (`mockApi` for `rest-store.js`; `window.WPSockets = require( '../index' )` for `extend-php-page.js`, removed afterwards), imports the example inside `await act( async () => ... )`, and asserts what its text promises: `standalone` edits a value and saves it through its own store; `config` shows a control for every field type and no "Unknown socket type"; `field-type` writes a value; `field-type-render` shows its `render` for a read-only field; `replace-built-in` replaces the control; `other-field` changes the other field; `store` loads, edits and saves; `rest-store` posts only the changed value; `section-layout` shows its own arrangement; `extend-php-page` draws its field on a page mounted through the global.
- [ ] **Step 2: Run.** `npm run test:unit -- docs.test`. Expected: FAIL.
- [ ] **Step 3: Write the examples, then the documents.**
- [ ] **Step 4: Run.** `npm run test:unit && npx wp-scripts lint-js src`. Expected: PASS.
- [ ] **Step 5: Commit.** `docs: rewrite the README and the extension guide around tested examples`

---

### Task 13: Verify the built package

**Files:**
- Create: `jest.package.config.js`, `scripts/package.test.js`
- Modify: `package.json` (script `test:package`)

**Interfaces:**
- Consumes: `dist/` from `npm run build:package`; the nine public names (Task 10); `jest.config.js`, whose `testPathIgnorePatterns` holds `<rootDir>/scripts/` (Task 1).
- Produces: `npm run test:package`, which is `wp-scripts test-unit-js --config jest.package.config.js`. That config is `jest.config.js` with `testMatch: [ '<rootDir>/scripts/**/*.test.js' ]` and `testPathIgnorePatterns: [ '/node_modules/' ]`, which undoes the ignored `scripts/`. `npm run test:unit` must not pick this test up: `npm run test:unit -- --listTests` does not name it.

This approach was tried on today's `dist/`: both bundles load in Jest on the real packages. Load them in `beforeAll`: a deprecation warning printed by `@wordpress/components` while loading would fail a test.

- [ ] **Step 1: Write the test**
  - `the module build exports the public API and leaves window alone`: record `Object.keys( window )`, require `dist/index.module.js`, and expect the nine names and no new key on `window`.
  - `the UMD build puts the public API on window.WPSockets`: read `dist/index.umd.js`; find its externals with `/require\("(@wordpress\/([^"]+))"\)/g` in the first 4000 characters; build `window.wp` from them, camel-casing the names, with `window.wp.apiFetch` being the function itself as in WordPress; set `window.React`, `window.ReactDOM`, `window.ReactJSXRuntime`; run the source with `new Function( 'exports', 'module', 'define', 'self', source )`, passing `undefined` three times and `window`. Expect the nine names on `window.WPSockets`.
  - `the UMD build draws a page`: through `window.WPSockets.createSocketsWpRoot`, with the `rest` store and `window.wp.apiFetch` replaced by a mock before loading, one text field shows the stored value. This also proves the default import of `api-fetch` survives bundling.
  - `declares every package the build imports`: each bare `from"…"` name in `dist/index.module.js` that starts with `react` or `@wordpress/` is in `dependencies` or `peerDependencies` (`react/jsx-runtime` counts as `react`), and none is missing from the `--globals` of `build:package`.
  - `ships no legacy file`: no name in `dist/` contains `legacy`, `dist/index.css` exists, and every path in `exports` exists.
- [ ] **Step 2: Build.** `npm run build:package` (about 90 seconds; "Circular dependency" and "use client" notices from DataViews are normal). Expected: exit code 0 and a size list for `index.js`, `index.module.js`, `index.umd.js`.
- [ ] **Step 3: Run.** `npm run test:package`. Expected: PASS. A failure here is a defect of the task that owns the code; fix it there with a unit test where one is possible.
- [ ] **Step 4: Last checks.** `grep -c "window.WPSockets" dist/index.module.js` gives `0`. `npm pack --dry-run --ignore-scripts` lists no `legacy` file. `npm run test:unit && npx wp-scripts lint-js src` passes. `git status --short` shows only this task's files.
- [ ] **Step 5: Commit.** `test: verify the built package`

Publishing is the owner's step and is not part of this plan.

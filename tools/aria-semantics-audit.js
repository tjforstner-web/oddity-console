"use strict";
/* ApexVoidX A126: ARIA semantics audit over site/ HTML
 * pages.
 *
 * Deterministic, offline, pure-Node, read-only. Wired
 * into tools/release-audit.js as the `aria-semantics`
 * check and runnable standalone, the same integration
 * shape as the A87/A100/A122/A124 audits. Fail-closed:
 * every rule below produces a named finding with a
 * count; findings carry page path + rule name + counts
 * only, never attribute values, ids, labels, or page
 * content (a value could carry anything).
 *
 * Background: A87 judged accessible naming routes for
 * buttons and form controls and explicitly left aria
 * reference validity outside those routes out of scope.
 * A122 left aria-* semantics beyond A87 naming out of
 * scope. A124 judged general attribute applicability
 * and counted aria-* attributes without judging them,
 * naming aria applicability semantics a separate
 * surface. That surface is here: an aria attribute or
 * role a browser/assistive technology ignores, cannot
 * parse, or cannot resolve silently does nothing, so
 * the author's intent — a name, a state, a live
 * region, a controlled element, a widget pattern — is
 * not in effect while the markup reads as if it were.
 *
 * Rules (count = defects of that class on the page):
 *   unknown-aria-attribute
 *                      an aria-* attribute outside the
 *                      known ARIA attribute table below.
 *                      Browsers ignore it; a new
 *                      legitimate attribute fails closed
 *                      here until classified, the A104/
 *                      A124 unknown shape. Near-miss
 *                      spellings land here.
 *   aria-value-invalid an enumerated, token-list,
 *                      integer, or numeric aria value
 *                      outside its grammar (aria-live
 *                      outside off/polite/assertive,
 *                      aria-expanded outside true/false/
 *                      undefined, aria-relevant tokens
 *                      outside additions/removals/text/
 *                      all, aria-level below 1, a
 *                      non-numeric aria-valuenow, ...),
 *                      or an empty aria-description /
 *                      aria-roledescription. Token values
 *                      are ASCII case-insensitive and
 *                      whitespace-trimmed, as in
 *                      browsers.
 *   aria-value-range   aria-valuemin above aria-
 *                      valuemax, or aria-valuenow outside
 *                      the declared min/max range, on
 *                      one element.
 *   unknown-role       a role token outside the known
 *                      ARIA role table, or an empty role
 *                      attribute. Fallback tokens are
 *                      still judged: role="bogus button"
 *                      fails closed for the bogus token
 *                      even though button would win.
 *   abstract-role      an abstract role (widget,
 *                      composite, structure, section,
 *                      window, roletype, command, input,
 *                      landmark, range, sectionhead,
 *                      select) used in markup; abstract
 *                      roles must never be used.
 *   redundant-role     an explicit role identical to
 *                      the element's implicit role
 *                      (role="navigation" on nav,
 *                      role="button" on button).
 *                      ARIA in HTML says these should
 *                      not be specified; they add drift
 *                      risk for no semantics. Explicit
 *                      presentation/none on an img with
 *                      empty alt is exempt: it is the
 *                      A87 decorative marker.
 *   aria-attribute-inapplicable
 *                      a non-global aria attribute on an
 *                      element whose effective role
 *                      (explicit role, else implicit
 *                      native role) does not support it:
 *                      aria-pressed only on button,
 *                      aria-checked only on checkbox/
 *                      radio/switch/menuitemcheckbox/
 *                      menuitemradio/option/treeitem,
 *                      aria-expanded only on the
 *                      expandable roles, aria-selected
 *                      only on the selectable roles,
 *                      aria-sort only on columnheader/
 *                      rowheader, aria-valuenow and
 *                      friends only on the range roles,
 *                      and so on (see ATTRIBUTE_ROLES).
 *                      Global aria attributes (aria-
 *                      label, aria-hidden, aria-live,
 *                      aria-controls, aria-current,
 *                      aria-haspopup, ...) apply
 *                      everywhere except where the
 *                      naming-prohibited and
 *                      presentation-conflict rules say
 *                      otherwise.
 *   naming-prohibited  a non-empty aria-label or
 *                      aria-labelledby on a role where
 *                      naming is prohibited (generic,
 *                      paragraph, presentation, none,
 *                      caption, code, deletion,
 *                      emphasis, insertion, strong,
 *                      subscript, superscript, time):
 *                      the name is ignored, so a plain
 *                      div/span/p with aria-label is
 *                      not named. A section/form only
 *                      becomes a named region/form
 *                      landmark when named, so those
 *                      are not prohibited.
 *   aria-label-empty   aria-label present but empty or
 *                      whitespace-only: it names
 *                      nothing and can suppress the
 *                      name from content.
 *   aria-reference-dangling
 *                      an id referenced by aria-
 *                      labelledby/describedby/controls/
 *                      owns/activedescendant/details/
 *                      errormessage/flowto that does not
 *                      exist on the page (count = missing
 *                      reference occurrences). A87 only
 *                      judged labelledby as a naming
 *                      route for buttons/controls; every
 *                      reference attribute on every
 *                      element is judged here.
 *   aria-reference-empty
 *                      an IDREF(S) aria attribute present
 *                      but empty (aria-activedescendant
 *                      excepted: empty there means no
 *                      active descendant).
 *   aria-hidden-focusable
 *                      a focusable element (link with
 *                      href, button, non-hidden input,
 *                      select, textarea, summary,
 *                      iframe, audio/video with
 *                      controls, contenteditable, or
 *                      tabindex >= 0) inside an
 *                      aria-hidden="true" subtree,
 *                      itself included: it stays
 *                      keyboard-focusable while hidden
 *                      from assistive technology.
 *                      Subtrees under the hidden or
 *                      inert attribute are exempt (not
 *                      focusable), as are disabled
 *                      controls and tabindex="-1".
 *   presentation-conflict
 *                      role="presentation"/"none" on a
 *                      focusable or natively interactive
 *                      element, or carrying aria-label/
 *                      labelledby or another global aria
 *                      attribute besides aria-hidden:
 *                      the presentation role is ignored
 *                      in those cases, so the markup
 *                      does not do what it reads as.
 *   role-required-property
 *                      an explicit widget role missing a
 *                      required aria property: checkbox/
 *                      switch/radio/menuitemcheckbox/
 *                      menuitemradio without aria-
 *                      checked, option/tab without
 *                      aria-selected, slider/meter/
 *                      scrollbar without aria-valuemin/
 *                      valuemax/valuenow, spinbutton
 *                      without aria-valuenow, scrollbar
 *                      without aria-controls, combobox
 *                      without aria-expanded/aria-
 *                      controls. Native elements carry
 *                      these states natively and are not
 *                      judged (an input checkbox needs
 *                      no aria-checked).
 *   role-required-name an explicit role that requires an
 *                      accessible name (button, link,
 *                      checkbox, radio, switch, tab,
 *                      menuitem family, option, img,
 *                      slider, combobox, textbox,
 *                      searchbox, spinbutton, listbox,
 *                      tree, grid, dialog family, ...)
 *                      with no name from aria-label,
 *                      aria-labelledby resolving to
 *                      existing ids, a native label
 *                      route, alt on a native img, or
 *                      text content where the role
 *                      takes its name from content.
 *                      A87 owns native button/control
 *                      naming; this owns explicit-role
 *                      naming.
 *   role-required-children
 *                      an explicit container role with no
 *                      descendant in a required owned
 *                      role: menu/menubar without
 *                      menuitem family, listbox without
 *                      option, tree without treeitem,
 *                      grid/table/treegrid without row,
 *                      row without cell family, tablist
 *                      without tab, radiogroup without
 *                      radio, list without listitem,
 *                      feed without article. Descendants
 *                      count through generic/
 *                      presentation wrappers. Native
 *                      containers (ul, table, select)
 *                      are not judged; their content
 *                      model is A100's surface.
 *   landmark-label-duplicate
 *                      two landmarks of the same role
 *                      (banner, complementary,
 *                      contentinfo, form, main,
 *                      navigation, region, search)
 *                      carrying the same non-empty
 *                      accessible name, so they cannot
 *                      be told apart. Landmarks under
 *                      hidden/inert/aria-hidden are
 *                      excluded. Unnamed landmarks are
 *                      not judged here.
 *
 * The role/attribute tables encode ARIA 1.2 (plus the
 * shipped 1.3 additions aria-braillelabel/aria-
 * brailleroledescription and the comment/mark/suggestion
 * roles) from knowledge, no fetching: a defensible
 * local subset, not the spec itself. An attribute or
 * role absent from the tables fails closed as unknown
 * until classified. Implicit native roles follow ARIA
 * in HTML for the elements these pages use (button,
 * link, navigation, region-if-named, heading, list/
 * listitem, table/row/cell, textbox/searchbox/
 * checkbox/radio/slider/spinbutton by input type,
 * combobox/listbox by select shape, img, dialog,
 * status for output, and so on); header/footer are
 * banner/contentinfo only when not scoped inside
 * article/aside/main/nav/section.
 *
 * Not judged, by design: attributes and roles on
 * custom elements (tag name containing "-"), counted
 * only, as in A124 — they may use element internals.
 * SVG/MathML foreign content is skipped, as in
 * A87/A100/A122/A124, so aria inside inline SVG is out
 * of scope. Keyboard interaction, focus management,
 * APG pattern completeness beyond required owned
 * roles, contrast, and screen-reader behaviour need a
 * DOM and a browser; JS-set aria attributes and
 * JS-created elements are invisible here.
 *
 * Known-legacy pins: measured on the aecc76c tree
 * (21 pages, 262 aria attributes, 35 explicit roles),
 * the only defects are pinned exactly below, zero
 * site/ bytes changed:
 *   - the seven compiled legacy SSR pages each carry
 *     one dangling aria-controls reference (the search
 *     toggle controls an element id that does not exist
 *     on the page). Compiled output, no source in this
 *     repo, never hand-edited; marker-scoped to the
 *     compiled pages' data-precedence attribute.
 *   - site/research/index.html carries one statically
 *     dangling aria-labelledby on its sheet dialog; the
 *     referenced heading is created by
 *     site/research/js/views.js when the sheet opens,
 *     so it resolves at runtime but not in static
 *     markup. Pinned, marker-scoped to the sheet
 *     dialog, so removing the runtime heading or
 *     changing the count still fails closed here only
 *     if the static count changes; runtime resolution
 *     itself is unproven by this audit.
 *   - eight hand-written pages each carry one follow
 *     menu with role="menu" whose links have no
 *     menuitem role (role-required-children). Fixing
 *     it — menuitem roles, or dropping the menu role
 *     and aria-haspopup for a disclosure pattern — is
 *     an owner cleanup with its CACHE_VERSION bump and
 *     the A124 attribute-count pins updated together;
 *     not changed here.
 * Pin shrinkage, growth, or any new class is a
 * finding, never re-pinned to pass. A markerless page
 * at a pinned path (the release fixtures build such
 * shells) is judged unpinned, so a defect cannot hide
 * there either.
 *
 * Limits: static markup only, a hand-rolled tokenizer
 * in the A87/A100/A122/A124 shape, not a spec-complete
 * parser. No DOM is built, so JS-set attributes,
 * shadow DOM, custom-element internals, runtime
 * focus/live-region behaviour, and physical-device
 * behaviour (owner item A8) are invisible and
 * unproven. <template> contents and <noscript>
 * contents are audited as markup, as in the earlier
 * audits, although template contents are inert until
 * cloned. Same-model tooling is not independent
 * verification; integration is not intelligence; no
 * rating claim follows.
 *
 * Usage:
 *   node tools/aria-semantics-audit.js
 *     [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditPage } =
 *   require("./tools/aria-semantics-audit.js");
 */
const fs = require("node:fs");
const path = require("node:path");

const RULES = [
  "unknown-aria-attribute", "aria-value-invalid",
  "aria-value-range", "unknown-role", "abstract-role",
  "redundant-role", "aria-attribute-inapplicable",
  "naming-prohibited", "aria-label-empty",
  "aria-reference-dangling", "aria-reference-empty",
  "aria-hidden-focusable", "presentation-conflict",
  "role-required-property", "role-required-name",
  "role-required-children", "landmark-label-duplicate",
];

/* Known ARIA attributes (ARIA 1.2 + shipped 1.3
 * additions). Anything else aria-* fails closed. */
const KNOWN_ARIA_ATTRIBUTES = new Set([
  "aria-activedescendant", "aria-atomic",
  "aria-autocomplete", "aria-braillelabel",
  "aria-brailleroledescription", "aria-busy",
  "aria-checked", "aria-colcount", "aria-colindex",
  "aria-colindextext", "aria-colspan", "aria-controls",
  "aria-current", "aria-describedby",
  "aria-description", "aria-details", "aria-disabled",
  "aria-dropeffect", "aria-errormessage",
  "aria-expanded", "aria-flowto", "aria-grabbed",
  "aria-haspopup", "aria-hidden", "aria-invalid",
  "aria-keyshortcuts", "aria-label", "aria-labelledby",
  "aria-level", "aria-live", "aria-modal",
  "aria-multiline", "aria-multiselectable",
  "aria-orientation", "aria-owns", "aria-placeholder",
  "aria-posinset", "aria-pressed", "aria-readonly",
  "aria-relevant", "aria-required",
  "aria-roledescription", "aria-rowcount",
  "aria-rowindex", "aria-rowindextext",
  "aria-rowspan", "aria-selected", "aria-setsize",
  "aria-sort", "aria-valuemax", "aria-valuemin",
  "aria-valuenow", "aria-valuetext",
]);

/* Global aria attributes: supported on every role
 * (naming-prohibited and presentation-conflict still
 * restrict aria-label/labelledby and friends). */
const GLOBAL_ARIA_ATTRIBUTES = new Set([
  "aria-atomic", "aria-braillelabel",
  "aria-brailleroledescription", "aria-busy",
  "aria-controls", "aria-current", "aria-describedby",
  "aria-description", "aria-details", "aria-disabled",
  "aria-dropeffect", "aria-errormessage",
  "aria-flowto", "aria-grabbed", "aria-haspopup",
  "aria-hidden", "aria-invalid", "aria-keyshortcuts",
  "aria-label", "aria-labelledby", "aria-live",
  "aria-owns", "aria-relevant", "aria-roledescription",
]);

/* Non-global aria attribute -> effective roles that
 * support it. */
const ATTRIBUTE_ROLES = {
  "aria-activedescendant": ["combobox", "grid",
    "listbox", "menu", "menubar", "radiogroup",
    "searchbox", "tablist", "textbox", "tree",
    "treegrid"],
  "aria-autocomplete": ["combobox", "searchbox",
    "textbox"],
  "aria-checked": ["checkbox", "menuitemcheckbox",
    "menuitemradio", "option", "radio", "switch",
    "treeitem"],
  "aria-colcount": ["grid", "table", "treegrid"],
  "aria-colindex": ["cell", "columnheader", "gridcell",
    "rowheader"],
  "aria-colindextext": ["cell", "columnheader",
    "gridcell", "rowheader"],
  "aria-colspan": ["cell", "columnheader", "gridcell",
    "rowheader"],
  "aria-expanded": ["application", "button", "checkbox",
    "columnheader", "combobox", "gridcell", "link",
    "listbox", "menuitem", "menuitemcheckbox",
    "menuitemradio", "row", "rowheader", "tab",
    "treeitem"],
  "aria-level": ["comment", "heading", "listitem",
    "row", "treeitem"],
  "aria-modal": ["alertdialog", "dialog"],
  "aria-multiline": ["searchbox", "textbox"],
  "aria-multiselectable": ["grid", "listbox", "tablist",
    "tree", "treegrid"],
  "aria-orientation": ["listbox", "menu", "menubar",
    "radiogroup", "scrollbar", "separator", "slider",
    "tablist", "toolbar", "tree", "treegrid"],
  "aria-placeholder": ["searchbox", "textbox"],
  "aria-posinset": ["article", "comment", "listitem",
    "menuitem", "menuitemcheckbox", "menuitemradio",
    "option", "radio", "row", "tab", "treeitem"],
  "aria-pressed": ["button"],
  "aria-readonly": ["checkbox", "columnheader",
    "combobox", "grid", "gridcell", "listbox",
    "radiogroup", "rowheader", "searchbox", "slider",
    "spinbutton", "textbox", "tree", "treegrid"],
  "aria-required": ["checkbox", "columnheader",
    "combobox", "gridcell", "listbox", "radiogroup",
    "rowheader", "searchbox", "spinbutton", "textbox",
    "tree", "treegrid"],
  "aria-rowcount": ["grid", "table", "treegrid"],
  "aria-rowindex": ["cell", "columnheader", "gridcell",
    "row", "rowheader"],
  "aria-rowindextext": ["cell", "columnheader",
    "gridcell", "row", "rowheader"],
  "aria-rowspan": ["cell", "columnheader", "gridcell",
    "rowheader"],
  "aria-selected": ["columnheader", "gridcell",
    "option", "row", "rowheader", "tab", "treeitem"],
  "aria-setsize": ["article", "comment", "listitem",
    "menuitem", "menuitemcheckbox", "menuitemradio",
    "option", "radio", "row", "tab", "treeitem"],
  "aria-sort": ["columnheader", "rowheader"],
  "aria-valuemax": ["meter", "progressbar", "scrollbar",
    "separator", "slider", "spinbutton"],
  "aria-valuemin": ["meter", "progressbar", "scrollbar",
    "separator", "slider", "spinbutton"],
  "aria-valuenow": ["meter", "progressbar", "scrollbar",
    "separator", "slider", "spinbutton"],
  "aria-valuetext": ["meter", "progressbar", "scrollbar",
    "separator", "slider", "spinbutton"],
};

/* Value grammars. Token values are matched trimmed and
 * lowercased. Attributes not listed here are strings
 * or IDREF(S) judged by the reference rules. */
const BOOLEAN_ATTRIBUTES = new Set([
  "aria-atomic", "aria-busy", "aria-disabled",
  "aria-hidden", "aria-modal", "aria-multiline",
  "aria-multiselectable", "aria-readonly",
  "aria-required",
]);
const TOKEN_VALUES = {
  "aria-checked": ["true", "false", "mixed",
    "undefined"],
  "aria-current": ["page", "step", "location", "date",
    "time", "true", "false"],
  "aria-expanded": ["true", "false", "undefined"],
  "aria-grabbed": ["true", "false", "undefined"],
  "aria-haspopup": ["false", "true", "menu", "listbox",
    "tree", "grid", "dialog"],
  "aria-invalid": ["grammar", "spelling", "true",
    "false"],
  "aria-live": ["off", "polite", "assertive"],
  "aria-orientation": ["horizontal", "vertical",
    "undefined"],
  "aria-pressed": ["true", "false", "mixed",
    "undefined"],
  "aria-selected": ["true", "false", "undefined"],
  "aria-sort": ["ascending", "descending", "none",
    "other"],
  "aria-autocomplete": ["inline", "list", "both",
    "none"],
};
const TOKEN_LIST_VALUES = {
  "aria-dropeffect": ["copy", "move", "link",
    "execute", "popup", "none"],
  "aria-relevant": ["additions", "removals", "text",
    "all"],
};
/* Integer attributes with their minimum; setsize/
 * colcount/rowcount also allow -1 (unknown total). */
const INTEGER_ATTRIBUTES = {
  "aria-colcount": -1, "aria-colindex": 1,
  "aria-colspan": 1, "aria-level": 1,
  "aria-posinset": 1, "aria-rowcount": -1,
  "aria-rowindex": 1, "aria-rowspan": 1,
  "aria-setsize": -1,
};
const NUMBER_ATTRIBUTES = new Set([
  "aria-valuemax", "aria-valuemin", "aria-valuenow",
]);
const REFERENCE_ATTRIBUTES = [
  "aria-activedescendant", "aria-controls",
  "aria-describedby", "aria-details",
  "aria-errormessage", "aria-flowto",
  "aria-labelledby", "aria-owns",
];

/* Known concrete roles (ARIA 1.2 + shipped 1.3/DPUB/
 * graphics additions these pages could plausibly use).
 * Anything else fails closed as unknown-role. */
const KNOWN_ROLES = new Set([
  "alert", "alertdialog", "application", "article",
  "banner", "blockquote", "button", "caption", "cell",
  "checkbox", "code", "columnheader", "combobox",
  "comment", "complementary", "contentinfo",
  "definition", "deletion", "dialog", "directory",
  "document", "emphasis", "feed", "figure", "form",
  "generic", "grid", "gridcell", "group", "heading",
  "img", "insertion", "link", "list", "listbox",
  "listitem", "log", "main", "mark", "marquee", "math",
  "menu", "menubar", "menuitem", "menuitemcheckbox",
  "menuitemradio", "meter", "navigation", "none",
  "note", "option", "paragraph", "presentation",
  "progressbar", "radio", "radiogroup", "region",
  "row", "rowgroup", "rowheader", "scrollbar",
  "search", "searchbox", "separator", "slider",
  "spinbutton", "status", "strong", "subscript",
  "suggestion", "superscript", "switch", "tab",
  "table", "tablist", "tabpanel", "term", "textbox",
  "time", "timer", "toolbar", "tooltip", "tree",
  "treegrid", "treeitem",
]);
const ABSTRACT_ROLES = new Set([
  "command", "composite", "input", "landmark",
  "range", "roletype", "section", "sectionhead",
  "select", "structure", "widget", "window",
]);
const NAMING_PROHIBITED_ROLES = new Set([
  "caption", "code", "deletion", "emphasis", "generic",
  "insertion", "none", "paragraph", "presentation",
  "strong", "subscript", "superscript", "time",
]);
const LANDMARK_ROLES = new Set([
  "banner", "complementary", "contentinfo", "form",
  "main", "navigation", "region", "search",
]);
/* Explicit role -> required aria attributes (any one
 * missing counts once per element). */
const REQUIRED_PROPERTIES = {
  "checkbox": ["aria-checked"],
  "combobox": ["aria-expanded", "aria-controls"],
  "menuitemcheckbox": ["aria-checked"],
  "menuitemradio": ["aria-checked"],
  "meter": ["aria-valuemin", "aria-valuemax",
    "aria-valuenow"],
  "option": ["aria-selected"],
  "radio": ["aria-checked"],
  "scrollbar": ["aria-controls", "aria-valuemin",
    "aria-valuemax", "aria-valuenow"],
  "slider": ["aria-valuemin", "aria-valuemax",
    "aria-valuenow"],
  "spinbutton": ["aria-valuenow"],
  "switch": ["aria-checked"],
  "tab": ["aria-selected"],
};
/* Explicit roles that require an accessible name, and
 * whether text content can supply it. */
const NAME_FROM_CONTENT_ROLES = new Set([
  "button", "cell", "checkbox", "columnheader",
  "gridcell", "heading", "link", "menuitem",
  "menuitemcheckbox", "menuitemradio", "option",
  "radio", "rowheader", "switch", "tab", "treeitem",
]);
const NAME_REQUIRED_ROLES = new Set([
  ...NAME_FROM_CONTENT_ROLES,
  "alertdialog", "combobox", "dialog", "grid", "img",
  "listbox", "searchbox", "slider", "spinbutton",
  "textbox", "tree", "treegrid",
]);
/* Explicit container role -> required owned roles (at
 * least one descendant). */
const REQUIRED_CHILDREN = {
  "feed": ["article"],
  "grid": ["row", "rowgroup"],
  "list": ["listitem"],
  "listbox": ["group", "option"],
  "menu": ["group", "menuitem", "menuitemcheckbox",
    "menuitemradio"],
  "menubar": ["group", "menuitem", "menuitemcheckbox",
    "menuitemradio"],
  "radiogroup": ["radio"],
  "row": ["cell", "columnheader", "gridcell",
    "rowheader"],
  "table": ["row", "rowgroup"],
  "tablist": ["tab"],
  "tree": ["group", "treeitem"],
  "treegrid": ["row", "rowgroup"],
};
const INTERACTIVE_ROLES = new Set([
  "button", "checkbox", "combobox", "link", "listbox",
  "menuitem", "menuitemcheckbox", "menuitemradio",
  "option", "radio", "scrollbar", "searchbox",
  "slider", "spinbutton", "switch", "tab", "textbox",
  "treeitem",
]);

/* Exact known-legacy counts, keyed by repo-relative
 * page path; see header. Marker-scoped like A124: a
 * pin binds only a page carrying the marker markup, so
 * synthetic shell pages at the same path do not trip a
 * stale-pin finding, and a markerless page is judged
 * unpinned. */
const COMPILED_MARKER = /data-precedence\s*=/;
const MENU_MARKER = /class\s*=\s*(?:"[^"]*\bfollow-menu\b[^"]*"|'[^']*\bfollow-menu\b[^']*')/;
const KNOWN_LEGACY = {
  "site/annexation/index.html": {
    "aria-reference-dangling": 1 },
  "site/disclosure/index.html": {
    "aria-reference-dangling": 1 },
  "site/faq/index.html": {
    "aria-reference-dangling": 1 },
  "site/gallery/index.html": {
    "aria-reference-dangling": 1 },
  "site/log/index.html": {
    "aria-reference-dangling": 1 },
  "site/projects/index.html": {
    "aria-reference-dangling": 1 },
  "site/story/index.html": {
    "aria-reference-dangling": 1 },
  "site/research/index.html": {
    "aria-reference-dangling": 1 },
  "site/404.html": { "role-required-children": 1 },
  "site/disclosure.html": {
    "role-required-children": 1 },
  "site/faq.html": { "role-required-children": 1 },
  "site/gallery.html": {
    "role-required-children": 1 },
  "site/log.html": { "role-required-children": 1 },
  "site/projects.html": {
    "role-required-children": 1 },
  "site/story.html": { "role-required-children": 1 },
  "site/updates.html": {
    "role-required-children": 1 },
};
const KNOWN_LEGACY_MARKERS = {
  "site/annexation/index.html": COMPILED_MARKER,
  "site/disclosure/index.html": COMPILED_MARKER,
  "site/faq/index.html": COMPILED_MARKER,
  "site/gallery/index.html": COMPILED_MARKER,
  "site/log/index.html": COMPILED_MARKER,
  "site/projects/index.html": COMPILED_MARKER,
  "site/story/index.html": COMPILED_MARKER,
  "site/research/index.html":
    /<dialog\b[^>]*\bid\s*=\s*(?:"sheet"|'sheet'|sheet(?=[\s>]))/,
  "site/404.html": MENU_MARKER,
  "site/disclosure.html": MENU_MARKER,
  "site/faq.html": MENU_MARKER,
  "site/gallery.html": MENU_MARKER,
  "site/log.html": MENU_MARKER,
  "site/projects.html": MENU_MARKER,
  "site/story.html": MENU_MARKER,
  "site/updates.html": MENU_MARKER,
};

const VOID_TAGS = new Set(["area", "base", "br", "col",
  "embed", "hr", "img", "input", "link", "meta",
  "param", "source", "track", "wbr"]);
const INPUT_TYPES = new Set([
  "hidden", "text", "search", "tel", "url", "email",
  "password", "date", "month", "week", "time",
  "datetime-local", "number", "range", "color",
  "checkbox", "radio", "file", "submit", "image",
  "reset", "button",
]);

const NAMED_ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'",
  nbsp: " ", colon: ":", Tab: "\t", NewLine: "\n",
};
function decodeEntities(value) {
  return value
    .replace(/&#(?:x([0-9a-fA-F]+)|([0-9]+));?/g,
      (m, hex, dec) => {
        const cp = parseInt(hex ?? dec, hex ? 16 : 10);
        if (!cp || cp > 0x10ffff) return "�";
        try { return String.fromCodePoint(cp); }
        catch { return "�"; }
      })
    .replace(/&([A-Za-z]+);/g, (m, name) =>
      Object.prototype.hasOwnProperty.call(
        NAMED_ENTITIES, name)
        ? NAMED_ENTITIES[name] : m);
}
/* First attribute wins, as in browsers (same parsing
 * contract as A87/A100/A122/A124). Values are entity-
 * decoded but never echoed. */
function parseAttrs(inner) {
  const attrs = new Map();
  const re = /([^\s"'`=<>\\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'`=<>]+)))?/g;
  for (const m of inner.matchAll(re)) {
    const name = m[1].toLowerCase();
    if (!attrs.has(name))
      attrs.set(name,
        decodeEntities(m[2] ?? m[3] ?? m[4] ?? ""));
  }
  return attrs;
}
/* Strip comments and script/style bodies (keeping
 * opening tags) so JS/CSS strings cannot pose as
 * markup. */
function markup(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/(<script\b[^>]*>)[\s\S]*?(<\/script>)/gi,
      "$1$2")
    .replace(/(<style\b[^>]*>)[\s\S]*?(<\/style>)/gi,
      "$1$2");
}
const normToken = (value) =>
  String(value ?? "").trim().toLowerCase();
const nonEmpty = (value) =>
  typeof value === "string" && value.trim() !== "";
function effectiveInputType(attrs) {
  const raw = attrs.get("type");
  if (raw === undefined) return "text";
  const type = raw.toLowerCase();
  return INPUT_TYPES.has(type) ? type : "text";
}

/* Implicit native role (ARIA in HTML subset). named =
 * carries a non-empty aria-label or aria-labelledby;
 * scoped = header/footer inside sectioning content. */
function implicitRole(tag, attrs, named, scoped) {
  switch (tag) {
    case "a": case "area":
      return attrs.has("href") ? "link" : "generic";
    case "article": return "article";
    case "aside": return "complementary";
    case "blockquote": return "blockquote";
    case "button": return "button";
    case "caption": case "figcaption": return "caption";
    case "code": return "code";
    case "datalist": return "listbox";
    case "dd": return "definition";
    case "del": case "s": return "deletion";
    case "details": case "fieldset": return "group";
    case "dialog": return "dialog";
    case "dl": case "ol": case "ul": case "menu":
      return "list";
    case "dt": case "dfn": return "term";
    case "em": return "emphasis";
    case "figure": return "figure";
    case "footer":
      return scoped ? "generic" : "contentinfo";
    case "form": return named ? "form" : "generic";
    case "header":
      return scoped ? "generic" : "banner";
    case "hr": return "separator";
    case "img":
      return attrs.has("alt") && !nonEmpty(attrs.get("alt"))
        ? "presentation" : "img";
    case "input": {
      const type = effectiveInputType(attrs);
      if (type === "hidden") return "none";
      if (type === "checkbox") return "checkbox";
      if (type === "radio") return "radio";
      if (type === "range") return "slider";
      if (type === "number") return "spinbutton";
      if (type === "search") return "searchbox";
      if (["submit", "reset", "button", "image",
        "file", "color"].includes(type)) return "button";
      return "textbox";
    }
    case "ins": return "insertion";
    case "li": return "listitem";
    case "main": return "main";
    case "meter": return "meter";
    case "nav": return "navigation";
    case "optgroup": return "group";
    case "option": return "option";
    case "output": return "status";
    case "p": return "paragraph";
    case "progress": return "progressbar";
    case "search": return "search";
    case "section": return named ? "region" : "generic";
    case "select": {
      const size = parseInt(attrs.get("size") || "", 10);
      return attrs.has("multiple") ||
          (Number.isInteger(size) && size > 1)
        ? "listbox" : "combobox";
    }
    case "strong": return "strong";
    case "sub": return "subscript";
    case "summary": return "button";
    case "sup": return "superscript";
    case "table": return "table";
    case "td": return "cell";
    case "textarea": return "textbox";
    case "th":
      return normToken(attrs.get("scope")) === "row"
        ? "rowheader" : "columnheader";
    case "time": return "time";
    case "thead": case "tbody": case "tfoot":
      return "rowgroup";
    case "tr": return "row";
    default:
      if (/^h[1-6]$/.test(tag)) return "heading";
      return "generic";
  }
}

function isFocusable(tag, attrs) {
  const tabindex = attrs.get("tabindex");
  if (tabindex !== undefined) {
    const n = parseInt(tabindex.trim(), 10);
    if (Number.isInteger(n) && n >= 0) return true;
  }
  if (attrs.has("contenteditable") &&
      normToken(attrs.get("contenteditable")) !== "false")
    return true;
  const disabled = attrs.has("disabled");
  switch (tag) {
    case "a": case "area": return attrs.has("href");
    case "button": case "select": case "textarea":
      return !disabled;
    case "input":
      return !disabled &&
        effectiveInputType(attrs) !== "hidden";
    case "summary": case "iframe": return true;
    case "audio": case "video":
      return attrs.has("controls");
    default: return false;
  }
}

function valueInvalid(name, rawValue) {
  const value = normToken(rawValue);
  if (BOOLEAN_ATTRIBUTES.has(name))
    return value !== "true" && value !== "false";
  if (TOKEN_VALUES[name])
    return !TOKEN_VALUES[name].includes(value);
  if (TOKEN_LIST_VALUES[name]) {
    const tokens = value.split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return true;
    if (!tokens.every((t) =>
        TOKEN_LIST_VALUES[name].includes(t)))
      return true;
    /* "none"/"all" must stand alone. */
    return tokens.length > 1 &&
      (tokens.includes("none") || tokens.includes("all"));
  }
  if (name in INTEGER_ATTRIBUTES) {
    if (!/^[+-]?[0-9]+$/.test(value)) return true;
    const n = parseInt(value, 10);
    const min = INTEGER_ATTRIBUTES[name];
    return n < min || n === 0;
  }
  if (NUMBER_ATTRIBUTES.has(name))
    return value === "" || !Number.isFinite(Number(value));
  if (name === "aria-description" ||
      name === "aria-roledescription" ||
      name === "aria-keyshortcuts")
    return value === "";
  return false;
}

function auditPage(html) {
  const body = markup(String(html));
  const defects = new Map(RULES.map((rule) => [rule, 0]));
  const bump = (rule, n = 1) =>
    defects.set(rule, defects.get(rule) + n);
  const counts = {
    elements: 0, ariaAttributes: 0,
    distinctAriaAttributes: 0, roleAttributes: 0,
    distinctRoles: 0, references: 0,
    danglingReferences: 0, ariaHiddenElements: 0,
    liveRegions: 0, landmarks: 0, foreignElements: 0,
    customElements: 0,
  };
  const ariaNames = new Set();
  const roleNames = new Set();
  const elements = []; /* judged after the pass */
  const ids = new Map(); /* id -> first element index */
  const labelFors = new Set();

  /* Stack entries mirror elements (plus foreign roots):
   * {tag, foreign, index, hiddenSubtree,
   * ariaHiddenSubtree}. An HTML end tag never reaches
   * past a foreign root it does not name (A122/A124
   * contract). */
  const stack = [];
  let rawTextTag = null; /* textarea/title content */
  const inForeign = () =>
    stack.length > 0 && stack[stack.length - 1].foreign;
  const parentEntry = () => {
    for (let i = stack.length - 1; i >= 0; i--)
      if (!stack[i].foreign) return stack[i];
    return null;
  };
  const closeTag = (tag) => {
    for (let i = stack.length - 1; i >= 0; i--) {
      if (stack[i].tag === tag) {
        stack.length = i;
        return;
      }
      if (stack[i].tag === "svg" || stack[i].tag === "math")
        return;
    }
  };

  const tokenRe =
    /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)|</g;
  for (const m of body.matchAll(tokenRe)) {
    const [, closing, rawTag, inner, selfClosing,
      text] = m;
    if (text !== undefined || rawTag === undefined) {
      const chunk = text ?? "<";
      for (const entry of stack)
        if (!entry.foreign)
          elements[entry.index].text += chunk;
      continue;
    }
    const tag = rawTag.toLowerCase();
    if (rawTextTag && !(closing && tag === rawTextTag)) {
      for (const entry of stack)
        if (!entry.foreign)
          elements[entry.index].text += m[0];
      continue;
    }
    if (closing) {
      if (tag === rawTextTag) rawTextTag = null;
      closeTag(tag);
      continue;
    }
    const foreign = inForeign() || tag === "svg" ||
      tag === "math";
    if (foreign) {
      counts.foreignElements += 1;
      if (!VOID_TAGS.has(tag) && !selfClosing)
        stack.push({ tag, foreign: true });
      continue;
    }
    counts.elements += 1;
    const attrs = parseAttrs(inner || "");
    const parent = parentEntry();
    const custom = tag.includes("-");
    if (custom) counts.customElements += 1;
    const named = nonEmpty(attrs.get("aria-label")) ||
      nonEmpty(attrs.get("aria-labelledby"));
    const scoped = stack.some((e) => !e.foreign &&
      ["article", "aside", "main", "nav", "section"]
        .includes(e.tag));
    const implicit = implicitRole(tag, attrs, named,
      scoped);
    const roleTokens = attrs.has("role")
      ? normToken(attrs.get("role")).split(/\s+/)
          .filter(Boolean)
      : null;
    const explicit = roleTokens
      ? roleTokens.find((t) => KNOWN_ROLES.has(t)) || null
      : null;
    const element = {
      tag, attrs, custom, implicit,
      roleTokens, explicit,
      role: explicit || implicit,
      text: "",
      parent: parent ? parent.index : -1,
      children: [],
      hiddenSubtree: Boolean(parent &&
        parent.hiddenSubtree) ||
        attrs.has("hidden") || attrs.has("inert"),
      ariaHiddenSubtree: Boolean(parent &&
        parent.ariaHiddenSubtree) ||
        normToken(attrs.get("aria-hidden")) === "true",
      focusable: isFocusable(tag, attrs),
    };
    const index = elements.length;
    elements.push(element);
    if (parent) elements[parent.index].children.push(index);
    const id = attrs.get("id");
    if (id && !ids.has(id)) ids.set(id, index);
    if (tag === "label" && attrs.get("for"))
      labelFors.add(attrs.get("for"));
    if (!VOID_TAGS.has(tag) && !selfClosing) {
      stack.push({
        tag, foreign: false, index,
        hiddenSubtree: element.hiddenSubtree,
        ariaHiddenSubtree: element.ariaHiddenSubtree,
      });
      if (tag === "textarea" || tag === "title")
        rawTextTag = tag;
    }
  }

  const accessibleName = (el) => {
    if (nonEmpty(el.attrs.get("aria-label")))
      return el.attrs.get("aria-label").trim()
        .toLowerCase();
    const refs = (el.attrs.get("aria-labelledby") || "")
      .trim().split(/\s+/).filter(Boolean);
    if (refs.length > 0 &&
        refs.every((ref) => ids.has(ref))) {
      const name = refs
        .map((ref) => elements[ids.get(ref)].text.trim())
        .join(" ").trim().toLowerCase();
      if (name) return name;
    }
    return "";
  };

  for (let elIndex = 0; elIndex < elements.length;
      elIndex++) {
    const el = elements[elIndex];
    if (el.custom) continue; /* counted, not judged */
    const { attrs } = el;

    /* Role tokens. */
    if (el.roleTokens !== null) {
      counts.roleAttributes += 1;
      if (el.roleTokens.length === 0)
        bump("unknown-role");
      for (const token of el.roleTokens) {
        if (ABSTRACT_ROLES.has(token))
          bump("abstract-role");
        else if (!KNOWN_ROLES.has(token))
          bump("unknown-role");
        else roleNames.add(token);
      }
      if (el.explicit && el.explicit === el.implicit &&
          el.explicit !== "presentation" &&
          el.explicit !== "none")
        bump("redundant-role");
    }

    /* Aria attributes. */
    for (const [name, value] of attrs) {
      if (!name.startsWith("aria-")) continue;
      counts.ariaAttributes += 1;
      ariaNames.add(name);
      if (!KNOWN_ARIA_ATTRIBUTES.has(name)) {
        bump("unknown-aria-attribute");
        continue;
      }
      if (valueInvalid(name, value))
        bump("aria-value-invalid");
      const presentation = el.role === "presentation" ||
        el.role === "none";
      if (!GLOBAL_ARIA_ATTRIBUTES.has(name) &&
          !presentation &&
          !(ATTRIBUTE_ROLES[name] || []).includes(el.role))
        bump("aria-attribute-inapplicable");
    }
    if (attrs.has("aria-label") &&
        !nonEmpty(attrs.get("aria-label")))
      bump("aria-label-empty");
    if (NAMING_PROHIBITED_ROLES.has(el.role) &&
        (nonEmpty(attrs.get("aria-label")) ||
          nonEmpty(attrs.get("aria-labelledby"))))
      bump("naming-prohibited");

    /* Value range coherence. */
    const num = (name) => {
      const v = normToken(attrs.get(name));
      return v !== "" && Number.isFinite(Number(v))
        ? Number(v) : null;
    };
    const vMin = num("aria-valuemin");
    const vMax = num("aria-valuemax");
    const vNow = num("aria-valuenow");
    if ((vMin !== null && vMax !== null && vMin > vMax) ||
        (vNow !== null && vMin !== null && vNow < vMin) ||
        (vNow !== null && vMax !== null && vNow > vMax))
      bump("aria-value-range");

    /* References. */
    for (const name of REFERENCE_ATTRIBUTES) {
      if (!attrs.has(name)) continue;
      const refs = attrs.get(name).trim()
        .split(/\s+/).filter(Boolean);
      if (refs.length === 0) {
        if (name !== "aria-activedescendant")
          bump("aria-reference-empty");
        continue;
      }
      for (const ref of refs) {
        counts.references += 1;
        if (!ids.has(ref)) {
          counts.danglingReferences += 1;
          bump("aria-reference-dangling");
        }
      }
    }

    /* Hidden / live inventory + focusable conflict. */
    if (normToken(attrs.get("aria-hidden")) === "true")
      counts.ariaHiddenElements += 1;
    const live = normToken(attrs.get("aria-live"));
    if (live === "polite" || live === "assertive" ||
        ["alert", "log", "marquee", "status", "timer"]
          .includes(el.role))
      counts.liveRegions += 1;
    if (el.ariaHiddenSubtree && el.focusable &&
        !el.hiddenSubtree)
      bump("aria-hidden-focusable");

    /* Presentation conflict. */
    if (el.explicit === "presentation" ||
        el.explicit === "none") {
      const globalAria = [...attrs.keys()].some((name) =>
        name !== "aria-hidden" &&
        GLOBAL_ARIA_ATTRIBUTES.has(name));
      if (el.focusable ||
          INTERACTIVE_ROLES.has(el.implicit) ||
          globalAria)
        bump("presentation-conflict");
    }

    /* Explicit-role required property / name. */
    if (el.explicit) {
      const required = REQUIRED_PROPERTIES[el.explicit];
      if (required &&
          required.some((name) => !attrs.has(name)))
        bump("role-required-property");
      if (NAME_REQUIRED_ROLES.has(el.explicit) &&
          !accessibleName(el)) {
        const fromContent =
          NAME_FROM_CONTENT_ROLES.has(el.explicit) &&
          nonEmpty(el.text);
        const nativeAlt = el.tag === "img" &&
          nonEmpty(attrs.get("alt"));
        const nativeLabel = attrs.get("id") &&
          labelFors.has(attrs.get("id"));
        const wrappedLabel = (() => {
          let p = el.parent;
          while (p !== -1) {
            if (elements[p].tag === "label") return true;
            p = elements[p].parent;
          }
          return false;
        })();
        if (!fromContent && !nativeAlt && !nativeLabel &&
            !wrappedLabel)
          bump("role-required-name");
      }
      const owned = REQUIRED_CHILDREN[el.explicit];
      if (owned) {
        let found = false;
        const visit = (idx) => {
          for (const child of elements[idx].children) {
            if (owned.includes(elements[child].role))
              found = true;
            else visit(child);
            if (found) return;
          }
        };
        visit(elIndex);
        if (!found) bump("role-required-children");
      }
    }
  }

  /* Landmark label duplicates. */
  const landmarkNames = new Map();
  for (const el of elements) {
    if (el.custom || !LANDMARK_ROLES.has(el.role))
      continue;
    if (el.hiddenSubtree || el.ariaHiddenSubtree)
      continue;
    counts.landmarks += 1;
    const name = accessibleName(el);
    if (!name) continue;
    const key = el.role + "\n" + name;
    const seen = (landmarkNames.get(key) || 0) + 1;
    landmarkNames.set(key, seen);
    if (seen > 1) bump("landmark-label-duplicate");
  }

  counts.distinctAriaAttributes = ariaNames.size;
  counts.distinctRoles = roleNames.size;
  const violations = RULES
    .filter((rule) => defects.get(rule) > 0)
    .map((rule) => ({ rule, count: defects.get(rule) }));
  return { counts, violations,
    ariaNames: [...ariaNames].sort(),
    roleNames: [...roleNames].sort() };
}

/* Split a page's violations into findings vs pinned
 * known-legacy. relPath is repo-relative ("site/...").
 * A pinned rule whose observed count differs from the
 * pin — including zero, i.e. the defect vanished and
 * the pin is stale — is a finding. Marker-scoped pins
 * bind only a page whose markup carries the marker;
 * without it the page is judged unpinned. Same
 * contract as A124. */
function applyKnownLegacy(relPath, violations, html) {
  const marker = KNOWN_LEGACY_MARKERS[relPath];
  const pins = marker && html !== undefined &&
      !marker.test(html)
    ? {}
    : KNOWN_LEGACY[relPath] || {};
  const observed = new Map(
    violations.map((v) => [v.rule, v.count]));
  const findings = [];
  let knownLegacy = 0;
  for (const rule of RULES) {
    const count = observed.get(rule) || 0;
    const pinned = pins[rule];
    if (pinned === undefined) {
      if (count > 0) findings.push({ rule, count });
    } else if (count === pinned) {
      knownLegacy += count;
    } else {
      findings.push({ rule, count, pinned });
    }
  }
  return { findings, knownLegacy };
}

function formatDetail(finding) {
  return "aria-semantics/" + finding.rule + ": " +
    finding.count + " occurrence(s)" +
    (finding.pinned !== undefined
      ? " (known-legacy pin is " + finding.pinned +
        "; pin stale or defect changed — investigate, " +
        "never re-pin to pass)"
      : "");
}

function walkHtml(dir) {
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir,
    { withFileTypes: true }); }
  catch { return out; }
  entries.sort((a, b) =>
    (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkHtml(p));
    else if (e.isFile() && e.name.endsWith(".html"))
      out.push(p);
  }
  return out;
}

function auditTree(rootDir) {
  const root = path.resolve(rootDir);
  const siteDir = path.join(root, "site");
  const findings = [];
  const summary = {
    arPages: 0, arElements: 0, arAriaAttributes: 0,
    arDistinctAriaAttributes: 0, arRoleAttributes: 0,
    arDistinctRoles: 0, arReferences: 0,
    arDanglingReferences: 0, arAriaHiddenElements: 0,
    arLiveRegions: 0, arLandmarks: 0,
    arForeignElements: 0, arCustomElements: 0,
    arKnownLegacy: 0,
  };
  const files = walkHtml(siteDir);
  summary.arPages = files.length;
  if (files.length === 0)
    findings.push({ check: "aria-semantics",
      path: "site",
      detail: "aria-semantics/inventory: " +
        "1 occurrence(s)" });
  const ariaNameSet = new Set();
  const roleNameSet = new Set();
  for (const file of files) {
    const rel = "site/" +
      path.relative(siteDir, file).split(path.sep)
        .join("/");
    let html;
    try { html = fs.readFileSync(file, "utf8"); }
    catch {
      findings.push({ check: "aria-semantics",
        path: rel,
        detail: "aria-semantics/inventory: " +
          "1 occurrence(s)" });
      continue;
    }
    const { counts, violations, ariaNames, roleNames } =
      auditPage(html);
    for (const name of ariaNames) ariaNameSet.add(name);
    for (const name of roleNames) roleNameSet.add(name);
    summary.arElements += counts.elements;
    summary.arAriaAttributes += counts.ariaAttributes;
    summary.arRoleAttributes += counts.roleAttributes;
    summary.arReferences += counts.references;
    summary.arDanglingReferences +=
      counts.danglingReferences;
    summary.arAriaHiddenElements +=
      counts.ariaHiddenElements;
    summary.arLiveRegions += counts.liveRegions;
    summary.arLandmarks += counts.landmarks;
    summary.arForeignElements += counts.foreignElements;
    summary.arCustomElements += counts.customElements;
    const applied = applyKnownLegacy(rel, violations,
      html);
    summary.arKnownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      findings.push({ check: "aria-semantics",
        path: rel, detail: formatDetail(finding) });
  }
  summary.arDistinctAriaAttributes = ariaNameSet.size;
  summary.arDistinctRoles = roleNameSet.size;
  findings.sort((a, b) =>
    a.path < b.path ? -1 : a.path > b.path ? 1
    : a.detail < b.detail ? -1 : a.detail > b.detail ? 1
    : 0);
  return { ok: findings.length === 0, summary, findings };
}

function main(argv) {
  let root = path.join(__dirname, "..");
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--json") json = true;
    else if (argv[i] === "--root" && argv[i + 1])
      root = argv[++i];
    else if (argv[i] === "--help" || argv[i] === "-h") {
      console.log("Usage: node " +
        "tools/aria-semantics-audit.js " +
        "[--root DIR] [--json]");
      return 0;
    } else {
      console.error("aria-semantics-audit: " +
        "unknown argument: " + argv[i]);
      console.error("Usage: node " +
        "tools/aria-semantics-audit.js " +
        "[--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("aria-semantics-audit: " +
      (result.ok ? "PASS" : "FAIL") + " (" +
      result.findings.length + " finding(s))");
    console.log("  html pages: " + s.arPages +
      "; elements: " + s.arElements +
      "; aria attributes: " + s.arAriaAttributes +
      " (" + s.arDistinctAriaAttributes + " distinct)" +
      "; role attributes: " + s.arRoleAttributes +
      " (" + s.arDistinctRoles + " distinct roles)" +
      "; references: " + s.arReferences +
      " (dangling: " + s.arDanglingReferences + ")" +
      "; aria-hidden elements: " +
      s.arAriaHiddenElements +
      "; live regions: " + s.arLiveRegions +
      "; landmarks: " + s.arLandmarks +
      "; foreign elements skipped: " +
      s.arForeignElements +
      "; custom elements: " + s.arCustomElements);
    console.log("  known-legacy pinned occurrences: " +
      s.arKnownLegacy);
    for (const f of result.findings)
      console.log("  [" + f.check + "] " + f.path +
        ": " + f.detail);
  }
  return result.ok ? 0 : 1;
}

if (require.main === module)
  process.exit(main(process.argv.slice(2)));

module.exports = {
  auditPage, applyKnownLegacy, auditTree, formatDetail,
  implicitRole, RULES, KNOWN_LEGACY,
  KNOWN_LEGACY_MARKERS, KNOWN_ARIA_ATTRIBUTES,
  GLOBAL_ARIA_ATTRIBUTES, ATTRIBUTE_ROLES, KNOWN_ROLES,
  ABSTRACT_ROLES, REQUIRED_PROPERTIES,
  REQUIRED_CHILDREN,
};

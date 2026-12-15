# Workspace organizer

A user can file a page without switching away from the task at hand. Moving an existing tile preserves its identity. Sending a search result, open tab or Dock item makes a reference. The underlying page stays open. Sweep and Close remain explicit actions.

## Choosing a layout

Three prototypes used the same 1440 × 900 viewport, Orbital dawn, five tabs, three destinations and two selected links.

| Direction       | What worked                                                                                                            | What broke down with repetition                                                                                             |
| --------------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Desktop gallery | Large spatial previews make a sparse desk easy to recognize.                                                           | Repeated clocks and wallpapers compete with the links. Finding the next desk requires scanning both axes.                   |
| Landscape index | A recognizable illustration and a strip of contents distinguish each destination. All names and landing areas line up. | An icon strip loses two-dimensional position. Hovering a workspace name in the desktop switcher provides a spatial preview. |
| Command strip   | The fewest eye movements when the user remembers the number of a destination.                                          | A long source list pushes destinations out of view and there is little room to compare them.                                |

The second direction keeps a 46% source pane and 54% destination pane. A single destination gets the available area for its spatial preview. Two or three rows share the available height. Longer lists scroll independently and a destination filter appears at five workspaces. Narrow windows stack the panes, except for short landscape windows. The creation target stays compact.

## Interaction contract

- Press a circle to select a row. Drag along the column to set a range. Reversing direction shrinks that range. Hold at the top or bottom to scroll, including past the first 80 results. Escape and pointer cancellation restore the original set and scroll position. Shift-click spans rows. The group control selects matching sites or folder siblings in the current filter.
- The selection survives switching between tabs and bookmarks. Review lets the user remove an entry and return to the same filter and list position. Hovering an unselected source locates matching URLs. Selecting items gives proposed additions priority.
- Press a destination number or click anywhere on the row to place the selection. With an input focused, use Alt and the number. Numbers correspond to visible destinations. The new workspace button also accepts drops.
- In Search, each link carries its own transfer action. The pointer and arrow keys share one selection. Alt+Enter opens the available destinations for that result. Use a number or the arrows and Enter. Escape returns to the query. Existing links are marked and skipped.
- Library search covers all folders. Clearing the query restores the previous folder and scroll position. Arrow keys navigate the grid, including offscreen items. Press / to refocus the search field. On touchscreens, swipe over titles to scroll or drag an icon to file a bookmark.
- In the switcher, plain arrows navigate and Shift+arrows reorder the focused workspace. During a drag the insertion marker moves independently of the buttons. Hover previews, drag previews and post-drop feedback must leave controls reachable.
- Workspace transfers and canvas moves share 20 in-memory undo records. Recheck item equality and original free cells before restoring. Undoing a newly created space requires that its name, landscape and remaining contents are unchanged. An undo that would overwrite a later edit is refused. Browser bookmark moves have a separate undo within the library.
- Up to 48 entries are eligible per transfer. Duplicate URLs, locked items and entries that cannot be placed stay at their source. Never persist a miniature or packed display layout.

## Design rationale

[Apple’s drag and drop guidance](https://developer.apple.com/design/human-interface-guidelines/drag-and-drop) informed the grab point and preview. The panel fades in with its final hit areas already active. Browsers apply clip paths to hit testing, so a clipped entrance can lose a fast first press. Native snapshots use a transient, rounded, isolated node. Stationary controls remain clickable through the effects. Honor reduced motion, increased contrast and reduced transparency.

[Linear’s design notes](https://linear.app/now/behind-the-latest-design-refresh) informed the quieter controls and distinct reading surfaces. The workspace toolbar uses the lightest glass. Menus, results and dialogs use denser material. Blue denotes an action or selection, green an open page and amber a duplicate. Selection also has a check mark. Theme tokens live in `style/glass.less` and wallpaper-specific contrast in `style/landscape.less`.

[Raycast’s action panel](https://manual.raycast.com/action-panel) and [a request from the Arc community](https://www.reddit.com/r/ArcBrowser/comments/1da6umy) informed the second action on a search result. [Things gestures](https://culturedcode.com/things/support/articles/2803582/) informed selection in a dedicated area. [Zen’s workspace code](https://github.com/zen-browser/desktop/blob/dev/src/zen/spaces/ZenSpaceManager.mjs), [the discussion of shared shortcuts](https://github.com/zen-browser/desktop/discussions/8389) and [Zen’s drag interaction](https://x.com/zen_browser/status/2029149869860946102) informed the distinction between persistent Dock pins and movable tiles.

## Persistence and verification

The optional workspace `stamp` is one of six names. Old records derive one from a stable ID without a storage write. New spaces prefer unused stamps. WebDAV carries the choice inside the existing workspace snapshot. Stamps identify workspaces independently of the wallpaper. The retired `landmarks` preset displays Orbital dawn.

Use the organizer, landmarks, quick-move, extension and workspace Playwright suites. Check the first animation frame, an interrupted range, duplicate items, repeated undo, a drag into the plus button, keyboard routing, ordering after reload, long titles in a narrow window and two devices synchronizing against the local WebDAV fixture.

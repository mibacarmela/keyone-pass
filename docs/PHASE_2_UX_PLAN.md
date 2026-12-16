# Phase 2 UX Plan — Premium Quick Access & Windows Integration

## Goals
- Make credential retrieval faster than opening the main vault.
- Keep the experience keyboard-first, calm, and trustworthy.
- Preserve the existing KeyOne Pass visual identity (navy/blue/white, Inter, restrained motion).
- Never expose secrets by default.

## Primary Flow (Quick Access)
1. User presses `Ctrl+Shift+V` anywhere in Windows.
2. KeyOne Pass opens a compact always-on-top Quick Access window (dedicated route/mode).
3. Search input receives focus automatically.
4. User types system/site/username/category/tag.
5. Results update instantly (local, in-memory filtered after unlock).
6. User selects an account (Arrow keys / mouse).
7. User copies username/password or triggers secure paste.
8. Window closes (Esc or after paste) and focus returns to previous app.

Target: find-and-use in under 5 seconds for a known credential.

## Window Model
- **Main window**: existing full app shell.
- **Quick Access mode**: same Wails application window switched to compact, frameless-feeling, always-on-top floating mode (Wails v2 single-window constraint). 
  - Size: 760x520 (compact), centered on active monitor.
  - Always on top while active.
  - No taskbar clutter beyond existing app.
  - Restored to main mode when user chooses "Open KeyOne Pass".
- Rationale: real Windows window, real hotkey/tray/clipboard integration; avoids unsupported Wails multi-window complexity while keeping one secure process.

## Visual Structure
### Top (fixed)
- Left: KeyOne shield mark + "KeyOne Pass" + "Quick Access" label.
- Center/right: search input (autofocus) with magnifier icon and clear button.
- Right: lock status pill, shortcut hint (`Ctrl+Shift+V`), close button.

### Body (scrollable)
- When query empty:
  - "Favorites" section (max 5).
  - "Recently used" section (max 8).
  - "Suggested" (most accessed) when available.
- When query present:
  - "Results" list grouped by title/system when multiple accounts exist.
  - Each row: favicon/initial avatar, title, username (masked context only), category badge, favorite star, last-used hint.
  - Multi-account systems render as an expandable group with distinct account rows.
- Right/detail action pane (or inline actions on selected row):
  - Selected credential summary (no password shown).
  - Actions: Copy username, Copy password, Paste password, Open website.

### Footer (fixed)
- Keyboard hints: `↑↓` navigate, `Enter` select, `Ctrl+C` copy password, `Ctrl+Shift+Enter` paste, `Esc` close.
- Subtle trust note: "Passwords stay local. Clipboard clears automatically."

## Interaction States
1. **Initial**: empty query, favorites/recent shown, first item selected.
2. **Search active**: query highlighted, results update instantly.
3. **Results available**: selection visible, actions enabled.
4. **No results**: calm empty state with query echo and "Open vault" action.
5. **Multiple accounts**: grouped rows; selected account explicit.
6. **Credential selected**: detail/actions visible; password never displayed.
7. **Copy success**: inline toast/pill "Password copied — clears in 20s" (auto-dismiss).
8. **Paste success**: "Pasted securely" confirmation; window hides.
9. **Vault locked**: lock icon, message, master-password inline unlock (no credential data).
10. **Session expired / auto-locked**: same as locked with reason "Locked after inactivity".
11. **Clipboard unavailable**: error toast + fallback instructions.
12. **Application error**: non-sensitive error message, retry action.

## Keyboard Model
- `Ctrl+Shift+V`: toggle Quick Access (global).
- `Escape`: clear search if present; else close Quick Access.
- `ArrowUp/ArrowDown`: move selection.
- `Enter`: select/open action pane (or copy password when configured).
- `Ctrl+Enter`: copy password.
- `Ctrl+Shift+Enter`: paste password into previous app.
- `Ctrl+U`: copy username.
- `Tab/Shift+Tab`: move among search/results/actions.
- `Alt+O`: open website.

## Visual Tokens (reuse Phase 1)
- Colors: navy `#14243A`, blue `#246BCE`, bg `#F5F7FA`, surface `#FFFFFF`, border `#E5EAF0`.
- Radius: 6px controls, 10px panels.
- Motion: 120-180ms ease-out, opacity/translate only; respect reduced-motion.
- Typography: Inter 11/12/13/14/16/20.
- Focus: 2px blue/20 ring, always visible.

## Micro-interactions
- Window appear: 120ms fade + 4px translateY.
- Result hover/selection: background tint `text/[0.03]`.
- Copy feedback: button label swaps to "Copied" with check icon for 1.5s.
- No bouncy/flashy animation.

## Accessibility
- All actions keyboard reachable.
- Icon buttons labeled (`aria-label`).
- Live region for copy/paste/lock feedback (`aria-live="polite"`).
- Contrast AA on text.
- Focus trap within modal-like quick access mode.

## Non-goals (Phase 2)
- No cloud sync, no sharing, no browser extension.
- No password reveal by default in quick access (copy/paste only; reveal in main vault).
- No global auto-type scripting beyond controlled paste.

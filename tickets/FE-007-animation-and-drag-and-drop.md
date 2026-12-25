# FE-007: Animation and Drag and Drop

**Status**: 📋 Backlog. The library choices below need Aron's yes before they are built.
**Assignee**: Unassigned
**Priority**: Medium
**Created**: 2026-12-24
**Updated**: 2026-12-24
**Related**: [FEAT-037: Forms](./FEAT-037-forms.md), [FEAT-020: Custom fields](./FEAT-020-custom-fields-eav.md), [FEAT-032: File browser](./FEAT-032-file-browser-ui.md), [FEAT-003: Feature flags](./FEAT-003-feature-flags.md), [FEAT-008: Permissions builder](./FEAT-008-permissions-builder.md), `docs/claude/HOOKS.md` (*Ordered List*)

---

## The ask

Aron, 2026-12-24:

> "We probably need an animation library… the animation stuff is something to not just tear out. We're trying to provide a nice, comprehensive package."

> "I think it'd be good to have a good drag-and-drop library, honestly, but we could add tickets for those… Nothing needs this right now, I think."

## What exists today

- `packages/ui` depends on `tailwindcss-animate`, but no stylesheet loads it. `DropdownMenu` is the only component using its classes (`animate-in`, `fade-in-0`, `zoom-in-95`), and they produce no CSS, so the menu opens and closes without animating.
- `Modal` waits for a closing animation before it unmounts, and `ResponsiveDrawer` is a `Modal`. A dialog with fields is mounted only while it is open (`{isModalOpen && <CreateTokenModal … />}`), so it still disappears at once.
- No component uses drag and drop.
- The API side of reordering is done. The `orderedList` hook keeps positions dense, so moving a row is one update to its `position`. Only `Contact` is registered.

## Room to leave now

These cost nothing while the skeleton and dialog work is being written, and are expensive to change afterwards. None needs a library.

| Where | What | Why |
|---|---|---|
| Skeleton wrapper | The same element stays on the page from loading to loaded; the state is an attribute on it | A fade can be added in CSS. A swapped element is gone before it can fade |
| Skeleton wrapper | A background refetch does not bring back the skeleton or the error card once there is data | Live updates would remove a row while it is being dragged |
| Saves | A failed save leaves the content in place | A dragged row moves at once, and has to go back if the save fails |
| `Modal`, `ResponsiveDrawer` (done) | Ariakit's `unmountOnHide`, not an early `return null` | Ariakit waits for the closing animation, then unmounts |

## Part 1: animation

**When:** with the design system, once the accessible dialogs are merged. They are its first real users.

- [ ] Replace `tailwindcss-animate` with `tw-animate-css`
- [ ] Shared durations and easings in `theme.css`
- [ ] `motion-safe:` on every enter and leave class, so people who ask for reduced motion get none
- [ ] `DropdownMenu`, `Modal`, `ResponsiveDrawer` and the select popovers use them
- [ ] Dialogs with fields take `isOpen` and keep their fields in a child of `Modal`, so they can animate closed and still open empty
- [ ] A section in `docs/claude/FRONTEND.md`

**Why `tw-animate-css`:** it is the Tailwind 4 version of what we have, with the same class names, and it is only CSS. In a scratch build with Tailwind 4.3.5 it made the dropdown's classes work for about 0.5 KB gzipped. `tailwindcss-animate` also still works, but its last release was in August 2023.

```tsx
<Dialog
  open={isModalOpen}
  onClose={onClose}
  unmountOnHide
  className={cn(
    'motion-safe:data-[enter]:animate-in motion-safe:data-[leave]:animate-out',
    'data-[enter]:fade-in-0 data-[leave]:fade-out-0',
  )}
>
```

**Not now:** a JavaScript library such as Motion. It earns its place when something has to animate that CSS cannot do well, such as an element changing shape between two screens.

## Part 2: drag and drop

**When:** with the first screen that orders things by hand. That is most likely form fields (FEAT-037) or custom fields (FEAT-020). Feature flag variants (FEAT-003), moving files (FEAT-032) and the permissions editor (FEAT-008) would follow. It needs the skeleton work first, for the refetch and failed-save rows above.

- [ ] Choose the library by building that first screen's list on both candidates
- [ ] One sortable list in `packages/ui` that wraps the library, so no page imports it directly
- [ ] It works from the keyboard and announces moves to screen readers
- [ ] A drop is one `position` update; the row goes back if the save fails

| Candidate (npm, 2026-12-24) | For | Against |
|---|---|---|
| `@dnd-kit/react` 0.5.4 | Keyboard support, screen reader messages and sortable lists built in | Not yet 1.0; about 39 KB gzipped with sorting |
| `@atlaskit/pragmatic-drag-and-drop` 4.0.2 | Stable; about 8 KB gzipped for its core | Uses the browser's own drag, so keyboard moves and the sortable list are ours to build |

The older `@dnd-kit/core` 6.3.1 has had no release since December 2024. The lean is `@dnd-kit/react`, because the keyboard support is the hard part to get right.

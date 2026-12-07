# Style notes: dark charcoal with lime accent

Deliverable 4 of the UI style prompt. Nothing here has been checked on a device yet; contrast figures are computed and asserted in `__tests__/ui/theme.test.ts`.

## Token values changed after contrast checks

| Token | Style prompt | Now | Why |
|---|---|---|---|
| Light accent as text (`accentText`, `accentStroke`) | `#5E7A00` | `#465C00` | The original was 4.2:1 on raised rows and lower on the lime tint; 4.5:1 is the minimum for text. |
| Light accent tint (`accentSoft`) | not specified | `rgba(70,92,0,0.12)` | Derived from the darkened accent so accent text stays readable on it. |
| Inactive tab labels | `text.disabled` `#6B6D76` | `textInactive` `#A3A5AE` | `#6B6D76` is about 3.4:1 on the base background. An unselected tab is usable, not disabled, so it needs 4.5:1. `textDisabled` is kept for genuinely disabled controls. |
| Progress fills and ring strokes in light | lime `#D6FF5C` | `accentStroke` `#465C00` | Lime on a white card is about 1.1:1 and cannot be seen. Dark theme keeps lime. |
| Light `track` | not specified | `#D5D8CE` | Chosen for the light theme; the style prompt gave a dark value only. |
| Light `danger`, `caution` | dark values only | `#B3261E`, `#7A5200` | The dark-theme values fail on white. |

Unchanged but worth knowing: the dark `track` (`#44464F`) is under 3:1 against the cards. It is treated as decorative, because the lime fill carries the value and every bar and ring has a text label.

## Tokens added beyond the style prompt

`accentText`, `accentStroke`, `textInactive`, `outline` (3:1 outlines for badge shapes), `cautionSoft`, `scrim`, `textOnImage`, `bgOnImage`, `onAccentSoft`, `shadow`, `radius.small` (12), and a `button` type style (16 / 600).

The tokens file is `src/ui/theme/tokens.ts` and components live in `src/ui/components/`, not `theme/` and `components/ui/` as the style prompt names them, because phase 1 had already established `src/ui/`.

## Conflicts with the master prompt

1. **Tabs.** Master prompt section 10 lists five tabs including Profile. The style prompt moves Profile to the Today header avatar to make room for the "+" button. Built as the style prompt says: Today, Progress, [+], Calm, Learn. Say so if Profile should stay a tab.
2. **Grade badges.** The style prompt suggests telling grades apart by fill (solid lime, outline, dashed). The master prompt requires shape and letter, not colour alone. Both are applied: each grade has its own shape, its own fill style and its letter.
3. **Today header.** The style prompt puts a round icon button on the right. Nothing real exists for it yet, so it is left out rather than faked.
4. **Today numbers and "Up next".** These need habits, routine runs and check-ins from phases 3 to 7. The real screen shows zeros and plain empty states; the populated look is in the Style gallery only.
5. **"What the label says" on routine detail.** That row applies to treatment presets. The massage reference screen has no such row.
6. **Routine detail content.** The master prompt forbids showing study force numbers, and the database's study text for the first massage study also names a device brand. The "About the evidence" row is therefore shown as "Not built yet" until phase 4 decides which study fields are safe to show.
7. **Evidence grade on the stress routine.** `wind_down` has `hair_claim_allowed: false`, so it shows no hair evidence grade.

## Open points

- The "+" sheet rows and the "Start session" button are present but marked "Not built yet"; they do nothing.
- Three steps in each press-pinch-stretch routine show as "Step 2", "Step 3", "Step 4" because the database has no display label for them (`TODO(content)`).
- The massage routines take their grade from the `scalp_massage` evidence entry. The database does not link them explicitly; this is inferred from `routine_templates`.
- The Style gallery is unreachable in release builds but its code is still bundled.
- Icons must be imported from `src/ui/icons.ts`. Importing from the icon package root pulls in the whole set.

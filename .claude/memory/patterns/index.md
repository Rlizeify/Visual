# Patterns

## Canvas Performance Requires Pre-allocation
**Observed**: Oscilloscope and Visualizer components; commits c7ce384, c162144
**Pattern**: Canvas-based rendering (oscilloscope, particles) hits performance issues when allocating arrays per frame. Ring buffers and pre-allocated particle pools solve it.
**Response**: Always use pre-allocated data structures for animation loops. Never allocate in requestAnimationFrame callbacks.

## Audio-Gated Cycling: Two Intervals, Not One
**Observed**: Butterchurn auto-shuffle (`VisualizerEngine.ts`, 2026-05-30)
**Pattern**: When an action should fire on a coarse interval but be conditioned on a fast-changing predicate (audio silence, network reachability, focus state), don't bake the predicate into one slow tick. Use **two** intervals: a fast poller (500ms) that updates a timestamp (`lastNonSilentMs`), and a slow ticker at the action cadence that consults the timestamp. The slow tick stays simple; the fast tick stays cheap.
**Response**: For Butterchurn, `startSignalPoll()` (500ms) updates `lastNonSilentMs` when `getCurrentSignalLevel() > SILENCE_THRESHOLD`. `startCycleTimer()` (N seconds) skips the advance if `Date.now() - lastNonSilentMs > SILENCE_GATE_MS`. Manual advance resets the timestamp + restarts the cycle so the user-initiated action isn't second-guessed. Same shape would apply to "only sync when foreground", "only ping when online", etc.

## Multi-Bundle Library Merge with Curated-Wins Precedence
**Observed**: Butterchurn presets (`VisualizerEngine.ts` `mergePresets()`, 2026-05-30)
**Pattern**: When extending a curated set with bulk additions, key collisions are inevitable. Spread merge with rightmost-wins semantics — put the curated bundle last. Library grows ~5x without breaking display names already cached in `presetKeys`, `selectedPreset` localStorage, or admin tooltip rows.
**Response**: `{...nonMinimal, ...MD1, ...extra2, ...extra, ...main}`. Same shape applies to any "expand defaults without breaking overrides" merge — env-var loading, theme registries, locale fallback chains.

## User-Editable Content via public/ Markdown
**Observed**: Obsession manifesto (`web/public/manifesto.md`,
`Amor.tsx`, 2026-05-26)
**Pattern**: For prose that the project owner wants to edit without
opening code or running a new Claude Code session, store it as a
standalone `.md` under `web/public/`, fetch at runtime from the
served root (`/<file>.md`), and parse inline with a 30-line
regex-based parser (no markdown library). Cache parsed result in
module scope so revisits don't refetch.
**Response**: Use for any future text content — quote pools,
additional manifestos, copy blocks. Parser conventions for the
current implementation: `# Heading` → title, `*line*` (whole line
wrapped) → subtitle, other lines → paragraphs, inline `*word*` →
`<em>`. Show a loading state during fetch, an error state on
failure (referencing the file path so Stone knows what to fix).
Do NOT pull in `react-markdown` or similar — the format is tiny and
hand-rolled keeps deps lean. Add a comment at the top of the
consuming component pointing at the markdown file path so the
editing workflow is discoverable.

## Features that need user setup before showing any result
**Seen**: 2026-10-28 (/investing grid hidden until dates + levels added)
A view that renders nothing until the user configures inputs reads as
"broken". Ship defaults that show a result immediately and label them
as defaults; let user config override.

## knip Needs the api/ Entry Points

knip run with only `src/main.tsx` as entry flagged `src/scoring/connectors/*`
as orphans, but `api/_handlers/cron/recompute.ts` imported them. Seen twice
(v1 + v2 audits). Always pass `api/index.ts` and `api/cron.ts` as entries
before trusting "unused file" output.

## Rules That Matter Are Tests
Fonts, colors and the CSP hash each drifted at least twice while they were
only written down. If a rule can be checked by reading files, put it in
`styles.test.ts` (or next to the code) so the build fails instead.

## Return the Reason, Not Just the Sentence
SQL that produces text for people also returns which rule produced it. Code
that matches wording breaks the next time the wording improves.

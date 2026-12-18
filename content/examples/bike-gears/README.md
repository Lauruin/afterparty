# Example deck: How bicycle gears work

A small, self-made presentation (14 slides, 16:9, English) used as test input for
the ingest pipeline and as the source of the example quiz pack. It contains a title
and agenda slide, a labelled vector diagram (separate text labels), a process, a
table, a bar chart, key-term slides, a recommendation slide, a two-step build
(slides 10 and 11 are the same slide, the first with 2 of 4 bullets) and a closing slide.

## License

Self-made for this project and released under CC0 (public domain). No third-party
content or fonts (standard Helvetica only).

## Rebuild

```sh
pnpm example:build
```

This runs `build.ts`, which draws `deck.pdf` with pdf-lib (vector shapes and real text,
no browser needed).

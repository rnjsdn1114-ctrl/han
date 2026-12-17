# HAN repository working rules

- Do not open, read, parse, index, summarize, or otherwise load files under `results/` unless the user explicitly asks to inspect simulation outputs.
- Treat JSON files under `results/` as generated simulation artifacts. Preserve local copies; do not delete, move, overwrite, or regenerate them unless explicitly requested.
- Do not inspect or modify binary assets under `docs/img/` unless the user explicitly asks.
- Keep changes limited to the files requested. Do not modify game code under `js/`, `css/`, `tools/`, or `index.html` during repository housekeeping.
- Before any cleanup of generated data, verify that the archive branch exists and contains the intended snapshot.

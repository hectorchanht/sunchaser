# Rulings and what guards them

One line per ruling: the ruling (who, when, commit) → the test or written rule that fails or applies if it breaks.

- **JadeFall series name first**, game name after, in title, og/twitter title, manifest name/description and README (Hector 2026-11-30, `3145d47`) → `tests/series-name.test.mjs` (`npm --prefix tests run test:series-name`; also in `npm test`). Proven 2026-12-29: 9 of 9 deliberate breaks fail it (each surface reversed or its label dropped, title commented out, second title). CI does not run it (`dawn-publish.yml` only checks publishing), so run it before pushing any change to these files.

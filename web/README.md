# Web app

The browser app for AULA keyboards. See the [project README](../README.md) for what it does.

```sh
bun install
bun dev
bun test
```

## Adding a keyboard

Everything that differs between keyboards is in `src/lib/models.ts` (its codes, strips and factory settings), `src/lib/layout.ts` (its keys), `src/lib/colorways.ts` (the colours it's sold in) and `src/scene/geometry.ts` (its case). Then give it a page in `src/app/(guides)`, listed in `src/lib/site.ts`, and a row in the tables of `/supported` and the project README.

## How it's checked

The app was made by reverse-engineering AULA's stock firmware and its controller software. So the tests also run the real thing: [AULA's firmware in an emulator](test/firmware/README.md) has to understand what the app sends, act on it, save it and give it back, and only its settings may change.

They also rebuild the official driver's USB frames from captures of it, and run the connection code against a simulated dongle that repeats, drops and rejects packets. The lighting effects are a port of the firmware's own code, speeds included, and are compared with pictures recorded from the firmware in an emulator. See [How the effects run](../docs/PROTOCOL.md#how-the-effects-run).

GitHub runs lint, types, tests and the build on every pull request, and `main` only takes ones that pass.

## Screenshots

With `bun run build && bun run start` running and Google Chrome installed:

```sh
bun run capture
```

## Command line study

`/ascii` is a second interface over the same state and USB code: one command line, and a keyboard drawn in characters that previews a line before you run it. It is a design study for the coming terminal app, not complete. The code is in `src/poc/ascii`.

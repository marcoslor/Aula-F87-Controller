# Web app

The browser controller for the AULA F87 Pro. See the [project README](../README.md) for what it does.

```sh
bun install
bun dev
bun test
```

## How it's checked

The tests rebuild the official driver's USB frames from captures of it, and run the connection code against a simulated dongle that repeats, drops and rejects packets. The lighting effects are a port of the firmware's own code, speeds included, and are compared with pictures recorded from the firmware in an emulator. See [How the effects run](../docs/PROTOCOL.md#how-the-effects-run).

## Screenshots

With `bun run build && bun run start` running and Google Chrome installed:

```sh
bun run capture
```

## Command line study

`/ascii` is a second interface over the same state and USB code: one command line, and a keyboard drawn in characters that previews a line before you run it. It is a design study for the coming terminal app, not complete. The code is in `src/poc/ascii`.

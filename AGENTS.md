# AGENTS.md

## Cursor Cloud specific instructions

### Project overview

AULA Keyboard Software is an open-source, browser-based controller for AULA keyboards. It isn't about one model: it knows the F75, F87, F87 Pro and F99, and will grow. Keep names, copy and code general, and put what differs between keyboards in `web/src/lib/models.ts`. The repo has three components:


| Component      | Path          | Purpose                                                                                                                                                                           |
| -------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Web app**    | `web/`        | Next.js 16 (React 19, Tailwind 4) browser-based controller using WebHID API                                                                                                       |
| **Python CLI** | `python-cli/` | Older CLI for the F87 and F87 Pro, using `hid` (libhidapi)                                                                                                                        |
| **Captures**   | `captures/`   | pcapng by provenance: `windows-npcap-wireshark/` (native Windows + Npcap + Wireshark), `macos-host-wireshark-vm/` (Wireshark on macOS host, Windows VM); see `captures/README.md` |


### Web app (primary service)

- **Package manager**: Bun (lockfile is `web/bun.lock`). Run `bun install` in `web/`.
- **Dev server**: `bun run dev` in `web/` → [http://localhost:3000](http://localhost:3000)
- **Lint**: `bun run lint` in `web/` (runs ESLint 9 flat config).
- **Test**: `bun test` in `web/`. Protocol tests compare against frames captured from the OEM driver (`src/lib/hid/__fixtures__/oem.json`), and `test/firmware` runs the app against AULA's own firmware in an emulator. `bun run test:browser` does that in a real Chrome.
- **Layout**: `src/lib/hid` protocol and transport, `src/lib/effects.ts` LED simulation (a port of the firmware, keep it in step with `docs/PROTOCOL.md`), `src/lib/tone.ts` colour matching, `src/scene` the three.js keyboard, `src/state` draft and store, `src/ui` interface.
- **Build**: `bun run build` in `web/` (production build via Turbopack).
- **No backend or database** — the web app is entirely client-side. All keyboard communication happens via the browser's WebHID API.
- **WebHID requires Chrome/Edge** — Firefox and Safari do not support it. All UI functionality works without hardware.
- **Never send firmware, bootloader or ISP commands to a keyboard.** Only the settings commands in `src/lib/hid/protocol.ts`.
- **Adding a keyboard**: see `web/README.md`.

### Python CLI

- Install deps: `pip install -r python-cli/requirements.txt` (just the `hid` package).
- Run: `python python-cli/aula_f87.py --help` to verify. Actual keyboard commands require a connected AULA F87 via USB.
- On macOS, `brew install hidapi` is also needed.

### Gotchas

- `main` only takes pull requests whose `build` check (`.github/workflows/check.yml`) passes.
- The browser keeps settings under `aula-f87-pro`, and profile files say `format: aula-f87-pro`. Both names are from before other keyboards. Changing them loses people's settings.
- The `vercel.json` in `web/` uses Bun. Always use `bun` commands, not `npm`.
- Next.js 16 uses `reactCompiler: true` in `next.config.ts` — this requires `babel-plugin-react-compiler` (already in devDependencies).
- `docs/PROTOCOL.md` is based on the OEM binary. `python-cli/` still follows an older, partly wrong reading of the protocol; see the Corrections table there.

### Conventional Commits

All commits must follow [Conventional Commits](https://www.conventionalcommits.org/) format:


| Prefix      | Use for                                           |
| ----------- | ------------------------------------------------- |
| `feat:`     | New features                                      |
| `fix:`      | Bug fixes                                         |
| `docs:`     | Documentation changes                             |
| `chore:`    | Maintenance, tooling, dependencies                |
| `refactor:` | Code refactoring without behavior change          |
| `test:`     | Adding or updating tests                          |
| `style:`    | Code style changes (formatting, semicolons, etc.) |


Examples:

- `feat: add debounce setting to CLI and webapp`
- `fix: debounce write reliability`
- `docs: update README with debounce examples`

## Learned User Preferences

- CLI-driven animations must keep normal keyboard typing functional while the animation is playing; if streaming blocks key input, redesign the approach instead of accepting it.
- Keep documentation scoped by product surface: preserve the CLI README for CLI details and use a project README for repo-wide web app plus CLI documentation.
- Keep docs and screenshot tooling out of the web app runtime/build dependency graph so Vercel/Next builds are not affected by README asset generation.
- Web app state should reset cleanly when the current HID device disconnects, including stopping animation loops and clearing connected UI state.

## Learned Workspace Facts

- Debounce is config byte `0x03`; values 0-4 map to 1-5 ms.
- Sleep timer is config byte `0x18` in 30-second units; 0 is never.
- The wired AULA F87 identifies as `0x258A:0x010C`; the 2.4 GHz wireless receiver identifies as `0x3554:0xFA09` and exposes vendor HID pages `0xFF02` and `0xFF04`.
- Wired OEM animation protocol uses 520-byte Feature Reports (Report ID `0x06`, cmd `0x08`) with 126 LEDs in interleaved RGB at ~20 fps, sent as SET_REPORT control transfers to interface 1.
- Wireless (2.4 GHz) OEM animation protocol uses 20-byte Report `0x13` (cmd `0x88`) sent as SET_REPORT Output Report control transfers; in WebHID use `sendReport(0x13, 19-byte body)`, not wired Feature Reports.
- Wireless `0x88` data encoding groups LEDs by color: `(R, G, B, count, index1..indexN)` — replay of captured frames works, but synthesized encoding still needs validation.
- Raw `libusb_control_transfer` via ctypes (bypassing pyusb's auto interface claiming) sends frames without detaching the macOS kernel HID driver, keeping keyboard input functional during CLI animations and avoiding the need for sudo on wired.
- OEM self-define mode is per-key color control, and effect id `0`/OFF should still be applicable as a real keyboard effect.

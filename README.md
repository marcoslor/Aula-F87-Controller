<div align="center">

# AULA Keyboard Software

**Set up your AULA keyboard from the browser, on Mac, Windows or Linux. No driver to install.**

Works with the F75, F87, F87 Pro and F99, and [more are coming](#what-it-supports).

[**Open the app**](https://aula-keyboard-software.vercel.app)

<a href="https://buymeacoffee.com/marcoslor"><img src="https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black" alt="Buy me a coffee"></a>

<img src="docs/screenshots/light.png" width="900" alt="AULA keyboard software: a 3D keyboard running the Blossom effect, with every effect to choose from below it">

</div>

## What you can do

- **See it before you save it.** A 3D copy of your keyboard plays every effect the way the real one does.
- **Paint each key**, or start from one of 78 ready-made designs.
- **Set all the lights at once** with scenes: keys, badge strip and side lights.
- **Change what any key does**, including with Fn held.
- **Record macros**, or type the text you want one to write.
- **Keep profiles**, export them to a file, and undo anything.
- **Match the colours** on screen to the ones your switches really show.

| Paint | Scenes |
|:---:|:---:|
| <img src="docs/screenshots/paint.png" alt="Painting keys, with ready-made designs and a colour picker"> | <img src="docs/screenshots/scenes.png" alt="Choosing a scene that sets the keys, badge strip and side lights"> |
| **Keys** | **Macros** |
| <img src="docs/screenshots/keys.png" alt="Changing what keys do while Fn is held"> | <img src="docs/screenshots/macros.png" alt="A macro that types Hello, one bar for each press"> |

Pick your keyboard and its colour, and the 3D one looks like yours. This is a Sea Salt Blue F75:

<img src="docs/screenshots/f75-lit.png" width="900" alt="A Sea Salt Blue F75 in 3D, with its knob and light strip">

## Get started

1. Open **[aula-keyboard-software.vercel.app](https://aula-keyboard-software.vercel.app)** in Chrome or Edge on a computer. Firefox and Safari can't talk to keyboards.
2. Plug in the 2.4 GHz dongle, or pair the keyboard over Bluetooth. The dongle is faster.
3. Press **Connect keyboard** and pick yours. The app sees which model it is. Then start changing things. Nothing reaches the keyboard until you press **Save**.

Not showing up? See [keyboard not detected](https://aula-keyboard-software.vercel.app/not-detected). On Linux, the keyboard needs [a udev rule](https://aula-keyboard-software.vercel.app/linux) first.

No keyboard at hand? Everything except saving works without one.

## Is it safe?

We worked out how these keyboards talk by reverse-engineering AULA's stock firmware and its own controller software. The app sends the same kind of settings that software does, and **never touches the firmware**.

So that it doesn't break anyone's keyboard, every change is [tested automatically against AULA's own firmware](web/test/firmware/README.md), running in an emulator. The tests check that the firmware understands what the app sends, keeps it, and that nothing but its settings is written. Nothing reaches `main` without passing them.

That firmware is the F87's, over the 2.4 GHz dongle. [What it supports](#what-it-supports) says which keyboards have been tried for real.

Your settings stay in your browser, with no account.

## What it supports

✅ Supported, used with a real keyboard · 🟡 Not tested, should work · 🔵 Soon · ❌ Not supported

| | Status | |
|---|---|---|
| **F87 Pro**, 2.4 GHz dongle | ✅ Supported |  |
| **F87 Pro**, Bluetooth | ✅ Supported | Slower to connect |
| **F87 Pro**, USB cable | 🟡 Not tested |  |
| Mac | ✅ Supported |  |
| Windows | 🟡 Not tested |  |
| Linux | 🟡 Not tested | Needs [a udev rule](https://aula-keyboard-software.vercel.app/linux) |
| Firefox, Safari, phones | ❌ Not supported | They can't talk to keyboards |
| **F75** | 🟡 Not tested |  |
| **F87** | 🟡 Not tested | Tested with [its firmware](web/test/firmware/README.md), not a real one |
| **F99** | 🟡 Not tested |  |
| F87 TK, F65, F99 Pro | 🔵 Soon |  |
| F87 Pro V2 | ❌ Not supported | Use [AULA HUB](https://www.aulastar.com/aula-hub/) |
| F75 Max | ❌ Not supported | Use [AULA HUB](https://www.aulastar.com/aula-hub/) |
| F108 Pro, F108 Pro V2 | ❌ Not supported | Use [AULA HUB](https://www.aulastar.com/aula-hub/) |
| Magnetic (HE) keyboards | ❌ Not supported | Use [AULA HUB](https://www.aulastar.com/aula-hub/) |

Some other AULA keyboards show up in the browser's list because they share the same USB IDs. The app checks the model and won't change anything on them.

Tried something that isn't tested? [Tell us how it went](https://github.com/marcoslor/aula-keyboard-software/issues).

## Compared with AULA's Windows software

| | This app | AULA's |
|---|:---:|:---:|
| Runs on | Chrome or Edge | Windows |
| Nothing to install | ✅ | ❌ |
| 2.4 GHz dongle | ✅ | ✅ |
| Bluetooth | ✅ | ❌ |
| USB cable | 🟡 | ✅ |
| Lighting effects | 14 | 14 |
| Reverse an effect's direction | ✅ | ❌ |
| Color each key | ✅ | ✅ |
| Ready-made key designs | 78 | ❌ |
| Side lights and badge strip | ✅ | ❌ |
| Match colors to your switches | ✅ | ❌ |
| Music and animated lighting | ❌ | ✅ |
| Remap keys | ✅ | ✅ |
| Fn, Fn2 and Tap layers | ✅ | ✅ |
| Record macros | ✅ | ✅ |
| Turn text into a macro | ✅ | ❌ |
| Profiles, with export | ✅ | ✅ |
| Undo and history | ✅ | ❌ |
| Battery level | ✅ | ❌ |
| Sleep timer and debounce | ✅ | ✅ |
| Firmware updates | ❌ | ✅ |

AULA's column comes from reading the files of its F87 PRO driver, as of December 2026. Spotted a mistake? [Open an issue](https://github.com/marcoslor/aula-keyboard-software/issues).

## Coming next

**A terminal app and command line, written in Go.** One native binary each for macOS, Linux and Windows, with nothing else to install. This is an early design study of it:

<img src="docs/screenshots/ascii.png" width="900" alt="Design study for the terminal app: the keyboard drawn in characters above a command line">

Until then, there's a [Python command line](python-cli/README.md) for lighting, the sleep timer and debounce.

## For developers

```sh
cd web
bun install
bun dev      # http://localhost:3000
bun test     # includes a run against AULA's own firmware, in an emulator
```

- [`web/`](web/README.md): the app, in Next.js and three.js, using [WebHID](https://developer.mozilla.org/en-US/docs/Web/API/WebHID_API)
- [`docs/PROTOCOL.md`](docs/PROTOCOL.md): how the keyboard talks, reverse-engineered from AULA's firmware and software
- [`python-cli/`](python-cli/README.md): the Python command line

Changes go through a pull request, and the build and tests have to pass.

Found a bug, or have a different AULA? [Open an issue](https://github.com/marcoslor/aula-keyboard-software/issues).

If this saved you from installing a driver, you can [buy me a coffee](https://buymeacoffee.com/marcoslor).

Free and open source, under the [MIT License](LICENSE).

<sub>An unofficial project, not affiliated with AULA.</sub>

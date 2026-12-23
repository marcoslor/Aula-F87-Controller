# AULA keyboard HID protocol

What the F75, F87, F87 Pro and F99 speak. They share a command set, and differ in their keys, strips and factory settings: see [`models.ts`](../web/src/lib/models.ts).

Taken from the OEM driver itself (`OemDrv.exe`, decompiled with Ghidra) and checked byte for byte against the USB captures in [`captures/`](../captures/README.md). The web app implements all of it in [`web/src/lib/hid`](../web/src/lib/hid); its tests rebuild the OEM's frames from the same captures.

An earlier version of this document came from captures alone and got several things wrong. If you used it, read [Corrections](#corrections) first.

Confidence: everything here is **from the binary**, and reading and writing every block over the dongle is **checked on an F87 Pro**. Parts marked † were never seen on the wire, so they are untested on hardware. Parts marked ‡ come from reading the [firmware](#firmware) and are also untested on hardware.

## Devices

| Link | VID:PID | Interface | Transport |
|------|---------|-----------|-----------|
| 2.4 GHz dongle | `3554:FA09` | usage page `0xFF02`, usage 2 | 20-byte output/input reports, ID `0x13` |
| Bluetooth | `3554:FA07` | usage page `0xFF02`, usage 2 | As over the dongle |
| USB cable † | `258A:010C` | usage page `0xFF00`, usage 1 | 520-byte feature reports, ID `0x06` |

The OEM app doesn't offer Bluetooth, but the channel is there. See [Bluetooth](#bluetooth).

## Wireless frames

| Byte | Meaning |
|------|---------|
| 0 | Report ID, `0x13` |
| 1 | Command |
| 2 | Number of packets in this block. In an echo, bit 7 set means "corrupt, send again" |
| 3 | Packet index |
| 4 | `argument << 4 \| data length` |
| 5–18 | Up to 14 data bytes |
| 19 | Sum of bytes 0–18, mod 256 |

**Writing:** wait 15 ms, send a packet, wait for its echo, resend up to 5 times on a timeout or a set bit 7.

**Reading:** send one packet with an empty body (`13 44 01 00 00 …`). The keyboard answers with the whole block.

**Place reply packets by their index.** The dongle sometimes repeats one. The OEM driver appends packets in arrival order, so a repeat shifts the rest of its config by 14 bytes, and it writes that back. Every "fell back to rainbow" capture in this repo is that bug. Before writing a config, check that all ten packets arrived, that `0x38..0x39` are `FF FF` and that `0x7E..0x7F` are `5A A5`.

### Commands

| Write | Read | Block | Size | Argument |
|-------|------|-------|------|----------|
| `01` | `41` | Key matrix | 512 | Layer 0–3 |
| `02` | `42` | Per-key colours | 384 | Colour group, 0 |
| `03` | `43` | Macros | ≤ 4096, in 512-byte blocks | Block number |
| `04` | `44` | Config | 128 | 0 |
| `09` | `49` | Palette | 512 | 0 |
| | `05` | [Model](#model) | 6 | 0 |
| `07` | | Is the keyboard online? | | |
| `0A` | `4A` | Onboard profile in the OEM driver. This keyboard answers `4A` with the battery instead: percent, then the flags of the `05` notification | | |
| `88` | | [Realtime stream](#realtime-stream) | | |

The OEM app applies changes in this order: matrices, macros, config, then palette (or per-key colours in self-define mode). It rereads the config just before writing it. There is no save or commit command.

### Model

An F87 Pro answers `05` with `03 00 00 00 01 0B`, and four more bytes (`01 00 00 00`). The OEM driver compares the first six with `Psd` in its `KB.ini` and won't use a keyboard that says anything else. Other AULA keyboards share the USB IDs, so the web app does the same before it writes. Checked on an F87 Pro over the dongle and Bluetooth.

All of these take the commands on this page. They differ in which key has which number, how many steps of brightness there are (the F75 has ten), where their light strips are, and what their Fn layer holds. The last two bytes tell them apart:

| Keyboard | Last two bytes | From |
|----------|----------------|------|
| F87 Pro | `01 0B` | A real one |
| F87 Pro, cable only | `00 A9` | `KB.ini` |
| F87 | `00 8F` | `KB.ini`, and [its firmware in an emulator](../web/test/firmware/README.md) |
| F75 | `00 CD`, cable only `00 E1` | `KB.ini` |
| F99 | `00 A4`, cable only `00 9A` | `KB.ini` |
| F99 Pro | `01 58` | `KB.ini` |
| F65 | `01 AA` | `KB.ini` |

The F75's one light strip is in the config's `edge` place, and the F99's in the badge's.

### Reading the large blocks

Checked on an F87 Pro over the dongle. The keyboard answers with fewer packets than the block needs, and byte 2 of its reply says how many: 36 for a matrix (504 bytes, 126 keys), 27 for per-key colours (378 bytes, three planes of 126) and 35 for the palette (490 bytes). What's missing is the unused end and the `5A A5` trailer. The config and macro blocks come back whole. With no macros, the directory is zeros.

### Sleep

A sleeping keyboard answers nothing, not even an echo, and may drop a block it was half-way through receiving. The web app then asks for the config every 0.4 s until something comes back, and sends that block again from its first packet.

### Bluetooth

Checked on an F87 Pro, on macOS. The frames and commands are those of the dongle. Writing is just as safe: every packet is echoed, in about 45 ms. Notifications arrive too.

Reading loses packets. The keyboard sends one about every 4 ms, Bluetooth collects them every 15 ms, and mostly only the newest is still there. The timing repeats, so asking again brings the same ones: 40 plain reads of a key layer never completed it. Asking ten times in a burst, with a battery request (`4A`) first, does: the config is whole after about 3 bursts (2 s), a key layer after about 9 (5 s). The packet index in a request is ignored, and so is any request made during a reply, so wait until it has finished.

### Notifications

The keyboard sends `0A` frames by itself:

| Data | Meaning |
|------|---------|
| `02 01`, `02 00` | Online; asleep or out of reach |
| `05 pp xx` | Battery at `pp` percent. ‡ In `xx`, `01` and `10` are about the cable and charging |
| `07 cc` | The config was saved. ‡ `cc` is its first byte |

`07` comes after every config write. ‡ The Fn shortcuts for effect, brightness, speed, colour and the light strips, and Win lock, go through the same routine, so they send it too. It doesn't say what changed: read the config (`44`) again. Effect and colour report on the press, the rest once the key is let go. A key held against the end of its range saves nothing and sends nothing. Fn + B lights the battery gauge and sends nothing. ‡ The keyboard's own factory reset doesn't seem to report either.

‡ Over the cable the same data comes as input report `06`: `06 0A 07 cc`.

## Wired feature reports †

`06 cmd arg 00 chunks index lenLo lenHi data…`, padded to 520 bytes. To read, send the header with the read command and then get feature report `06`; data starts at byte 8. Wait 20 ms before each transfer, with 3 tries 70 ms apart.

| Block | Write | Read |
|-------|-------|------|
| Model, argument 1 | | `82` |
| Key matrix | `03` | `83` |
| Config | `04` | `84` |
| Macros | `05` | `85` |
| Per-key colours | `06` | `86` |
| Palette | `0A` | `8A` |
| Realtime, 126 × RGB | `08` | |

Blocks have the same contents as over the dongle.

## Config (128 bytes)

| Offset | Meaning |
|--------|---------|
| `03` | Debounce: 0–4 for 1–5 ms |
| `09` | 1 in self-define (per-key) mode, otherwise 0. ‡ This decides, not `0A`: reached with Fn + Insert, `0A` holds `12` |
| `0A` | Effect id. 0 is off, `15` is self-define |
| `05`–`08` | ‡ One brightness, speed and colour for every effect, instead of each effect's own |
| `0B` | `20` + colour group |
| `0C` | ‡ Bluetooth slot |
| `0E` | ‡ Connection: 0 USB, 1 Bluetooth, 2 2.4 GHz |
| `0F`, `10` | ‡ Win lock, lock all keys |
| `12`–`15` | ‡ [Light strip](#light-strips) in the sides: mode, colour, brightness, speed |
| `16` | ‡ Longest press that counts as a tap, in 20 ms units. At 0 the whole tap layer is ignored |
| `19` | ‡ Not 0: reverses the direction of rainbow waves |
| `1B` | ‡ System: 0 Windows, 1 Android, 2 Mac, 3 iOS |
| `1C`–`1F` | ‡ [Light strip](#light-strips) beside the badge: mode, colour, brightness, speed |
| `18` | Sleep timer in 30-second units, 0 is never |
| `38`–`39` | `FF FF` from the OEM app's reset. A real keyboard also had `80 FF`; meaning unknown |
| `3A + 2(n−1)` | Effect *n*: brightness 0–4. ‡ Bit 7 reverses the direction of effects 11, 15 and 16. The OEM app never sets it |
| `3B + 2(n−1)` | Effect *n*: `speed << 4 \| colour slot`. Speed 0–4. Slot 0–6 is a palette entry, 7 is colourful |
| `75` + colour group | ‡ Brightness of per-key colours, 0–4 |
| `7E`–`7F` | `5A A5` |

Change only what you mean to and write every other byte back as you read it.

### Light strips

‡ The keyboard has two strips of five LEDs. The OEM app hides both for this model.

| Byte | Meaning |
|------|---------|
| 0 | Mode: 0 off, 1 wave, 2 cycle, 3 steady, 4 breathe |
| 1 | Colour for steady and breathe: 0–6 are red, green, blue, yellow, magenta, cyan, white. 7 is black |
| 2 | Brightness 0–4, 0 is off |
| 3 | Speed 0–2 |

The strip at `1C` also shows the battery level, one LED for each fifth, whatever its settings are. That is the strip beside the AULA badge. Fn + B (`07 00 00 0C`) switches it to the battery level, and the shortcut for its next mode (`08 00 00 02`) switches it back; charging and a low battery bring the level up too. This is a flag in the processor's memory: it isn't in the config, no command sets or reads it, and neither shortcut sends a notification when it changes. So an app can neither show nor choose it. The one at `12` lights the bars in the sides, seen on a real board.

## Palette (512 bytes)

Seven RGB colours for each effect: slot *s* of effect *n* is at `21n + 3s`. The trailer `5A A5` is at `1FA`. Factory colours are red, green, blue, yellow, magenta, cyan and white for effects 1–13.

## Per-key colours (384 bytes)

Three planes of 126 bytes: red at `000`, green at `07E`, blue at `0FC`, each indexed by the key's number below. The rest is zero. Shown when the config has effect `15` and `09` = 1.

## Key matrix (512 bytes)

Four bytes per key, indexed by the same numbers. `5A A5` at `1FE`. Layers: 0 base, 1 Fn, 2 Fn2, 3 tap.

| Bytes | Action |
|-------|--------|
| `00 mods key2 key1` | Keyboard. `mods` is the HID modifier bitmap. All zero disables the key |
| `01 btn clicks 00` | Mouse button: 1 left, 2 right, 3 middle, 4 forward, 5 back. `08`/`09` scroll up/down |
| `02 00 hi lo` | HID consumer usage |
| `03 mode count id` | Macro. Mode 1 plays `count` times, 2 while held, 4 until a key is pressed |
| `07 00 00 xx` | `01` Win lock, `02` lock all, `04` reset, `05`–`07` Bluetooth 1–3, `08` 2.4 GHz, `0C` battery, `18` Windows, `19` Android, `1A` Mac, `1B` iOS |
| `08 what dir zone` | Lighting. What: 0 effect, 2 colour, 3 brightness, 4 speed. Dir: 0 cycle, 1 up, 2 down. Zone: 0 keys, 1 side strip, 2 badge strip |
| `0D nn 00 00` | Fn (0) or Fn2 (1) |

The names for `18`–`1B` come from the manuals, not the binary. `07 00 00 0A` (Fn + G) is unidentified. The factory layers are in [`actions.ts`](../web/src/lib/actions.ts).

## Macros (≤ 4096 bytes)

A directory of `address, size` pairs (both 16-bit little endian), one per macro, with addresses counted from the start of the directory. Then each macro: a byte with the name's length, the name in UTF-16LE (30 characters at most), and 4-byte events:

`release << 7 | type << 4 | delay >> 16`, `delay >> 8`, `delay`, `code`

Types: 1 key (HID usage, modifiers `E0`–`E7`), 2 mouse button (bitmap), 3 and 4 movement in x and y, 5 wheel. The delay is in milliseconds and comes **after** the event.

## Effects

| Id | OEM name | Speed | Colour |
|----|----------|:-----:|:------:|
| 0 | Off | | |
| 1 | Fixed on | | yes |
| 2 | Respire | yes | yes |
| 3 | Rainbow | yes | |
| 4 | Flash away | yes | yes |
| 5 | Raindrops | yes | yes |
| 7 | Ripples shining | yes | yes |
| 8 | Stars twinkle | yes | yes |
| 10 | Retro snake | yes | yes |
| 11 | Neon stream | yes | yes |
| 12 | Reaction | yes | yes |
| 13 | Sine wave | yes | yes |
| 15 | Rotating windmill | yes | |
| 16 | Colorful waterfall | yes | |
| 17 | Blossoming | yes | |
| 21 | Self-define | | per key |

The driver masks 6, 9, 14 and 18 for this model (`LedMask=0x22120`). ‡ It hides nothing good: the firmware has no code for 6, 9 and 14, and 18 only leads to self-define mode.

### How the effects run

‡ Worked out from the firmware's code, and by running that code in an emulator. The app's preview is a port of it, tested against the emulator picture by picture (`web/src/lib/effects.ts`).

**Speed.** Each effect waits a set time between steps. But a step means recalculating the LEDs, and the processor is slow at it: 24 MHz, with about half of that spent refreshing the LED matrix (a column every 100 µs). So the real interval is longer than the wait, and at high speeds it is mostly drawing time.

| Effect | Wait at speeds 0–4, ms | Real interval, ms |
|---|---|---|
| Respire | 45 35 25 15 5 | 64 54 44 34 24 |
| Rainbow | 45 35 25 15 6 | 59 50 40 30 21 |
| Flash away | 80 60 40 20 8 | 100 68 67 35 34 |
| Raindrops | 120 100 80 50 20 | 131 131 99 67 35 |
| Ripples | 88 68 48 28 8 | 107 104 69 36 35 |
| Stars twinkle | 120 100 80 50 20 | 130 130 98 66 34 |
| Snake | 120 90 70 45 1 | 129 97 97 65 33 |
| Neon stream | 30 24 18 12 6 | 47 41 35 29 23 |
| Reaction (each fade) | 32 24 18 16 6 | 63 56 50 47 37 |
| Sine wave | 115 95 75 55 30 | 140 107 107 74 42 |
| Windmill | 32 24 16 8 1 | 58 50 42 34 27 |
| Waterfall | 46 36 26 16 6 | 46 36 26 16 15.6 |
| Blossoming | 50 40 30 20 8 | 50 40 30 20 19 |

The waits are exact. The real intervals rest on instruction timings for this processor, scaled once so that Waterfall at speed 4 takes 3.00 s for a full round, as measured in a video of a real keyboard. The other effects have not been filmed yet.

**Fading.** Flash, Raindrops, Ripples, Stars, Snake and Sine light a key at level 32 and take one off on every fade (two in Sine). The light is linear in the level. Fades run on their own timer, asking for 11 to 16 ms (3 in Sine) but taking about 33, *whatever the speed setting*. So a key in Ripples goes dark in about 1.1 s at every speed; the setting only changes how fast the ring travels. In Reaction the speed setting is the fade.

**Shapes.** Effects draw on a grid of 6 rows by 17 columns.

- Ripples: from the pressed key, one key further per step in all four directions, counted in rows plus columns. That makes a diamond. Flash is the same along one row.
- Sine: Ripples again, started every six steps from column 6, from the top and bottom row in turn. The double fade leaves two zigzags that cross.
- Waterfall: the hue moves 1 per step, and each row is 25 further on. Stream: 2 per step, 7 per column. Blossoming: 2 per step, 13 per ring around the `8` key. The hue circle has 192 steps, on a curve.
- Windmill: a table of angles, on its own circle of 128 colours.
- Colourful Ripples, Flash, Raindrops, Snake, Sine and Reaction pick a random hue for every key they light.
- Raindrops: one random column starts a drop per step. Stars: five tries per step at a dark key.

**Light strips** get their turn after the keys are drawn, so an effect that keeps the processor busy slows them down: Wave at speed 2 goes from 5 ms a step to about 35 next to Ripples.

**Brightness** 0–4 is 0, 25, 50, 75 and 100 %, linear. The firmware applies no gamma to colours.

## Key Map (87-key TKL)

LED indices from KB.ini `K#` entries:

| Row | Keys (name=led_index) |
|-----|----------------------|
| F-row | Esc=0, F1=12, F2=18, F3=24, F4=30, F5=36, F6=42, F7=48, F8=54, F9=60, F10=66, F11=72, F12=78, PrtSc=84, ScrLk=90, Pause=96 |
| Number | \`=1, 1=7, 2=13, 3=19, 4=25, 5=31, 6=37, 7=43, 8=49, 9=55, 0=61, -=67, ==73, Bksp=79, Ins=85, Home=91, PgUp=97 |
| QWERTY | Tab=2, Q=8, W=14, E=20, R=26, T=32, Y=38, U=44, I=50, O=56, P=62, [=68, ]=74, \\=80, Del=86, End=92, PgDn=98 |
| Home | Caps=3, A=9, S=15, D=21, F=27, G=33, H=39, J=45, K=51, L=57, ;=63, '=69, Enter=81 |
| Shift | LShift=4, Z=10, X=16, C=22, V=28, B=34, N=40, M=46, ,=52, .=58, /=64, RShift=82, Up=94 |
| Ctrl | LCtrl=5, LWin=11, LAlt=17, Space=35, RAlt=53, Fn=59, App=65, RCtrl=83, Left=89, Down=95, Right=101 |

## Realtime stream

Command `88`: the host sends whole frames with no preamble and nothing is stored. Data is a run of `R, G, B, count, index…` groups; keys not listed are off. See [STREAMING.md](../python-cli/STREAMING.md).

### Audiobar Layout

The OEM `ET/audiobar.txt` defines the key-to-bar mapping. The keyboard is divided into 11 vertical columns (frequency bands), each with up to 6 height levels (bottom-to-top). Each cell lists the keys that light up at that bar level:

```
Col 0 (bass):  LCtrl,LWin → LShift → Caps → Tab,Q → `,1 → Esc
Col 1:         LAlt → Z,X → A,S → Q,W → 2,3 → F1,F2
Col 2:         C,V → D,F → E,R → 4,5 → F3,F4
...
Col 10 (treble): Right×3 → PgDn → PgUp → Pause
```

The host captures audio, computes FFT into 11 band levels (0–6), and lights up keys from the bottom of each column upward based on the band energy.

## Firmware

The images come with the OEM updater, encrypted. They were only read as files; nothing was dumped from a keyboard or flashed to one.

After the header (`5A A5 "SINO" 258a 010c f000`), 0xF000 bytes are encrypted with a variant of TEA: 32 rounds, sum starting at `C6ED3720`, delta `61C89647`. Four key bytes follow the image. The method is from [castleberrysam's notes](https://gist.github.com/castleberrysam/2510f3e87b3d313a27320f165ef5e1cc). The result is 8051 code. The config lives in RAM at `0309`, so offset = address − `0309`, and its factory copy is in code at `C400`.

## Corrections

| The old document said | The driver does |
|---|---|
| Byte 2 is a sub-command | It is the packet count |
| Payload byte 0 is a `0E` marker | It is `argument << 4 \| length`; 14 is just a full packet |
| `0A … 07` saves to flash | It is a notification from the keyboard. Nothing needs saving |
| Config `03` is a confirm flag that must be 1 | It is the debounce time. Writing 1 set everyone to 2 ms |
| Config `09` is an "apply" flag that must be 0 | It is 1 in self-define mode |
| Custom colours go in palette row 1 | Each effect has its own row |
| The low nibble of the speed byte is a colour mode | It is the palette slot, 7 for colourful |
| Wired realtime frames hold 122 LEDs | They hold 126 |

`python-cli/` still follows the old reading.

## References

- [OpenRGB Sinowealth Controller](https://gitlab.com/CalcProgrammer1/OpenRGB/-/tree/master/Controllers/SinowealthController/SinowealthKeyboard10cController)
- [SignalRGB AULA Plugin](https://github.com/NollieL/SignalRgb_CN_Key)
- [sinowealth-kb-tool](https://github.com/carlossless/sinowealth-kb-tool)

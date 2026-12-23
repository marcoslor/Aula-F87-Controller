# AULA's firmware, to test against

`f87.bin` is the program inside the plain F87 (2.4 GHz version), taken from the update AULA publishes for it and decrypted. SHA-256 `4d93e46f…e85e`. It belongs to AULA, isn't covered by this project's licence, and is here only so that the app can be tested without risking anyone's keyboard.

`cpu.ts` is an emulator for the 8051 it runs on, and `keyboard.ts` hands it reports the way its radio does. **Nothing here talks to hardware, and the app never sends firmware to a keyboard.**

- `bun test test/firmware` checks what the app writes against what the firmware understood, ran, saved and gave back.
- `bun run test:browser` does the same with the whole app in Chrome.

Only the 2.4 GHz path is emulated. Bluetooth and the cable end in the same command handler, but over other hardware.

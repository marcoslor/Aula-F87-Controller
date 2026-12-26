# AULA Keyboard Software

Open-source, browser-based controller for AULA keyboards in general, not one model.

## Rules
- Never send firmware, bootloader or ISP commands to a keyboard, only settings commands.
- No backward compatibility: break or rename stored settings, profile formats and names freely when the project's direction calls for it.
- Typing must keep working while a CLI animation plays. If streaming blocks key input, redesign the approach.

## Git
- Work on a branch named by type (`feat/...`, `fix/...`, `docs/...`). `main` only takes pull requests whose `build` check passes.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org/), such as `fix: debounce write reliability`.

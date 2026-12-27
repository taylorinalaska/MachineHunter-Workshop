# Machine Hunter Workshop

A map editor and modding toolkit for the 1997 Windows version of **Machine Hunter**. Build maps, take apart the original levels, make your own enemies and campaigns, write mods, and play it all in the original engine.

![The map editor](docs/images/map-editor.jpg)

*A temple floor copied out of the first level and pasted into a map that uses the Rooftops theme. Below, the same map in the game:*

<img src="docs/images/in-game.png" width="480" alt="The map running in Machine Hunter">

## Status

**This is the last version, and it is no longer being worked on.** I lost interest before it was finished, so I am leaving it here complete, in case someone else cares about this game. It works, it has rough edges, and it is GPL: fork it and do what you like with it.

Version 0.2 replaces the v0.1 editor with a rebuilt one called **Studio**. The last version of the old editor is in the Git history, in the commit "Workshop: final state of the classic editor".

## Get it running

You need Windows 10 or 11 (64-bit), a browser with WebGL, and **your own copy of the original Windows game**. No game files are included.

1. Download **MachineHunter-Workshop-v0.2.0-windows-x64.zip** from [Releases](https://github.com/taylorinalaska/MachineHunter-Workshop/releases) and extract it to a folder you can write to, such as `C:/Games/MachineHunterWorkshop`. (The green *Code* button gives you the source, which has to be built first: see [docs/DEVELOPING.md](docs/DEVELOPING.md).)
2. Run **Setup.bat** and pick your Machine Hunter folder. It has to contain `MACHHUNT.EXE`, `DATA/DATA.ARC`, `MOVIES/TITLE1.ETV` and `MOVIES/TITLE2.ETV`. The files are copied; your original install is not changed.
3. Run **Studio.bat**. The editor opens in your browser at `http://localhost:5181`. Keep the console window open while you work.
4. **Play.bat** starts the modded game without the editor.

Setup accepts only the unmodified 699,904-byte retail `MACHHUNT.EXE`, with this SHA-256:

```text
1e89f2a61c7627426301fd1c45424981ceba643036b4d536df91cb1f6b986714
```

## Make a map

1. **New map**, and pick a theme: the retail level it takes its colors, music and sound from.
2. Drag out a room (**B**), then place a **Player start** with the Entities tool (**E**).
3. Add walls, ramps, props, lights, doors and enemies. What you select is edited on the right.
4. **F5** plays the map. **Shift+F5** plays it from the cell under the pointer.
5. **Ctrl+S** saves it as a `.mhproject` file. Autosaves go to `projects/autosave`.

**Ctrl+K** finds any command, and **F1** opens the help. In the game, **F3** opens the Mod Menu and **F11** switches between window and fullscreen. Installed maps are under **MAPS** in the main menu, campaigns under **START GAME → CUSTOM**.

## What is in it

**Maps**
- Up to three areas per map, each with stacked layers of up to 128×128 cells.
- Floors, walls (straight, diagonal, see-through), blocks, pillars, ramps, lighting, scenery and props you build yourself.
- Open any retail level and edit a copy of it.
- Select part of any map, retail levels included, and paste it into another one. Colors are converted to the new theme. Save pieces as **prefabs** to use again.
- Tiles, props and entities from every level in any map, your own textures, and map colors you can change.

**Gameplay**
- Doors that rise, slide or sink, opened by touch, key or event. Breakables, teleporters, exits and damage floors.
- **Events**: triggers, conditions and actions for switches, ambushes, countdowns, messages, winning and losing.
- Every retail entity, with paths and behaviors. Friendly characters that follow you.
- Custom enemies with their own look, health, speed, fire rate and damage. Custom particle effects and sounds.
- Mission briefings, and campaigns that play your maps in order.

**Mods**
- A mod loader with a C and a Lua API: see [docs/MODDING.md](docs/MODDING.md) and [docs/sdk](docs/sdk/README.md).
- Included: Mod Menu, HD Rendering (640×480, any window size), Controls, Free Camera, Skip Intros and Developer Tools.

| | |
| --- | --- |
| ![A retail level open in the editor](docs/images/retail-level.jpg) | ![Entity Lab](docs/images/entity-lab.jpg) |
| The first level, open for editing | Entity Lab: stats, weapons and behaviors read from the game |

## Known problems

- Some retail levels bring hard-coded mission objects into maps that use their theme (Power Station's green pipe, for example).
- A "lose" event while you control a robot kills the robot, not the player.
- The debug overlay's wall lines do not line up with the walls.
- Things built two layers above the player sometimes pop in and out.
- A map on the Mines theme (MINES4) could kill the player at the start. A fix is in, but was not tested again.
- Turning a pasted piece with **R** moves its cells, but ramps, doors and props in it keep facing the way they did.
- Teleporters, entity paths, events and custom effects are not copied with a region.
- Very dense scenes can lose terrain: the engine draws about 2,000 faces per frame.
- Large retail levels are slow to edit.
- Videos in campaigns are skipped; there is no player for them.
- Custom sounds, and custom enemies' speed and fire rate, have had little testing.

## If something goes wrong

| Problem | What to do |
| --- | --- |
| Unsupported executable | Only the untouched retail EXE above works. Other regions, demos and patched copies do not. |
| Files are missing | Run Setup.bat again. If your install has no movies, copy `MOVIES` from the disc into it first. |
| The browser cannot connect | Keep the console window open, and use the address it prints. |
| "The game is already running" | Close it before pressing Play again. |
| Anything else in the game | Look at `game/logs/mh-runtime.log`, or **View → Game Log** in Studio. |

## For whoever picks this up

- [docs/DEVELOPING.md](docs/DEVELOPING.md): build it, test it, make a release.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the formats, compiler, editor and runtime fit together.
- [docs/DESIGN.md](docs/DESIGN.md): how Studio is put together, and what was planned next.

| Folder | Contents |
| --- | --- |
| `apps/studio` | The editor (React, three.js) and its local server |
| `packages/core` | The game's file formats and the map compiler |
| `runtime` | `MHRuntime.dll`, the mod loader that runs inside the game (C) |
| `mods` | The included mods |
| `gamedata` | Names and notes for the game's entities and tables |
| `scripts` | Setup, EXE patching, in-game checks and release building |

## License

GPL-3.0-only: see [LICENSE](LICENSE) and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

This is an unofficial fan project. Machine Hunter and its assets belong to their rights holders. No game executable, archive, movie or level is distributed here.

# Machine Hunter Workshop v0.1

A map editor and modding toolkit for the 1997 Windows version of **Machine Hunter**. Build maps, edit entities, browse game assets and launch your creations in the original game engine.

## Download

Download **MachineHunter-Workshop-v0.1-windows-x64.zip** from this repository's Releases page. Extract the entire ZIP into a writable folder, such as `C:/Games/MachineHunterWorkshop`. Do not run it inside the ZIP or extract it over your original game installation.

You need Windows 10/11 **64-bit**, a modern browser with WebGL, and your own copy of the original Windows game. The release includes its application runtime and built mods: **no Node.js, npm, Visual Studio or internet connection is needed to install or run it**. GitHub's automatic Source code downloads are for developers; use the Windows release ZIP to run Workshop.

## First-time setup

1. Double-click **Setup.bat**.
2. Select your original Machine Hunter folder. It must contain:

   ```text
   MACHHUNT.EXE
   DATA/
     DATA.ARC
   MOVIES/
     TITLE1.ETV
     TITLE2.ETV
   ```

3. Wait for **Setup complete**. Setup copies these required files into Workshop and creates a compatible game executable there. Your original installation is left unchanged.
4. Double-click **Workshop.bat**. Your browser opens the editor at `http://localhost:5174`.
5. Double-click **Play.bat** to start the game without opening the editor.

Workshop and Play offer setup automatically if files are missing. Rerun Setup.bat to repair the copied game files. Keep the Workshop console open while editing; closing it stops the local server.

### Supported game version

v0.1 requires the **unmodified 699,904-byte Windows retail MACHHUNT.EXE**. Setup validates its SHA-256:

```text
1e89f2a61c7627426301fd1c45424981ceba643036b4d536df91cb1f6b986714
```

Other regional, demo or previously patched executables are unsupported. If your installation lacks the movies, copy MOVIES from your own game disc into that installation first.

## Make and play a map

1. Choose **New map** and select a theme.
2. Draw a room and place a player start from Entities.
3. Add floors, walls, blocks, ramps and scenery. Adjust selected items in the inspector. Use the Interactive tool for doors, keys, teleporters and exits, and the Events tool for the map's logic.
4. Save your map as a **.mhproject** file.
5. Press **Save & Play** / **Play** to build and launch it. Close an already running game before launching another copy.

Save projects wherever you choose. Autosaves are separate copies in `projects/autosave`. Keep your editable .mhproject files backed up; an installed play copy is not a substitute for your project.

**F3** opens the in-game Mod Menu; **F11** toggles windowed/fullscreen. Installed maps appear under **MAPS** in the main menu. Enable mods and adjust settings on Workshop's Mods page. The editor's Help screen explains its tools and shortcuts.

## Included tools

- Map builder: rooms, floors and walls, see-through textures, blocks and adjustable pillars, ramps, lighting, scenery and custom props.
- Doors (touch, key, or locked until an event), five keycards, breakables, teleporters, exits and hazards.
- Events: one list of the map's logic, with triggers, conditions and actions.
- Campaigns: maps played in order, from START GAME → CUSTOM in the game.
- Animated entities, paths, friendly characters and per-map custom enemies.
- Asset browser for your own game's textures, sprites, pictures and sounds.
- Mod Menu, HD Rendering, Controls, Free Camera, Skip Intros and Developer Tools.

To make mods, see [docs/MODDING.md](docs/MODDING.md).

## Capabilities and limits

What Workshop can do today, what the engine still holds fixed, and what is missing before Workshop can build a whole **new game** on the Machine Hunter engine. A new game keeps the engine's player and enemy movement, AI, weapons, animation, physics and rendering, but replaces everything a player sees and hears.

### What you can make today

**Maps**
- Up to 3 areas per map, joined by teleporters. Each area holds stacked layers of up to 128×128 cells.
- Rooms, floors, split floors, walls (straight, diagonal, low or full height), blocks and pillars, ramps between layers, per-cell lighting.
- See-through floors and walls (glass and grates: color 0 of the tile is transparent).
- Scenery taken from the theme level, plus custom props built from boxes, wedges, pyramids, roofs, cylinders and cones, with presets.
- Imported textures: any picture is converted to the theme's palette and cut into 64×64 tiles, up to 1,024 tiles per map (the original game holds 128).

**Interactive**
- Doors that rise, slide or sink. They open on touch, with one of five keys, or stay locked until an event opens them, and use the game's own door sound.
- Breakables that turn to rubble or into a broken version of themselves (cracked walls, shattering windows), with the game's destruction effects.
- Events, edited in one place. An event runs when any of its triggers happens: the level starts, time passes, the player steps on cells, cells are destroyed, entities are killed or picked up, or another event runs. It checks conditions (keys, counters, other events) and then runs its actions in order: open doors, break or retexture cells, play effects and sounds, reveal hidden entities, show messages, give or take keys, count, wait, run or switch events, start a countdown, open the exit, win or lose. Presets cover switches, ambushes, kill or collect to win, and time limits.
- Teleporters, exits and damage floors.

**Characters**
- Every retail entity type can be placed, with paths (back and forth, loop, wander zone) and behaviors.
- Friendly characters, which can follow the player.
- Custom enemies: a retail type made over for one map, with its own name, health, speed, fire rate and damage (robots), recolored or repainted sprites, extra frames, and retimed animations.
- Custom effects mixed from the game's particles. Ambient sounds from your own WAV files.

**Presentation**
- Each map can have its own briefing title, text and picture.
- Retail sound samples can be replaced by WAV files of the same name (mods).
- HD Rendering (up to 640×480, any window size, fullscreen), rebindable controls, and Lua or C mods through the SDK.

### What is still tied to the retail game

| Area | Limit today |
| --- | --- |
| Theme | Every map borrows one retail level as its theme: its palette, its tile set, the sprites it loads, its music. Entities whose sprites the theme does not load are invisible ("other theme" in the Entities list). |
| Scenery | Retail props come from the theme level only. Custom props turn in quarter turns only. |
| Palette | Each map uses its theme's palette and lighting tables. The runtime can load a package's own palette, light and remap tables, but Workshop has no palette editor. |
| Missions | A map's goals are its events (win, lose, open the exit, countdowns). The theme's own mission, such as destroying a share of the robots or a level's hard-coded objective, applies only with the "Theme's mission goals" exit rule. The end-of-level statistics screen is still the game's. |
| Campaign | Custom maps are played one at a time from the MAPS menu. The retail campaign order, its save slots and its debriefings cannot be replaced. |
| Startup and menus | The startup movies (MGM, EURO, INTRO1), the title movie, the main-menu pictures and the menu music are the retail ones. They can only be skipped. |
| Music | Music plays through the game's internal backend. Which song a level plays has not been traced yet, so it cannot be chosen per map. |
| Entities | No new entity types: a custom enemy replaces how one retail type looks and plays in that map, so one map cannot hold two variants of the same type. Weapons, projectiles and death effects are not editable. |
| Imported pictures | Pictures are converted to the theme's palette, and their transparency is ignored. |
| Engine budgets | 2,048 cell definitions and 320 KB of map data per map, about 2,000 faces drawn per frame, about 200 corners per custom prop, 64 events, 512 event actions and 32 running waits per map. |

### What a whole new game needs

These are listed in rough order of how much they unlock. Each is marked by how far the groundwork already goes.

1. **A game package instead of a single map.** One file holding several maps, their shared assets, and an order to play them in, installed as a new game rather than under MAPS. *Groundwork:* maps already install as runtime packages with their own manifest, terrain, sprites, sounds and briefing.
2. **Every asset in every map.** *Done in part:* tiles, props and entities of every retail level can be used in any map (From, in the tile, prop and entity lists), remapped to the map's palette; an entity's sprites go into their runtime slots. Still missing: two entities that need the same slot with different sprites cannot share a map, and an entity's sounds still come from the theme's sound list.
3. **Palettes.** *Done in part:* Map → Colors changes the level's own 112 colors (source colors 48..159), each with a color chooser; the map ships a regenerated .PLT and .BRT, so every light level follows while the HUD, objects and sprites keep the theme's colors. The editor draws the map in its colors. Still missing: a palette built from scratch.
4. **Missions of your own.** Goals chosen per map (destroy these entities, collect these items, reach the exit, survive a time limit), the exit opening when they are met, and an end-of-level screen. *Done in part:* events win, lose, count down, open the exit and watch kills, pickups and places, and a map's exit can wait for events instead of the theme's mission. Still missing: an end-of-level screen of the map's own.
5. **A campaign.** *Done in part:* campaigns of your own (Home → Campaigns) play their maps in order under START GAME → CUSTOM, each with its own briefing, and return to the main menu at the end. Still missing: progress kept between sessions, debriefings, and cutscenes, which are MP4 videos and need an MP4 player that downscales to the game's resolution. Until then, campaign videos are skipped.
6. **Startup and front end.** Replace or add startup movies and the title movie, which needs an encoder for the game's ETV movie format. Replace the main-menu pictures, menu text and menu music. *Groundwork:* the startup sequence and its movie table are traced, and the runtime already substitutes game resources from packages.
7. **Music.** Trace how the internal backend picks a song, then let a map or a menu choose its own music from WAV or OGG files.
8. **New entity types.** Add types to the engine's entity table, so a map can hold several variants of one enemy, each with its own weapon, projectile, death effect and behavior. *Groundwork:* entity descriptors, body forms and animation records are decoded.
9. **Sound sets.** *Done:* Map → Sounds lists the game sounds a map loads besides the theme's own list; any level's sounds can be added. Borrowing an entity adds its level's sounds there.
10. **More interactivity.** Switches you shoot, walls that break in stages, breakables that release enemies (the game supports this natively), and secrets.

## Troubleshooting

| Problem | What to do |
| --- | --- |
| Unsupported executable | Use the untouched retail EXE above. Renaming another EXE will not make it compatible. |
| Missing files | Rerun Setup.bat and select the folder containing MACHHUNT.EXE, DATA and MOVIES. |
| Browser cannot connect / Failed to fetch | Keep the console open. Restart Workshop.bat and open the address printed there. |
| Port 5174 is in use | Close the other Workshop console, then launch again. |
| Game already running | Close it before pressing Play again. |
| Keycard door stays shut | Check its required key and place the matching pickup. The inspector warns when the key is missing. |
| Terrain disappears in a very dense scene | The original renderer has a 2,047-face frame budget. Workshop removes hidden block faces, but especially dense geometry can still reach the limit. Reduce nearby geometry if necessary. |
| Other errors | Read `game/logs/mh-runtime.log`, also shown on the Mods page. Report the error and reproduction steps; do not upload retail files. |

## Updating or removing

Extract future releases into a new folder, keep your .mhproject files and custom mods backed up, and run Setup for the new release. To uninstall, close Workshop and the game, back up your work, and delete the extracted folder. The original game installation is unaffected.

## Source and license

Workshop's original code is **GPL-3.0-only**; see [LICENSE](LICENSE) and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). Its corresponding source ZIP is included under `source/` in the Windows download and supplied separately with the release. Developer instructions are in `docs/DEVELOPING.md` in the source distribution.

This is an unofficial fan tool. Machine Hunter and its original assets belong to their respective rights holders. No game executable, archive, movies, maps or other proprietary assets are distributed with Workshop.

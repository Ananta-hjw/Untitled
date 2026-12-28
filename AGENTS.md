# Repository Guidelines

## Project Structure & Module Organization

This is a mobile RPG prototype using Phaser, TypeScript, Vite, and Capacitor for Android. `src/main.ts` initializes the game and opens `src/scenes/TitleScene.ts`; `src/scenes/GameScene.ts` coordinates input, movement, and combat for one run. Keep character behavior in `src/entities/`, enemy AI and combat effects in `src/combat/`, touch controls and HUD in `src/ui/`, map layout, path-finding, interactable spots and placeholder graphics in `src/world/`, and dialogue text in `src/story/`. `src/world/maps.ts` defines maps and exits; `village.ts` renders village terrain, with placement and footprints in `villageLayout.ts`. See `docs/rowen-village.md` for the north village and square layout. Shared gameplay constants belong in `src/config.ts`.

The active hero uses whole-character sheets in `src/assets/hero/academy/`, rendered by `src/entities/HeroSprite.ts`; `heroFrames.ts` controls direction and timing. `tools/build_hero_frames.py` generates the frame and anchor data under `src/assets/hero/academy/`. Regression checks live in `tools/*.test.mjs`.

## Build, Test, and Development Commands

Run commands from the repository root. Use Node.js 24, matching CI:

- `npm ci`: install dependencies from `package-lock.json`.
- `npm run dev`: start Vite on port 5173 with network access enabled.
- `npm run typecheck`: check strict TypeScript types without emitting files.
- `npm test`: run the regression checks in `tools/*.test.mjs` (requires Node.js 24 or later).
- `npm run build`: typecheck and build production files into `dist/`.
- `npm run build:single`: typecheck and bundle a single HTML build into `dist-single/`.
- `npm run preview`: serve the production build for local inspection.
- `npm run test:browser`: run gameplay checks in headless Chromium; requires `chromium` on PATH or `CHROMIUM_PATH` pointing to its executable. The script starts its own Vite server and temporary browser profile.
- `npm run android:sync`: build the web app and sync it into the Capacitor Android project.
- `npm run android:apk`: sync and build a debug APK; requires an Android SDK and Java 21 (the version used in CI). Output: `android/app/build/outputs/apk/debug/app-debug.apk`.

The displayed app version comes from `package.json` through Vite's `__APP_VERSION__` definition; update that single source when changing the version.

## Coding Style & Naming Conventions

Follow existing TypeScript style: two-space indentation, single-quoted strings, semicolons, and ES module imports. Use PascalCase for classes and their files (`HeroSprite.ts`), camelCase for functions, properties, and utility modules (`walkArea.ts`), and uppercase snake case for shared constants. Preserve strict typing and keep tuning values in `src/config.ts`. No formatter or lint script is configured; match surrounding code.

## Code Design Principles

The user asked that every new feature be written with object-oriented design, readability, maintainability and reusability in mind, not only to make it work. Weigh these on every change, large or small:

- **Object-oriented design.** Give each class one clear responsibility. Keep a class's own state inside it and change it only through its methods, not by other code writing its fields. Prefer composition (a scene or system owns smaller objects) over inheritance. When a class needs something from the scene, pass a narrow interface (a `…Host` or `…Context` with only the methods it uses), as `TalkFlow`, `EncounterRunner`, `GameUi` and the other systems do. Do not pass the whole scene.
- **Readability.** Use names that say what a thing is or does, in the project's naming style. Keep methods short enough to read at once; split one that mixes several jobs. Write comments (in Korean, like the rest of the code) for why something is done or for a rule that is not obvious, not for what the next line plainly does. Avoid magic numbers: put tuning values in `src/config.ts` or a named constant next to the rule.
- **Maintainability.** Do not grow `GameScene`. A map-specific object goes into the stage registry (`world/stages/`), a boss, mid-boss or holdout goes into an encounter (`scenes/game/encounters/`), and a scene-wide feature goes into a system (`scenes/game/systems/`). Do not add `this.mapId === …` branches or new scene fields for them. Put rules and decisions in pure modules without Phaser (spelling `.ts` in imports), and cover them with Node tests in `tools/*.test.mjs`. Keep Phaser code to drawing, input and effects. A change that only moves structure must leave the map smoke snapshot and the combat replay fingerprint unchanged.
- **Reusability.** Before writing something new, look for an existing module that already does it or nearly does (stages, encounters, `BossFight`, `StoryFoes`, `AllySystem`, `StoryChoice`, `Transitions`, `Cutscenes`, the stealth system …), and extend it instead of copying it. Make new rules data-driven (definitions, tables, steps) so the next quest, map or enemy reuses the same code with new data. Keep effects pooled and allocation-free per frame.
- **Balance.** Do not over-engineer. Add an abstraction when it removes duplication or a real coupling, not in advance. When two goals conflict (for example a deep split versus the risk of changing combat feel), say so and choose the safer, clearer option.

## Testing Guidelines

Run `npm test` on Node.js 24 or later for movement, combat timing, blade collision, and path-finding regression checks. These use the built-in Node.js test runner; no coverage threshold is configured. CI runs the same command before building the APK. Run typechecking and the relevant build before submitting. Manually verify changed gameplay in the browser: WASD/arrow movement, Space/J attacks, Shift/K dodges, and touch joystick/buttons. Use `?debug` to inspect walkable bounds. For animation changes, inspect idle, walking, all three combo attacks, and dodging.

In the development server, `?map=village`, `?map=village-north`, or `?map=south-field` skips the title screen for focused gameplay checks. `window.__game` is exposed only in development. Browser checks run separately from `npm test`; use them for changes affecting scene behavior, rendering, or interaction.

## Asset Workflow

Village source art lives in `src/assets/village/`. After replacing house/prop sheets, run `python3 tools/build_village_frames.py`; inspect start view, wall/trunk collision, depth order, and camera edges. Ground art must not bake in solid objects whose collision is placed separately.

For the active hero, run `python3 tools/build_hero_frames.py` after changing measured frame/foot/blade anchors. Keep source sheets intact and inspect all eight walking directions, all six attack directions, and dodge. Source attribution is in `src/assets/hero/academy/README.md`.

For in-world character sheets, use each actor's shipped idle/walk sprite at its canonical world height as the scale reference. Compare head and shoulder size at the same camera angle and zoom. Keep the actor's proportions and relative height when kneeling, sitting, lying down, carrying a prop, or sharing a cell with other actors. Use a common pixel scale for every actor in a group sheet and compare each actor with their own standing sprite. Use separate layers if one scale cannot match everyone.

Record the equivalent standing height in source pixels as `bodyHeight`, and place the frame with a measured origin at the planted foot, seat, or contact point. Size the art with a uniform scale of world reference height divided by `bodyHeight`. For shared NPC actions, set `referenceHeight` to the world height of the person used to calibrate the sheet, so switching which NPC displays it cannot resize the group. Measure the character's body independently of transparent margins, cloth, weapons, and scenery. Check pose changes and group shots side by side in the game at the same zoom, including animation transitions and the ground or seat contact. Full-screen illustrations can use their own framing.

For campfire scenes (`CampfireStage.ts`, `campfireTalks.ts`), create dedicated campfire sprite sheets **only for core companions and major leads** (currently Joan and Bram; future key companions such as Ella). Do not create dedicated campfire sheets for minor or rest-point NPCs (innkeepers, villagers, etc.) — keep those on dialogue/portraits or existing story poses.

Keep generated build directories out of commits.

Asset generators using `PIL` require Python and Pillow. `python3 tools/build_map_art.py` regenerates runtime WebP map backgrounds from source PNGs; preserve the source composition. Create ground artwork at the intended world dimensions and place each texture pixel at one world pixel. For large maps, cut the source into native-size tiles and use their source pixel offsets for placement. Measure walkable areas, exits, and props in the same world coordinates. Keep terrain separate from solid props so collision and depth ordering match the displayed objects.

Before connecting new or revised map ground, view several 100% crops of the source PNG and generated WebP at the same pixel coordinates. Check that blades of grass, dirt grains, gravel, and water ripples still have distinct edges at gameplay scale. Use the corresponding terrain in 물안개 나루 (src/assets/maps/ferry-village/ground.png) as a scale and detail reference. If the initial artwork comes in smaller than the game map, generate native-scale sections or combine crisp terrain samples at 1:1 along the planned layout. Review tile seams and check at least one ordinary gameplay view before accepting the asset. Matching file dimensions alone does not establish visual detail.

## Fighting Traits

Whenever you design or add a character who fights in the game — an ally (companion, fighting NPC) or an enemy of upper rank or above (상급 이상: commanders, bosses, heirs, named rivals) — always propose its fighting traits: the character's own fighting style and signature combat arts (skills), each with a one-line reason tied to its story. There are no jobs or job advancement (the user removed them); a skill belongs to the character, not to a class, and Sion learns new arts through the story. Propose traits only for characters who need to fight; people who never fight (villagers, shopkeepers, story-only characters) and low/mid-rank minions get none. From chapter 13 on, a boss fight is always against an upper-rank (상급) foe or above.

## Enemy Skills

When you design an enemy's skills, an enemy uses one skill at a time: while one skill is being cast or is still running (telegraph, channel, hold or recovery), it does not start another. Effects a finished skill leaves behind on the ground (e.g. the executioner's corrosion pools) may stay. Only enemies the user names, or that you recommend and the user accepts, may overlap skills; say so explicitly in their design.

## Commit & Pull Request Guidelines

History uses short, imperative subjects such as “Fix doubled upper arms” and “Add dodge button.” Follow that pattern and keep commits focused. PRs should explain behavior changes, list validation performed, link relevant issues, and include screenshots or short recordings for visual or gameplay changes.

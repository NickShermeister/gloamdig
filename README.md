# Gloamdig

An original mining game that runs in your browser. Planet Gloam never sees full daylight, your colony is cut off, and the beacon cores that could call for help are buried in the crust. Drill, sell, upgrade, go deeper.

![Title screen](docs/title.png)
![Exploring a ruin](docs/ruins.png)

## Play

Download the repo and open `index.html`. There is nothing to install or build, and it works offline. Press **K** on the surface to save. Nothing saves by itself, and the save stays in your browser.

Pick an edition on the title screen. Each keeps its own save.

- **Base game**: fuel pressure, cargo choices, living caves, random ruins with schematics to build, and a boss at the bottom.
- **Fault Lines**: everything above, plus cave-ins, refining and crafting, timed contracts and two core guardians.

## Speedruns

Open **Speedrun** on the title screen and pick a goal: first core, 500 m, or send the signal. A world code always gives the same map, ruins and contracts, so times can be compared. `GLOAM` is the standard world.

- The clock is real time. It keeps going in menus, after a reload and while you're away.
- The Workshop and Emergency aid are off.
- When you finish, **Copy result** gives you your time, splits and a link to the same run. Only compare times with the same version code, because it changes when the map or the numbers in `config.js` do.

Finished times can go on a leaderboard, if one is set up. It keeps your name, time and splits, and shows your name and time to everyone.

## Controls

| Key | Action |
| --- | --- |
| ← → or A D | Walk, and drill sideways into walls |
| ↓ or S | Drill down |
| ↑, W or Space | Fly |
| E | Enter a building, salvage a wreck, search a terminal |
| Q (hold) | Vent air: cools you and deflects blasts |
| X / C / J | Eject ore / cargo bay / journal |
| F | Headlamp on or off |
| K | Save (surface only) |
| 1 to 9 | Use an item |
| M / N / P | Workshop / sound / pause |

## Modding

Edit a file in any text editor, save, refresh. If you changed how the world is laid out, start a New game to see it.

| File | What it holds |
| --- | --- |
| `config.js` | Nearly every number, with comments: ores, prices, upgrades, fuel, hazards, world size |
| `art.js` | All drawing, done in code |
| `game.js` | World generation, rules, controls, shops, saving |
| `sfx.js` | The drill, explosions and other sound effects |
| `music.js` | The score |
| `life.js` | Cave creatures |
| `boss.js` | The final boss |
| `expansion.js` | Fault Lines |
| `speedrun.js` | Speedrun clock, world codes, results |
| `index.html` | Page layout and interface styles |
| `server/` | The leaderboard server, for Cloudflare |
| `tools/` | Test tools. The game doesn't use them. |

Press **M** in the game for live sliders, plus a block of text to paste into `config.js`. In the browser console `game` is the live game, so `game.coins = 99999` works.

Some quick changes to try in `config.js`:

| For | Change |
| --- | --- |
| Roomier tanks | raise `upgrades.tank` values |
| Fewer eruptions | `gas.eruptChance: [0, 0]` |
| Calmer gas | `gas.every: 40` |
| More ruins | `ruins.chance: 0.06` |
| Gentler caves | `life.nests: 0.05` |
| More cash finds | raise `count` in `treasures` |
| Steadier roofs | `expansion.caveIn.span: 7` |
| Clearer dirt | `murk.max: 0.5`, or `0` for no fading |
| Lighter loads | `load.liftLoss: 0`, `load.extraFuel: 0` |
| Easier boss | `boss.health: 400` |
| Relaxed mode | `tuning.fuelUse: 0.5`, `tuning.damage: 0` |
| Hard mode | `onDeath: "permadeath"` |
| New mineral | add a line at the end of `ores` |
| Seventh upgrade tier | add an entry to an upgrade's `costs`, `values` and `names` |

To practise the boss, run `game.p.x = 800; game.p.y = game.boss.top * 48` in the console.

## Ideas and contributions

[Suggest a feature](https://github.com/NickShermeister/gloamdig/issues/new?template=feature.yml), or see [CONTRIBUTING.md](CONTRIBUTING.md) to send a change yourself.

## Licence

[MIT](LICENSE). Use it, change it and share it, as long as you keep the copyright notice.

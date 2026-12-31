# Gloamdig

An original mining game that runs in your browser. Planet Gloam never sees full daylight, your colony is cut off, and the beacon cores that could call for help are buried in the crust. Drill, sell, upgrade, go deeper.

![Title screen](docs/title.png)
![Exploring a ruin](docs/ruins.png)

## Play

Download the repo and open `index.html`. There is nothing to install or build, and it works offline. Progress saves in your browser.

Pick an edition on the title screen. Each keeps its own save.

- **Base game**: fuel pressure, cargo choices, living caves, random ruins with schematics to build, and a boss at the bottom.
- **Fault Lines**: everything above, plus cave-ins, refining and crafting, timed contracts and two core guardians.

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
| 1 to 9 | Use an item |
| M / N / P | Workshop / sound / pause |

## Modding

| File | What it holds |
| --- | --- |
| `config.js` | Nearly every number: ores, prices, upgrades, fuel, hazards, world size |
| `art.js` | All drawing, done in code |
| `game.js` | Rules, controls, shops, saving, sound and music |
| `life.js` | Cave creatures |
| `boss.js` | The final boss |
| `expansion.js` | Fault Lines |

Edit, save, refresh. Press **M** in the game for live sliders. See `README.txt` for quick ideas.

## Ideas and contributions

[Suggest a feature](https://github.com/NickShermeister/gloamdig/issues/new?template=feature.yml), or see [CONTRIBUTING.md](CONTRIBUTING.md) to send a change yourself.

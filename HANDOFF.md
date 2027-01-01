# Gloamdig handoff

You are picking up a finished, playable game that its owner is still tuning by feel. He plays it, says what feels off, and expects the change to be made, tested and published.

## What it is

An original browser mining game: plain JavaScript on a canvas, no build step, no dependencies, no image or sound files. Open `index.html` and it runs, offline too. GitHub Pages serves `main` from the root at https://nickshermeister.github.io/gloamdig/, so **anything pushed to `main` goes live** a minute or two later.

The loop: drill down, watch fuel, haul ore home, upgrade, go deeper. Recover five beacon cores, kill the Tectarch at the bottom, send the signal.

Two editions on the title screen, each with its own save:

- **Base game**: wrecks, living caves, random ruins with schematics, rare cash finds, final boss.
- **Fault Lines** (`game.full`): all of that plus cave-ins and props, a refinery, timed contracts and two core guardians.

## Keep it original

The owner loves the old Flash-era digging games, and that genre is the inspiration. Gloamdig has its own name, world, machine, ores, creatures, art, text and music. Keep it that way: match a *feeling* he describes, and don't copy another game's names, characters, art, layouts, wording or sounds.

## Files

The [README](README.md#modding) lists what each file holds. Look in `config.js` first. `CONTRIBUTING.md` and `.github/` cover how players suggest features or send changes.

Scripts load in this order: config, art, boss, life, expansion, sfx, music, speedrun, game. They are classic scripts, not modules, so the game works from `file://`. Keep it that way.

## Things worth knowing

- One tile is 2 m. Config works in **rows**, the screen shows **metres**. The world is 36 x 800 tiles.
- Tile codes: 0 dug, 1 soil, 2 boulder, 3 acid, 4 gas, 5 unbreakable, 6 cave, 7 ruin interior, 8 ruin wall, 10+ ore, 100+ rare find, 200+ beacon core.
- Physics runs at a fixed 120 steps a second in `step(dt)`, separate from drawing.
- `game` is global, so `game.coins = 9999` works in the console. **M** opens live sliders.
- **Saves**: `blank()` in `game.js` lists every saved field and its default. Add a field there and old saves pick it up. Keys are `gloamdig-save-2` (base) and `gloamdig-save-full`. People have saves in progress, so never rename the keys or break loading. Add ores at the **end** of the list, because saves store their index.
- Most `config.js` number changes apply to existing saves. World generation changes need a New game unless `restore()` patches old worlds, as it does for boulders above 100 m.
- `save()` writes from anywhere and is what the tests use. Players go through `saveGame()`, which only works on the surface.
- **Speedruns** (`game.run`, saved under `gloamdig-run`): `run.seeded()` swaps `Math.random` for dice based on the world code while the world is built, and `run.nth()` does it for contracts. Anything new that shapes the world or its rewards must go through one of them. Changing world generation changes every world code's map, and the version code on results shows that.
- The floor under a teleport pad is protected, except when it holds something worth digging. Without that exception a pad could lock in a beacon core.

## Leaderboard

`server/` is a Cloudflare Worker with one small SQLite database (a Durable Object). `leaderboard` in `config.js` holds its address; empty hides every trace of it in the game. It is live at https://gloamdig-leaderboard.gloamdig.workers.dev. Pushing to `main` does **not** update it.

- To update it: `npm install`, then `npx wrangler deploy` in `server/`, with the owner's go-ahead. In a Claude cloud session, set `CLOUDFLARE_API_TOKEN` to any placeholder; the network adds the real one.
- Entries are deleted at `/admin` on the server's address, using a secret called `ADMIN_KEY` that the owner sets in Cloudflare. Never put it in the repo.
- Times can be faked, since the game runs on the player's computer. The server only refuses impossible ones and floods.
- Changing the table or class name in `worker.js` or `wrangler.jsonc` can lose saved times.

## What the owner has decided

Don't undo these without asking.

- **It should feel mean and pressured**, not cosy, especially early. He called an earlier version "too nice".
- **Fuel** is the main pressure. The starting tank is 15 (10 was too small, 20 and 30 too generous) and upgrades are deliberately small. Sitting still sips a little underground, nothing at the colony.
- **Fuel gauge**: whole units while there's plenty, then pixel by pixel in the red. Low fuel should be frightening: siren, heartbeat, red edges, flickering lamp. Exactly three warnings: low at 20%, very low at 10%, critical at 5%. He removed the countdown and the "can't climb home" warning.
- **Cargo** starts at 8 slots so that ejecting ore is a real choice.
- **Hull repairs only at the Fabrication bay**, not the fuel depot. He asked for the depot, then changed his mind.
- **Emergency aid** is an optional switch, off by default.
- **No boulders above 100 m.**
- **Cash finds** were too common and were cut. Don't add more.
- **Ruins** are random in number, place, size and contents. They give schematics, which are built from minerals, not finished gadgets.
- **Creatures persist** until killed. They must not vanish when you leave.
- **Gas** can erupt under you with about half a second of warning.
- **Movement** has some glide after letting go. **Rock layers** fade gradually.
- **Saving is manual, on the surface only** (K or the pause menu). He had auto-saving removed. So refreshing returns you to your last save, which also undoes a death since then. Leaving with unsaved progress gives a warning.
- **Speedruns** don't change the game speed; he decided against speed options. Times are self-reported.
- **Dirt gets harder to read with depth**, and the Radio upgrade counters it (`murk` and `upgrades.radio` in `config.js`). The lamp lights the area; the radio shows what's buried in it.
- **Music** should be intense and suspenseful, and builds with depth and danger. Mining has three pieces that blend with depth (the deep one was the first he liked). He likes the urgency of nearly running out of fuel; the surface should be upbeat, with no drill sounds, and the boss fights big and epic. An early ambient version was "so chill" and got replaced. The work-crew beat after it was silent because of a bug, so he never heard it; the owner asked for drill sounds instead of its pickaxes.

## Open questions

- Is the middle of the game a grind now that cash is rarer? Careful bot runs take 2 to 4 hours. Cheaper third and fourth upgrades would be the first thing to try.
- Are schematic costs fair? The bot builds few of them, so this is untested by play.
- Is the alarm too loud, and is the music any good? Both were checked by measurement only, never by ear.
- Keyboard only. Touch controls have not been discussed.

## Testing

The tools need Playwright with Chromium. **In a Claude cloud session it is already installed, so skip the setup line**: installing another version there fails with "Executable doesn't exist".

```bash
cd tools
npm install && npx playwright install chromium   # own computer only, first time
node features.js                  # every feature and known edge case, about a minute
node fuzz.js 3                    # random abuse; every line should end in "clean"
node leaderboard.js               # the server and submitting to it; npm install in server/ first
node live.js                      # the published site; needs access to it
node playthrough.js 2 base        # whole games by bot: careful, bold and casual
node playthrough.js 2 full 40     # last number picks different worlds
```

Run `features.js` after any change, `fuzz.js` after touching movement, saving or items, and a few playthroughs after touching balance. If you change behaviour on purpose, update the matching check.

GitHub runs `features.js`, `fuzz.js` and `leaderboard.js` on every push and pull request, and `live.js` after each publish (`.github/workflows/`). They report problems but don't block a push to `main` from going live.

`playthrough.js` and `fuzz.js` run a temporary copy and expose internals by replacing the last lines of `game.js` (`requestAnimationFrame(frame);` then `})();`). Keep that ending or they stop with "inject failed" or a missing `_x`.

Reading bot results:

- Times are game time plus a guess at human hesitation. Treat them as rough.
- A run of about 420 minutes means the **bot** got stuck. Two known causes, both traced to the bot: dithering between two tiles (a high `dith` count), and the reckless style salvaging heavy cargo on the way down and then running dry, over and over. Example: seed 101 in both editions. Trace a stall before dismissing it, though: one earlier stall was a real bug, the pad locking in a core.
- The bot never uses ledges, doesn't react to the alarm, and can't tell you whether anything is fun.

## Publishing

Check with the owner before pushing to `main`, since that updates the live site. Use the git identity already set for the repo, which keeps his personal email out of public history. The repo is public, so keep private details out of files and commit messages.

He also keeps a working copy on his Mac. If you push from elsewhere, remind him to `git pull` before editing there.

## How he likes to work

Short, plain updates: what changed, what to do to see it, anything uncertain. Say when a change needs a New game. When a request pulls against something he decided earlier, make the change and point out the tension. Be straight about what was and wasn't tested.

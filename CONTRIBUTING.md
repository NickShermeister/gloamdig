# Contributing to Gloamdig

## Suggest an idea

[Fill in the feature form](https://github.com/NickShermeister/gloamdig/issues/new?template=feature.yml). You need a free GitHub account, but no coding.

## Send a change

For anything bigger than a small fix, suggest it first so you don't spend time on something that won't fit.

1. Fork the repo and make a branch.
2. Edit the files and open `index.html` to play your change. There is nothing to build. The [README](README.md#modding) says what each file holds, and most numbers are in `config.js`.
3. Run the checks. They need [Node](https://nodejs.org):

   ```bash
   cd tools
   npm install && npx playwright install chromium   # first time only
   node features.js
   ```

4. Open a pull request saying what changed and how to see it in the game. The same checks run there automatically.

Nothing reaches the live game until the owner accepts it. By sending a change, you agree to share it under the same [MIT licence](LICENSE) as the rest of the game.

## What fits

- **Mean and pressured, not cosy.** Fuel is the main pressure. Changes that make the game gentler are a hard sell.
- **Original work only.** Don't copy names, characters, art, layouts, text or sounds from other games.
- **Plain JavaScript.** No libraries, build step, image files or sound files. The game must still run offline by opening `index.html`.
- **Saves keep working.** Don't rename save keys. Add new ores at the end of the list, and new saved fields in `blank()` in `game.js`.

[HANDOFF.md](HANDOFF.md) has the full list of design decisions and how the game works inside.

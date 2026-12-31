GLOAMDIG
An original mining game set on planet Gloam.
Double-click index.html. No install, no internet needed.
Press K on the surface to save. Nothing saves by itself. The save stays in the
browser you play in.

TWO EDITIONS
  Pick Base game or Fault Lines (the expansion) on the title screen. Each has
  its own save. To share the game, send the whole folder as a zip.

CHANGING THINGS
  config.js   Prices, ores, upgrades, items, physics, fuel, hazards, world
              size, layer colours, starting coins, death rules, code hooks.
  art.js      How everything is drawn (all art is code, no image files).
  boss.js     The final boss: attacks, movement, look.
  life.js     Cave creatures: wicklings and grazers.
  expansion.js  Fault Lines: cave-ins, refinery, contracts, guardians.
  game.js     Rules, controls, sound, shops, saving.
  index.html  Page layout and interface styling.

Edit in any text editor, save, refresh the page. If world layout or ore
placement changed, choose New game to see it.

In the game, press M for the Workshop: live sliders plus a block of text you
can paste into config.js. In the browser console, `game` is the live game,
e.g.  game.coins = 99999   or   game.up.drill = 5

QUICK IDEAS
  Roomier tanks:  upgrades.tank values
  Fewer eruptions: gas.eruptChance [0, 0]
  More ruins:     ruins.chance 0.06
  Gentler caves:  life.nests 0.05
  More windfalls: raise `count` in treasures
  Steadier roofs: expansion.caveIn.span 7
  Safety net:     emergencyAid true (or the switch on the title and pause screens)
  Lighter loads:  load.liftLoss 0, load.extraFuel 0
  Practise the boss:  in the console, game.p.x = 800; game.p.y = game.boss.top * 48
  Easier boss:    boss.health 400 in config.js
  Calmer gas:     gas.every 40
  Relaxed mode:   tuning.fuelUse 0.5, tuning.damage 0
  Hard mode:      onDeath "permadeath"
  New mineral:    add a line at the end of `ores`
  Seventh tier:   add one more entry to costs, values and names of an upgrade

/* =====================================================================
   GLOAMDIG - everything you are likely to want to change lives here.
   Edit, save, refresh the browser. No build step.
   Changes to `world`, `strata` or ore placement need a New game.
   ===================================================================== */
window.CONFIG = {

  /* Global multipliers. 1 = normal. The in-game Workshop (press M) has
     sliders for these and prints a block you can paste back in here. */
  tuning: {
    gravity: 1,
    lift: 1,
    drillSpeed: 1,
    fuelUse: 1,
    lamp: 1,
    prices: 1,
    damage: 1,
    heat: 1,
    glide: 1,
    zoom: 1
  },

  start: { coins: 40, items: { patch: 1, cell: 1, charge: 0, recall: 1, quarry: 0, thermal: 0, pad: 0, ledge: 1 } },

  world: {
    width: 36,            // tiles, keep at 34 or more so the colony fits
    depth: 800,           // tiles; the last 16 rows are the boss chamber
    metresPerTile: 2,
    shallowOre: 0.45,     // richness at the surface compared with below row 70
    oreChance: 0.075,     // share of ground that holds something valuable
    boulderChance: 0.09,  // these three are the values reached at the bottom
    gasChance: 0.035,
    brineChance: 0.05,
    boulderFrom: 50,      // first row with boulders (50 rows = 100 m)
    gasFrom: 110,         // first row each hazard can appear on
    brineFrom: 240,
    caves: 105,
    coreRows: [70, 200, 370, 560, 750]  // one beacon core on each row
  },

  physics: {
    gravity: 800, lift: 1350, maxRise: 300, maxFall: 640,
    walkAccel: 1100, maxWalk: 230,
    glideGround: 0.05,    // share of your speed left one second after letting go
    glideAir: 0.28,       // higher = you coast further
    drillCarry: 110,      // push you keep after breaking through sideways
    safeLanding: 440,     // impacts faster than this hurt
    landingDamage: 0.05,
    digTime: 0.5,         // seconds for one tile at the surface, basic drill
    hardnessPerRow: 0.0065
  },

  /* Beats a minute: underground, `tempo` when calm, up to `rush` more as things get tense. The score is in music.js.
     `blend`: metres over which shallow mining music turns into middle, then middle into deep. */
  music: { volume: 1, surfaceTempo: 112, tempo: 108, rush: 26, fightTempo: 150, blend: [[200, 440], [760, 1040]] },

  /* Units burned per second. idle keeps the cooling running while you sit still
     underground; parked at the colony costs nothing. The gauge drops a whole
     unit at a time, then pixel by pixel from "very low" on. alarm = share of the tank left when
     each warning starts: low, very low, critical. */
  fuel: { idle: 0.02, moving: 0.36, drilling: 0.42, price: 1, alarm: [0.2, 0.1, 0.05] },
  /* What a full load costs you. Lighter ore, or ejecting some, eases both. */
  load: { liftLoss: 0.3, extraFuel: 0.6 },
  repairPrice: 3,         // per point of hull at the Fabrication bay

  /* Starting value of the "Emergency aid" switch on the title and pause screens.
     On: with no credits, the colony gives half a tank and half a hull for free. */
  emergencyAid: false,

  /* Pockets blow when you drill them. They also rupture on their own nearby,
     after a hiss. Venting air (hold Q) deflects most of the blast.
     erupt: the ground can also blow out right under a fresh hole. eruptChance is
     per tile dug, at the first row and at the bottom; eruptWarning is all you get. */
  gas: { eruptFrom: 35, eruptChance: [0.008, 0.022], eruptGap: 7, eruptWarning: 0.45, eruptPower: 1.25,
         every: 10, warning: 1.5, damage: 7, damagePerRow: 0.05, heat: 22, reach: 3.4, deflect: 0.85 },

  /* Below heatFrom the rock warms you up. At 100 the hull starts to cook. */
  heat: { from: 330, maxPerSecond: 6.5, damagePerSecond: 5, ventCooling: 14, surfaceCooling: 30, shallowCooling: 7 },
  air: { ventPerSecond: 12, refillPerSecond: 3, passiveCooling: 0.025 },  // passive = per point of air capacity

  boss: { health: 900, reward: 25000, drillDamage: 7, openTime: 3.6, touchDamage: 26, shockDamage: 34,
          shardDamage: 13, pulseDamage: 16, pulseHeat: 35, reflectDamage: 9 },

  /* Creatures in natural caves. Each nest wakes once; whatever wakes stays in the
     world, saved with it, until killed. drillHurt = seconds of drilling to kill a
     wickling with the first drill. max = how many can be awake near you. */
  life: { from: 30, nests: 0.13, grazers: 0.35, max: 7, drillHurt: 0.4, speed: 88, sight: 1.15, bite: 2.2, bitePerRow: 0.013, grazerOre: 2 },

  /* Rare finds that pay cash on the spot and take no cargo space.
     from/to = rows, count = how many are buried per world.
     look: drone | geode | comet | orrery | jar | star */
  treasures: [
    { name: "Lost payroll drone",  value: 350,   from: 12,  to: 130, count: 3, look: "drone" },
    { name: "Thunder geode",       value: 900,   from: 70,  to: 260, count: 3, look: "geode" },
    { name: "Frozen comet shard",  value: 2400,  from: 200, to: 420, count: 3, look: "comet" },
    { name: "Clockwork orrery",    value: 5500,  from: 340, to: 580, count: 3, look: "orrery" },
    { name: "Jar of aurora",       value: 7500,  from: 480, to: 720, count: 2, look: "jar" },
    { name: "Sleeping star",       value: 16000, from: 640, to: 780, count: 1, look: "star" }
  ],

  /* Ruins of the first colony, rolled fresh for every world: how many, how deep,
     how big and what is inside. chance = odds per row of one starting there,
     minGap = rows between them, gadget = odds one holds a schematic from `relics`,
     vault = odds of a rare find inside. The rest hold cash or supplies.
     Averages about 13 per world, usually 7 to 18. For more ruins, raise chance or lower minGap. */
  ruins: {
    from: 25, chance: 0.03, minGap: 14, width: [4, 9], height: [2, 4],
    gadget: 0.55, vault: 0.2, cash: 0.35, cashBase: 80, cashPerRow2: 0.011,
    notes: [
      "Whose turn is it to feed the grazer? It is not a pet. It has a name, but it is not a pet.",
      "Shift list, week nine. Three names are crossed out, then written back in, then crossed out by someone else.",
      "The kettle works. The lift does not. Morale is roughly even.",
      "I painted a window on the bunk wall. Yesterday I caught Bram checking the weather.",
      "Reminder: tap the walls before you sleep. If the walls tap back, sleep somewhere else.",
      "We left the spares here for whoever comes next. If that is you, hello. Sorry about the dust.",
      "Sealed this room from the outside. Then remembered which side I was on. Cutting my way out now.",
      "Ilse says the dark is just light that has not been dug up yet. Ilse has been down here a while."
    ]
  },
  /* Gadgets. Ruins hold the schematics, each at most once, and a world may not hold
     them all. Build them at the Fabrication bay: needs = ore ids and amounts, paid in
     over as many trips as you like. Their effects live in game.js. */
  relics: [
    { id: "fork", needs: { cobalt: 4, cuprite: 3 },  name: "Prospector's fork", blurb: "Hums near rare valuables and shows you the way",
      log: "Station Ember, day 12. We are not the first plan for this planet, only the first to land. The ground rings when you strike it. Bram made a tuning fork from a broken strut, and it hums when there is something good nearby. He says the planet is humming back. We all laughed." },
    { id: "gimbal", needs: { cuprite: 4, halite: 3 }, name: "Feather gimbal", blurb: "Hard landings no longer hurt",
      log: "Day 40. Shaft two reached the basalt. Falls were our worst injury until Ilse built the gimbal out of a chair and two door springs. She has not told us which doors. We will find out." },
    { id: "lens", needs: { halite: 3, sulphur: 3 }, name: "Hush lens", blurb: "Wicklings notice your lamp from half as far",
      log: "Day 77. The little lamp-eaters are not hunting us. They hunt light, because down here light means something has cracked open. The hush lens bends the glow low. Walk softly and they drift right past." },
    { id: "rack", needs: { cuprite: 5, violetite: 2 }, name: "Folding rack", blurb: "Adds 4 cargo slots",
      log: "Day 131. Nobody goes up any more unless the bay is full. I keep designing better racks so that nobody has a reason to. I think I know what that says about me." },
    { id: "cold", needs: { cryolite: 4, halite: 3 }, name: "Cold stone", blurb: "Rock heat builds a third slower",
      log: "Day 190. We found a stone that never warms. The drawings here are for a case to carry a chip of it. Bram sleeps with his. He says the humming has words now, or nearly. I have moved his bunk closer to the lift." },
    { id: "seal", needs: { violetite: 3, iridium: 3 }, name: "Founder's seal", blurb: "The Assay office pays 10% more",
      log: "Day 214. We voted to stop digging. Then we voted again. The seal goes to whoever leads the last crew down, so I suppose it is mine, and it stays with me. Cut your own from the drawing. I will not mind. They always paid the seal a little extra." },
    { id: "heart", needs: { sulphur: 3, cryolite: 3 }, name: "Ember heart", blurb: "Your air refills twice as fast",
      log: "Day 230. It is not a deposit. It is asleep, and every signal we send home is a voice in its bedroom. We are turning the transmitter off and walking away from it. If someone comes after us and needs to call out, they will have to wake it first. I am sorry. The drawings for the ember heart are yours. Breathe." }
  ],

  /* Fault Lines, the expansion */
  expansion: {
    caveIn: { from: 15, span: 5, warning: 2.2, damage: 9, damagePerRow: 0.05 },   // span = unsupported tiles in a row before the roof goes
    contracts: { baseTime: 150, timePerRow: 0.75, orePay: 2.6, cratePay: 160, cratePayPerRow2: 0.03, deposit: 0.1, refresh: 300 },
    guardians: [
      { core: 1, kind: "bellows", name: "The Bellows", health: 260, damage: 11, shot: 6, reward: 2500, hint: "The Bellows wakes. Keep away while it breathes in, then drill its side while it breathes out." },
      { core: 3, kind: "loom", name: "The Loom", health: 540, damage: 20, reward: 9000, hint: "The Loom wakes. Drill its shuttles, and mind the threads when they light up." }
    ],
    alloys: {
      bluesteel: { name: "Blue steel",   color: "#7da2e8", value: 260,   from: { cobalt: 3, cuprite: 2 } },
      saltglass: { name: "Salt glass",   color: "#f7e6a8", value: 760,   from: { halite: 3, sulphur: 2 } },
      wire:      { name: "Violet wire",  color: "#b48cff", value: 900,   from: { violetite: 2, cuprite: 2 } },
      cryo:      { name: "Cryo-iridium", color: "#bfeaff", value: 2600,  from: { cryolite: 2, iridium: 1, cobalt: 2 } },
      staralloy: { name: "Star alloy",   color: "#ff9c7a", value: 7000,  from: { corestone: 1, xenotime: 2, halite: 1 } }
    },
    recipes: {
      props:   { name: "Steel props, 6",    blurb: "Hold up wide tunnels", item: "prop", count: 6, from: { bluesteel: 1 } },
      thermal: { name: "Thermal patches, 2", blurb: "Block heat for 45 seconds each", item: "thermal", count: 2, from: { saltglass: 1 } },
      quarry:  { name: "Quarry charges, 2", blurb: "Clear a 7x7 block each", item: "quarry", count: 2, from: { saltglass: 1, bluesteel: 1 } },
      optics:  { name: "Wire optics",       blurb: "Permanent: headlamp reaches 20% further", gear: true, from: { wire: 1 } },
      jacket:  { name: "Cryo jacket",       blurb: "Permanent: rock heat builds a third slower", gear: true, from: { cryo: 1 } },
      starbit: { name: "Star bit",          blurb: "Permanent: drill is 25% stronger, on bosses too", gear: true, from: { staralloy: 1 } }
    }
  },

  /* "rescue": lose your cargo and a share of coins, keep playing. Both wait in the
     wreck where you fell, for as long as `wrecks` newer ones have not replaced it.
     "permadeath": the save is wiped. */
  onDeath: "rescue",
  rescueFee: 0.15,
  wrecks: 3,

  /* weight = how much one piece slows your climb (1 = normal).
     peak = row where it is most common, spread = how far it strays.
     shape: shard | hex | cube | drop | orb | star
     Add your own entry at the END of the list so old saves keep working. */
  ores: [
    { id: "cobalt", name: "Raw cobalt", weight: 1, value: 20,    peak: 8,   spread: 75, rarity: 1.0, color: "#5d8df0", shape: "cube" },
    { id: "cuprite", name: "Cuprite", weight: 1.2,    value: 45,    peak: 72,  spread: 80, rarity: 0.9, color: "#f0854e", shape: "hex" },
    { id: "halite", name: "Halite", weight: 0.5,     value: 70,    peak: 155, spread: 82, rarity: 0.9, color: "#f4f1e6", shape: "cube" },
    { id: "sulphur", name: "Sulphur glass", weight: 0.6, value: 130,   peak: 240, spread: 85, rarity: 0.8, color: "#ffd23e", shape: "shard" },
    { id: "violetite", name: "Violetite", weight: 0.9,  value: 240,   peak: 330, spread: 88, rarity: 0.8, color: "#c08aff", shape: "shard" },
    { id: "cryolite", name: "Cryolite", weight: 0.7,   value: 420,   peak: 430, spread: 90, rarity: 0.7, color: "#8fe6ff", shape: "hex" },
    { id: "iridium", name: "Iridium", weight: 2,    value: 700,   peak: 530, spread: 92, rarity: 0.7, color: "#dfe7f2", shape: "orb" },
    { id: "xenotime", name: "Xenotime", weight: 1.1,   value: 1150,  peak: 635, spread: 92, rarity: 0.6, color: "#ff7fb4", shape: "shard" },
    { id: "corestone", name: "Corestone", weight: 1.5,  value: 1900,  peak: 750, spread: 85, rarity: 0.5, color: "#ff6a3d", shape: "star" }
  ],

  /* Ground layers, top to bottom. strataBlend = rows over which one fades into the next. */
  strataBlend: 70,
  strata: [
    { from: 0,   name: "Ash Regolith",    color: "#56627c", speck: "#76839f" },
    { from: 110,  name: "Blue Basalt",     color: "#2f5877", speck: "#4a7c9f" },
    { from: 255, name: "Violet Schist",   color: "#584378", speck: "#7b62a0" },
    { from: 400, name: "Sulphur Beds",    color: "#7d7038", speck: "#a69850" },
    { from: 560, name: "Verdigris Deep",  color: "#2b6a5e", speck: "#469483" },
    { from: 700, name: "Mantle's Edge",   color: "#3a3440", speck: "#66566a" }
  ],

  /* Every track: values[] and costs[] must be the same length.
     Add more entries for more tiers. */
  upgrades: {
    drill:   { label: "Drill",   blurb: "Cuts rock faster",            costs: [0,150,600,3000,12000,40000], values: [1,1.5,2.3,3.6,5.5,8],
               names: ["Survey bit","Carbide bit","Tri-cone bit","Resonance bit","Plasma cutter","Phase cutter"] },
    /* absorb = share of impact damage (hard landings, blasts, boss slams) soaked up */
    hull:    { label: "Hull",    blurb: "Survives more knocks",        absorb: [0,0.15,0.3,0.45,0.6,0.75],
               costs: [0,150,600,3000,12000,40000], values: [20,35,60,100,160,240],
               names: ["Stamped alloy","Ribbed alloy","Titanium shell","Basalt weave","Ceramic plate","Iridium plate"] },
    thrusters: { label: "Thrusters", blurb: "Climbs quicker, lifts more", costs: [0,150,600,3000,12000,40000], values: [1,1.2,1.45,1.75,2.1,2.5],
               names: ["Cold gas","Hydrazine","Twin nozzle","Ion ring","Plasma ring","Grav ring"] },
    tank:    { label: "Fuel tank", blurb: "Stay down longer",          costs: [0,120,500,2600,10000,36000], values: [15,22,31,42,56,72],
               names: ["Survey tank","Ferry tank","Dual tank","Cryo tank","Hauler tank","Fusion bottle"] },
    hold:    { label: "Cargo bay", blurb: "Carry more home",           costs: [0,120,500,2600,10000,36000], values: [8,13,20,28,38,52],
               names: ["Sample tray","Ore bin","Double bin","Hopper","Freight bay","Bulk bay"] },
    lamp:    { label: "Headlamp", blurb: "See further in the dark",    costs: [0,100,400,1800,8000,28000],  values: [165,215,270,330,400,500],
               names: ["Helmet lamp","Halogen","Arc lamp","Floodlight","Lidar flood","Full spectrum"] },
    /* metres of dirt you can read clearly; see murk below */
    radio:   { label: "Radio",   blurb: "Shows what's buried in the dirt around you", costs: [0,60,250,1000,4500,16000], values: [4,6,9,12,16,22],
               names: ["Crystal set","Valve radio","Echo sounder","Ground radar","Deep radar","Mantle array"] },
    air:     { label: "Air system",  blurb: "Cools you, deflects blasts",  costs: [0,150,600,3000,10000,36000],  values: [20,35,55,80,110,150],
               names: ["Hand pump","Compressor","Twin scrubber","Cryo loop","Vortex chiller","Storm core"] }
  },

  /* Dirt gets harder to read the deeper it is. From row `from` down, whatever is buried
     past the radio's range fades out over `blur` metres. By row `full` only 1 - `max` of
     it still shows. max: 0 turns this off. */
  murk: { from: 15, full: 400, max: 0.94, blur: 5 },

  items: {
    patch:  { label: "Hull patch",   key: "1", price: 60,  heal: 30,  blurb: "Restores 30 hull on the spot" },
    cell:   { label: "Fuel cell",    key: "2", price: 50,  fuel: 20,  blurb: "Adds 20 fuel to the tank" },
    charge: { label: "Blast charge", key: "3", price: 120, radius: 1, bossDamage: 35, blurb: "Clears a 3x3 block, boulders too" },
    recall: { label: "Teleport home", key: "4", price: 200,          blurb: "One-way jump up to the colony" },
    quarry: { label: "Quarry charge", key: "5", price: 650, radius: 3, bossDamage: 90, keepOre: true, blurb: "Clears a 7x7 block and scoops the ore into your cargo bay" },
    thermal: { label: "Thermal patch", key: "6", price: 400, cool: 45, blurb: "Drops heat to zero and blocks it for 45 seconds" },
    pad:    { label: "Teleport pad", key: "7", price: 1500, pad: true, blurb: "Plant it underground for free two-way trips. One pad at a time" },
    prop:   { label: "Steel prop", key: "8", price: 45, prop: true, expansion: true, blurb: "Holds up a wide tunnel so the roof stays put" },
    ledge:  { label: "Ledge", key: "9", price: 45, ledge: true, blurb: "Bolts into a shaft so you can stand and drill sideways. Hold down to drop through" }
  },

  colors: { hull: "#e9eef5", trim: "#2f7f9e", ring: "#8a97ad", flame: "#7fe3f0", lamp: "#ffd27a" },

  /* Address of the speedrun leaderboard (the server folder). Empty turns it off. */
  leaderboard: "https://gloamdig-leaderboard.gloamdig.workers.dev",

  /* Optional code hooks. `game` is the live game, also at window.game.
     Example: onDig(game, tile) { if (tile.kind === "ore") game.coins += 1; } */
  hooks: {
    onStart(game) {},
    onTick(game, dt) {},
    onDig(game, tile) {},      // tile = { kind, x, y, ore }
    onSell(game, total) {}
  }
};

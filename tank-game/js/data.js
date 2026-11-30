/* data.js - static game data. Progression numbers come from the original
 * repository's PlayerExpResource.xlsx and server controllers. */
window.TF = window.TF || {};
(function (TF) {
  'use strict';

  TF.GAME_NAME = 'The Fight of Tanks';
  TF.SAVE_KEY = 'fightOfTanks.v1';

  // [level, expToNextLevel, goldReward, gemReward]  (PlayerExpResource.xlsx)
  TF.EXP_TABLE = [
    [1,10,500,0],
    [2,50,1274,0],
    [3,83,2202,541],
    [4,142,2936,541],
    [5,228,4060,643],
    [6,343,4872,1286],
    [7,486,6146,1470],
    [8,658,7024,1470],
    [9,861,7488,1640],
    [10,1094,8424,2460],
    [11,1114,8883,2697],
    [12,1306,9870,2697],
    [13,1512,10350,2925],
    [14,1731,11385,2925],
    [15,1962,11858,4184],
    [16,2206,12936,4184],
    [17,2461,13428,4456],
    [18,2729,14547,4456],
    [19,3009,15041,4720],
    [20,3300,16198,4720],
    [21,3354,16702,4972],
    [22,3588,17895,4972],
    [23,3827,18405,5216],
    [24,4070,19632,5216],
    [25,4318,20144,6820],
    [26,4569,21403,6820],
    [27,4825,21930,7105],
    [28,5085,23220,7105],
    [29,5348,23742,7385],
    [30,5616,25061,7385],
    [31,5772,25593,7660],
    [32,6083,26940,7660],
    [33,6400,27500,7930],
    [34,6723,28875,7930],
    [35,7052,29421,9828],
    [36,7387,30822,9828],
    [37,7728,31372,10134],
    [38,8075,32798,10134],
    [39,8428,33373,10434],
    [40,8786,34824,10434],
    [41,8836,35400,10734],
    [42,9177,36875,10734],
    [43,9522,36875,10734],
    [44,9872,38948,11022],
    [45,10226,38948,12859],
    [46,10585,38948,12859],
    [47,10948,39520,13188],
    [48,11315,39520,13188],
    [49,11687,39520,13188],
    [50,12063,40092,13517],
    [51,12616,40092,13517],
    [52,12488,40092,13517],
    [53,12846,40638,13839],
    [54,13207,40638,13839],
    [55,13571,40638,15816],
    [56,13939,41184,16176],
    [57,14309,41184,16176],
    [58,14683,41184,16176],
    [59,15059,41730,16536],
    [60,15439,41730,16536],
    [61,17988,41730,16536],
    [62,18539,42224,16888],
    [63,19097,42224,16888],
    [64,19664,42224,16888],
    [65,20238,42744,17232],
    [66,20819,42744,17232],
    [67,21408,42744,17232],
    [68,22004,42744,17232],
    [69,22607,42744,17232],
    [70,0,42744,17232]
  ];

  // Mirrors the original server constants
  TF.RANK_SIZE = 20;            // BattleController.RANK_SIZE
  TF.ENERGY_MAX = 60;           // client shows "x/60"
  TF.ENERGY_REGEN_SECONDS = 30; // cronEnergyScheduler: +1 energy / 30 s
  TF.ENERGY_COST = 5;           // cost of one deployment
  TF.START_ENERGY = 60;

  TF.WORLD_W = 2000;
  TF.WORLD_H = 1400;
  TF.WORLD_MARGIN = 90;         // cliff border thickness

  /* Enemy blueprints. */
  TF.ENEMY_TYPES = {
    scout: { name: 'Scout Tank', hp: 40, speed: 150, r: 17, scale: 0.8, turn: 6, turret: 5,
      cd: 1.5, dmg: 7, bspeed: 440, range: 380, pref: 230, score: 50, aim: 0.7, burst: 1, spread: 0.12 },
    soldier: { name: 'Gold Tank', hp: 80, speed: 105, r: 21, scale: 1, turn: 4.5, turret: 4,
      cd: 1.4, dmg: 10, bspeed: 470, range: 440, pref: 300, score: 100, aim: 0.8, burst: 1, spread: 0.08 },
    heavy: { name: 'Heavy Tank', hp: 230, speed: 68, r: 28, scale: 1.3, turn: 3, turret: 3,
      cd: 2.2, dmg: 15, bspeed: 420, range: 500, pref: 340, score: 250, aim: 0.85, burst: 2, spread: 0.16 },
    giant: { name: 'Giant Tank', hp: 2000, speed: 62, r: 62, scale: 2.5, turn: 2.2, turret: 2.2,
      cd: 1.8, dmg: 14, bspeed: 460, range: 700, pref: 380, score: 2500, aim: 0.9, burst: 3, spread: 0.2, boss: true }
  };

  /* Level definitions. objective: 'kills' (destroy target tanks) or 'boss'. */
  TF.LEVELS = [
    { id: 1, name: 'Dune Outpost', desc: 'Clear the outpost of enemy tanks.',
      objective: 'kills', target: 14, time: 100, maxAlive: 5, spawnEvery: 3.2, mix: { scout: 5, soldier: 5 },
      theme: { sand: [214, 160, 74], ridge: [176, 118, 48], light: [240, 196, 112], rock: [112, 76, 48] },
      seed: 11, rocks: 12, palms: 7, crateRows: 6, music: 1 },
    { id: 2, name: 'Cargo Yard', desc: 'Hold the yard against growing waves.',
      objective: 'kills', target: 22, time: 110, maxAlive: 7, spawnEvery: 2.8, mix: { scout: 4, soldier: 6, heavy: 2 },
      theme: { sand: [206, 168, 98], ridge: [170, 130, 70], light: [232, 200, 140], rock: [96, 80, 64] },
      seed: 23, rocks: 10, palms: 4, crateRows: 9, music: 2 },
    { id: 3, name: 'Giant Tank', desc: 'Destroy the Giant Tank before time runs out.',
      objective: 'boss', boss: 'giant', bossHp: 2000, time: 120, maxAlive: 4, spawnEvery: 6, mix: { scout: 3, soldier: 6 },
      theme: { sand: [222, 152, 64], ridge: [182, 108, 40], light: [246, 186, 100], rock: [120, 70, 42] },
      seed: 37, rocks: 12, palms: 6, crateRows: 8, music: 0 },
    { id: 4, name: 'Canyon Run', desc: 'Fight through a crowded canyon floor.',
      objective: 'kills', target: 32, time: 120, maxAlive: 9, spawnEvery: 2.4, mix: { scout: 4, soldier: 6, heavy: 3 },
      theme: { sand: [196, 128, 80], ridge: [156, 92, 52], light: [224, 160, 112], rock: [100, 58, 40] },
      seed: 41, rocks: 20, palms: 3, crateRows: 5, music: 1 },
    { id: 5, name: 'Iron Fortress', desc: 'Take down the armored Giant Tank and its guard.',
      objective: 'boss', boss: 'giant', bossHp: 3600, time: 150, maxAlive: 6, spawnEvery: 4.5, mix: { scout: 3, soldier: 5, heavy: 3 },
      theme: { sand: [188, 150, 104], ridge: [146, 112, 72], light: [214, 184, 140], rock: [78, 70, 64] },
      seed: 53, rocks: 14, palms: 3, crateRows: 10, music: 2 }
  ];

  TF.UPGRADES = [
    { id: 'armor',  name: 'Armor Plating', desc: '+18 max health per level', max: 5, costs: [1500, 3500, 7000, 12000, 20000] },
    { id: 'damage', name: 'Cannon Power',  desc: '+12% shell damage per level', max: 5, costs: [1500, 3500, 7000, 12000, 20000] },
    { id: 'reload', name: 'Autoloader',    desc: '-8% reload time per level', max: 5, costs: [1500, 3500, 7000, 12000, 20000] },
    { id: 'engine', name: 'Engine Tuning', desc: '+6% speed per level', max: 5, costs: [1500, 3500, 7000, 12000, 20000] }
  ];
  TF.ENERGY_REFILL_GEM_COST = 20;

  /* Lifetime missions (claim once). stat names are tracked by Progress. */
  TF.MISSIONS = [
    { id: 'kills50',  name: 'Tank Hunter',    desc: 'Destroy 50 enemy tanks', stat: 'kills', goal: 50, gold: 1500, gem: 20 },
    { id: 'crates60', name: 'Demolition',     desc: 'Smash 60 crates and barrels', stat: 'props', goal: 60, gold: 1200, gem: 15 },
    { id: 'boss1',    name: 'Giant Slayer',   desc: 'Defeat a Giant Tank', stat: 'bosses', goal: 1, gold: 3000, gem: 40 },
    { id: 'score2000', name: 'High Roller',   desc: 'Score 2,000 in a single battle', stat: 'bestScore', goal: 2000, gold: 2500, gem: 30 },
    { id: 'wins5',    name: 'Veteran',        desc: 'Win 5 battles', stat: 'wins', goal: 5, gold: 2000, gem: 25 },
    { id: 'combo8',   name: 'Chain Reaction', desc: 'Reach an 8x kill combo', stat: 'bestCombo', goal: 8, gold: 1800, gem: 20 }
  ];

  TF.PICKUPS = {
    repair: { name: 'Repair Kit', color: '#5df28a' },
    rapid:  { name: 'Rapid Fire', color: '#ffd23f' },
    shield: { name: 'Shield',     color: '#4cc9ff' }
  };
})(window.TF);

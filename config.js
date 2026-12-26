// Every number you can change in Developer Mode (developer.html).
// Each field: [key, label, default value, unit, extra note]
// Saved changes are stored in settings.json; delete that file to go back to these defaults.

const unitFields = (hp, armor, dmgMin, dmgMax, attackTime, range, speed, projSpeed, cost, bounty, cooldown) => [
  ['hp', 'Health', hp],
  ['armor', 'Armor', armor, '', 'Each point blocks about 6% of attack damage'],
  ['dmgMin', 'Attack damage (min)', dmgMin],
  ['dmgMax', 'Attack damage (max)', dmgMax],
  ['attackTime', 'Time between attacks', attackTime, 's', 'Lower = faster attacks'],
  ['range', 'Attack range', range, 'px'],
  ['speed', 'Movement speed', speed, 'px/s'],
  ...(projSpeed ? [['projSpeed', 'Projectile speed', projSpeed, 'px/s']] : []),
  ['cost', 'Cost', cost, 'gold'],
  ['bounty', 'Gold you get for killing one', bounty, 'gold'],
  ['cooldown', 'Spawn cooldown', cooldown, 's'],
];

const SETTINGS = [
  { id: 'game', title: 'Game', icon: 'game', fields: [
    ['goldPerSec', 'Passive gold per second', 5, 'gold/s'],
    ['startGold', 'Starting gold', 0, 'gold'],
    ['worldWidth', 'Battlefield width', 2880, 'px', 'At least 1400'],
    ['towerGap', 'Tower distance from its Ancient', 640, 'px'],
    ['spawnBehind', 'Units appear behind their Ancient by', 25, 'px'],
    ['waveSpeedup', 'Enemy waves speed up per spawn', 0.06, 's'],
    ['knockChance', 'Chance a melee creep or hero hit throws the target back', 18, '%', 'Keeps fights moving'],
    ['knockCreep', 'Throw distance: creep hits creep', 45, 'px', 'Siege carts are never thrown'],
    ['knockHeroCreep', 'Throw distance: hero hits creep', 110, 'px'],
    ['knockHeroHero', 'Throw distance: hero hits hero', 60, 'px', 'Creeps hitting heroes push them 20 px'],
    ['fortifyDuration', 'Fortify: tower and Ancient can not be damaged for', 4, 's'],
    ['fortifyCooldown', 'Fortify: cooldown', 180, 's', 'Ready again right away if your tower falls'],
  ] },
  { id: 'ancient', title: 'Ancient', icon: 'ancient', fields: [
    ['hp', 'Health', 1500],
    ['armor', 'Armor', 13],
  ] },
  { id: 'tower', title: 'Tower', icon: 'tower', fields: [
    ['hp', 'Health', 750],
    ['armor', 'Armor', 12],
    ['dmgMin', 'Attack damage (min)', 100],
    ['dmgMax', 'Attack damage (max)', 120],
    ['attackTime', 'Time between attacks', 1.0, 's'],
    ['range', 'Attack range', 338, 'px'],
    ['projSpeed', 'Shot speed', 330, 'px/s'],
    ['bounty', 'Gold for destroying it', 100, 'gold'],
  ] },
  { id: 'melee', title: 'Melee Creep', icon: 'melee', fields: unitFields(420, 2, 19, 23, 1.0, 44, 85, 0, 20, 8, 1.5) },
  { id: 'ranged', title: 'Ranged Creep', icon: 'ranged', fields: unitFields(230, 0, 21, 26, 1.0, 220, 85, 396, 30, 12, 2.5) },
  { id: 'siege', title: 'Siege Creep', icon: 'siege', fields: unitFields(700, 0, 35, 46, 3.0, 304, 70, 484, 60, 20, 6) },
  { id: 'cm', title: 'Crystal Maiden', icon: 'cm', fields: [
    ...unitFields(900, 2, 30, 36, 1.7, 264, 56, 396, 120, 60, 30),
    ['novaDamage', 'Crystal Nova damage', 160],
    ['novaRadius', 'Crystal Nova area (radius)', 110, 'px'],
    ['novaRange', 'Crystal Nova cast range', 308, 'px'],
    ['novaCooldown', 'Crystal Nova cooldown', 5, 's'],
    ['slowDuration', 'Slow duration', 2, 's'],
    ['slowPercent', 'Slow strength', 30, '%', 'Movement, attack and animation speed lost'],
    ['novaEffect', 'Ice blast shown on screen for', 0.55, 's'],
    ['freezeRadius', 'Death freeze area (radius)', 150, 'px'],
    ['freezeDuration', 'Death freeze (frozen feet) duration', 2, 's'],
  ] },
  // Dazzle (Dota: 575 range, 1.7 attack time, 305 move speed, 1200 projectile speed)
  { id: 'dazzle', title: 'Dazzle', icon: 'dazzle', fields: [
    ...unitFields(850, 2, 44, 50, 1.5, 253, 61, 528, 120, 60, 30),
    ['waveTargets', 'Shadow Wave: allies healed', 3, '', 'Heroes first, then random allies (Dazzle also heals himself)'],
    ['waveHeal', 'Shadow Wave: heal', 15, '% of max HP'],
    ['waveRadius', 'Shadow Wave: reach', 209, 'px'],
    ['waveCooldown', 'Shadow Wave: cooldown', 8, 's'],
    ['waveDamage', 'Shadow Wave: damage to enemies near each healed ally', 90],
    ['waveDamageRadius', 'Shadow Wave: damage reach around each healed ally', 80, 'px'],
    ['graveDuration', 'Shallow Grave: cannot die for', 3, 's'],
    ['graveCooldown', 'Shallow Grave: cooldown', 20, 's'],
  ] },
  // Kez (Dota: melee, katana 1.1 attack time; Echo Slash: dash, slash, echo slash, slow)
  { id: 'kez', title: 'Kez', icon: 'kez', fields: [
    ...unitFields(1000, 4, 46, 52, 1.0, 66, 62, 0, 130, 65, 30),
    ['slashCooldown', 'Echo Slash: cooldown', 8, 's'],
    ['dashDistance', 'Echo Slash: dash distance', 110, 'px'],
    ['slashLength', 'Echo Slash: area in front', 150, 'px'],
    ['slashDamage', 'Echo Slash: damage per wave', 100, '% of attack'],
    ['slashDelay', 'Echo Slash: delay before 2nd wave', 1.0, 's'],
    ['slashSlow', 'Echo Slash: movement slow', 50, '%'],
    ['slashSlowDuration', 'Echo Slash: slow duration', 1.5, 's'],
    ['deathDamage', 'Death spin: damage', 320],
    ['deathRadius', 'Death spin: area (radius)', 170, 'px'],
    ['deathKnock', 'Death spin: knocks enemies back', 60, 'px'],
    ['deathGather', 'Death spin: gathering time', 0.7, 's'],
  ] },
  { id: 'upgrades', title: 'Upgrades', icon: 'upgrades', fields: [
    ['unlockTime', 'Upgrades unlock after', 30, 's', 'After that, upgrades only need gold'],
    ['costGrowth', 'Each upgrade level costs more by', 45, '%'],
    ['incomeStep', 'Gold income: extra gold per second per level', 1.5, 'gold/s'],
    ['incomeMax', 'Gold income: max levels', 5],
    ['incomeCost', 'Gold income: first upgrade cost', 60, 'gold'],
    ['capStart', 'Gold capacity at start', 100, 'gold', 'Keep below hero cost so heroes need an upgrade first'],
    ['capStep', 'Gold capacity: extra per level', 75, 'gold'],
    ['capMax', 'Gold capacity: max levels', 5],
    ['capCost', 'Gold capacity: first upgrade cost', 40, 'gold'],
    ['cdStep', 'Faster cooldowns: per level', 10, '%'],
    ['cdMax', 'Faster cooldowns: max levels', 5],
    ['cdCost', 'Faster cooldowns: first upgrade cost', 50, 'gold'],
    ['towerStep', 'Tower attack: extra damage per level', 15, '%'],
    ['towerMax', 'Tower attack: max levels', 4],
    ['towerCost', 'Tower attack: first upgrade cost', 80, 'gold'],
    ['meleeTierCost', 'Super Melee Creeps cost (Mega costs 2.2x)', 100, 'gold'],
    ['rangedTierCost', 'Super Ranged Creeps cost (Mega costs 2.2x)', 120, 'gold'],
    ['siegeTierCost', 'Super Siege Creeps cost (Mega costs 2.2x)', 150, 'gold'],
    ['superHp', 'Super creeps: health', 150, '%'],
    ['superDmg', 'Super creeps: damage', 130, '%', 'Keep a Super melee creep below a level 1 hero'],
    ['superArmor', 'Super creeps: extra armor', 2],
    ['megaHp', 'Mega creeps: health', 220, '%'],
    ['megaDmg', 'Mega creeps: damage', 200, '%'],
    ['megaArmor', 'Mega creeps: extra armor', 4],
    ['tierPrice', 'Super/Mega creeps cost more to spawn, per tier', 25, '%'],
    ['heroCost', 'Hero level 2 cost (each next level costs 60% more)', 150, 'gold'],
    ['heroMax', 'Hero upgrades (levels above 1)', 3],
  ] },
  // what each hero level adds (levels 2, 3 and 4 each add this much again)
  ...[['cm', 'Crystal Maiden', 'Crystal Nova', 'novaRadius', 'Crystal Nova area: extra radius per level', 10, 'px'],
      ['dazzle', 'Dazzle', 'Shadow Wave', 'waveTargets', 'Shadow Wave: extra allies healed per level', 1, ''],
      ['kez', 'Kez', 'Echo Slash', 'slashLength', 'Echo Slash area: extra length per level', 15, 'px']]
    .map(([id, name, spell, key, label, def, unit]) => ({ id: 'up_' + id, title: name + ' upgrades', icon: id, fields: [
      ['hp', 'Per level: extra health', 20, '%'],
      ['dmg', 'Per level: extra attack damage', 20, '%'],
      ['power', 'Per level: ' + spell + ' (and death spell) damage/heal', 25, '%'],
      ['cooldown', 'Per level: ' + spell + ' cooldown shorter by', 0.5, 's'],
      ['attackTime', 'Per level: time between attacks shorter by', 0.05, 's'],
      ['speed', 'Per level: extra movement speed', 3, 'px/s'],
      [key, label, def, unit],
    ] })),
  { id: 'rules', title: 'Damage rules', icon: 'rules', fields: [    ['piercingVsCreeps', 'Ranged creep damage vs units', 150, '%'],
    ['piercingVsBuildings', 'Ranged creep damage vs buildings', 35, '%'],
    ['normalVsBuildings', 'Melee creep damage vs buildings', 70, '%'],
    ['siegeVsBuildings', 'Siege creep damage vs buildings', 250, '%'],
    ['heroVsBuildings', 'Hero damage vs buildings', 50, '%'],
    ['siegeMagicResist', 'Siege creep spell resistance', 80, '%'],
    ['armorFactor', 'Armor strength', 6, '%', 'Damage blocked per armor point (Dota uses 6)'],
  ] },
  // [first wave, start delay, fastest delay, melee, ranged, siege, Crystal Maiden, Dazzle, Kez, enemy upgrade every (0 = never), enemy upgrades at start]
  ...[[5, 8, 6, 100, 0, 0, 0, 0, 0, 0, 0], [4.5, 7, 5, 70, 30, 0, 0, 0, 0, 0, 0], [4.5, 6.5, 4.6, 60, 28, 12, 0, 0, 0, 0, 0],
      [4.5, 6.5, 4.5, 58, 26, 12, 2, 1, 1, 0, 0], [4.2, 6.2, 4.3, 56, 25, 12, 3, 2, 2, 0, 0], [4.2, 6, 4.1, 54, 24, 12, 4, 3, 3, 0, 0],
      [4, 5.8, 3.9, 50, 24, 12, 5, 4, 4, 330, 0], [4, 5.6, 3.7, 48, 24, 12, 6, 5, 5, 300, 0], [3.8, 5.4, 3.5, 46, 24, 12, 7, 6, 6, 270, 0],
      [3.8, 5.2, 3.4, 44, 24, 12, 8, 7, 7, 260, 1], [3.6, 5, 3.2, 42, 24, 12, 9, 8, 8, 240, 2], [3.5, 4.8, 3.0, 40, 24, 12, 10, 9, 9, 220, 3]]
    .map(([first, start, min, m, r, s, cm, dz, kz, up, up0], i) => ({
    id: 'level' + (i + 1), title: 'Level ' + (i + 1) + ' enemy', icon: 'level' + (i + 1), fields: [
      ['firstWave', 'First enemy appears after', first, 's'],
      ['startDelay', 'Time between enemies at start', start, 's'],
      ['fastestDelay', 'Fastest time between enemies', min, 's'],
      ['melee', 'Melee creep share', m, '%'],
      ['ranged', 'Ranged creep share', r, '%'],
      ['siege', 'Siege creep share', s, '%'],
      ['cm', 'Crystal Maiden share', cm, '%'],
      ['dazzle', 'Dazzle share', dz, '%'],
      ['kez', 'Kez share', kz, '%'],
      ['upgradeEvery', 'Enemy gets an upgrade every', up, 's', '0 = never'],
      ['startUpgrades', 'Enemy upgrades at the start', up0, '', 'Some of its creeps start as Super'],
    ] })),
];

// defaults, with any saved values on top
function buildConfig(saved) {
  const C = {};
  for (const g of SETTINGS) {
    C[g.id] = {};
    for (const [key, , def] of g.fields) {
      const v = saved && saved[g.id] && saved[g.id][key];
      C[g.id][key] = typeof v === 'number' && isFinite(v) ? v : def;
    }
  }
  return C;
}

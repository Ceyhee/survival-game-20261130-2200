// Emberfall Vale — the game's rules and state, with no drawing and no browser in it:
// player, gather nodes, wolves, cinder bats, campfires, fences, the day/dusk/night
// clock, health/hunger/stamina, inventory and crafting. step() advances one fixed
// step and returns what happened as bit flags, so the caller can react without the
// world knowing about screens or sound. Nothing here allocates after createWorld
// returns, except the small arrays reset() rebuilds (nodes, wolves, bats).
import {
  BAT, CRAFT, CYCLE_LENGTH, DAY_CYCLE, FENCE, FIELD, FIRE, GATHER,
  INVENTORY_CAPS, PLAYER, VITALS, WOLF,
} from './config.js';

export const NODE_TREE = 'tree';
export const NODE_ROCK = 'rock';
export const NODE_BUSH = 'bush';

export const EVENT_HIT = 1;
export const EVENT_GATHER = 2;
export const EVENT_OVER = 4;
export const EVENT_CRAFT = 8;
export const EVENT_DAWN = 16;
export const EVENT_EAT = 32;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}
function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2, y: FIELD.height / 2 + 60,
    width: PLAYER.width, height: PLAYER.height,
    invulnerable: 0, timeSinceHit: 99, facing: 1,
  };
  const inventory = { wood: 0, stone: 0, berry: 0, torch: 0, stew: 0 };
  const state = {
    player, inventory,
    health: VITALS.maxHealth, hunger: VITALS.maxHunger, stamina: VITALS.maxStamina,
    day: 1, cycleTime: 0, phase: 'day', isNight: false, isDusk: false,
    score: 0, wolvesRepelled: 0, wolvesBitten: 0, gathered: 0, crafted: 0,
    elapsed: 0, over: false, moveTarget: null,
    nodes: [], wolves: [], bats: [], campfires: [], fences: [],
    spawnTimer: 0, nightSpawned: 0, message: '', messageTimer: 0,
  };

  function phaseAt(t) {
    if (t < DAY_CYCLE.day) return 'day';
    if (t < DAY_CYCLE.day + DAY_CYCLE.dusk) return 'dusk';
    return 'night';
  }

  function buildNodes() {
    const nodes = [];
    const kinds = [];
    for (let i = 0; i < 8; i += 1) kinds.push(NODE_TREE);
    for (let i = 0; i < 6; i += 1) kinds.push(NODE_ROCK);
    for (let i = 0; i < 6; i += 1) kinds.push(NODE_BUSH);
    for (let i = 0; i < kinds.length; i += 1) {
      // Scatter away from the home campfire at the centre; seeded, so repeatable.
      let x = 0; let y = 0; let tries = 0;
      do {
        x = 70 + random() * (FIELD.width - 140);
        y = 90 + random() * (FIELD.height - 180);
        tries += 1;
      } while (tries < 20 && dist(x, y, FIELD.width / 2, FIELD.height / 2) < 150);
      nodes.push({ kind: kinds[i], x, y, hitsLeft: GATHER.nodeHits, active: true });
    }
    return nodes;
  }

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2 + 60;
    player.invulnerable = 0;
    player.timeSinceHit = 99;
    player.facing = 1;
    inventory.wood = 0; inventory.stone = 0; inventory.berry = 0; inventory.torch = 0; inventory.stew = 0;
    state.health = VITALS.maxHealth;
    state.hunger = VITALS.maxHunger;
    state.stamina = VITALS.maxStamina;
    state.day = 1; state.cycleTime = 0; state.phase = 'day'; state.isNight = false; state.isDusk = false;
    state.score = 0; state.wolvesRepelled = 0; state.wolvesBitten = 0;
    state.gathered = 0; state.crafted = 0;
    state.elapsed = 0; state.over = false; state.moveTarget = null;
    state.nodes = buildNodes();
    state.wolves = []; state.bats = [];
    state.campfires = [{ x: FIELD.width / 2, y: FIELD.height / 2, lit: true, radius: FIRE.campfireRadius }];
    state.fences = [];
    state.spawnTimer = 0; state.nightSpawned = 0;
    state.message = ''; state.messageTimer = 0;
  }

  function inventoryTotal() {
    return inventory.wood + inventory.stone + inventory.berry + inventory.torch + inventory.stew;
  }

  function updateScore() {
    // Score = days survived x 100 + resources banked + wolves repelled.
    state.score = (state.day - 1) * 100 + inventoryTotal() + state.wolvesRepelled;
  }

  function nearestNode(maxRange) {
    let best = null; let bestD = maxRange;
    for (const node of state.nodes) {
      if (!node.active) continue;
      const d = dist(player.x, player.y, node.x, node.y);
      if (d < bestD) { bestD = d; best = node; }
    }
    return best;
  }

  function nearestCampfire(maxRange) {
    let best = null; let bestD = maxRange;
    for (const fire of state.campfires) {
      if (!fire.lit) continue;
      const d = dist(player.x, player.y, fire.x, fire.y);
      if (d < bestD) { bestD = d; best = fire; }
    }
    return best;
  }

  /** Gather the nearest node in range. Returns true when something was gathered. */
  function interact() {
    const node = nearestNode(GATHER.range);
    if (!node) return false;
    node.hitsLeft -= 1;
    state.gathered += 1;
    if (node.kind === NODE_TREE) inventory.wood = Math.min(INVENTORY_CAPS.wood, inventory.wood + GATHER.woodPerHit);
    else if (node.kind === NODE_ROCK) inventory.stone = Math.min(INVENTORY_CAPS.stone, inventory.stone + GATHER.stonePerHit);
    else inventory.berry = Math.min(INVENTORY_CAPS.berry, inventory.berry + GATHER.berryPerHit);
    if (node.hitsLeft <= 0) node.active = false;
    updateScore();
    return true;
  }

  /** Gather a node near a clicked point, if the player can reach it. */
  function interactAt(x, y) {
    if (dist(player.x, player.y, x, y) > GATHER.range + 40) return false;
    let best = null; let bestD = GATHER.range + 40;
    for (const node of state.nodes) {
      if (!node.active) continue;
      const d = dist(node.x, node.y, x, y);
      if (d < bestD) { bestD = d; best = node; }
    }
    if (!best) return false;
    if (dist(player.x, player.y, best.x, best.y) > GATHER.range) return false;
    return interact();
  }

  function canAfford(cost) {
    for (const key of Object.keys(cost)) if (inventory[key] < cost[key]) return false;
    return true;
  }
  function pay(cost) {
    for (const key of Object.keys(cost)) inventory[key] -= cost[key];
  }

  /**
   * Craft 'torch' | 'campfire' | 'fence' | 'stew'. Stew needs a lit campfire nearby.
   * Returns true on success; on failure nothing is consumed.
   */
  function craft(kind) {
    const cost = CRAFT[kind];
    if (!cost) return false;
    if (kind === 'stew' && !nearestCampfire(220)) return false;
    if (!canAfford(cost)) return false;
    pay(cost);
    if (kind === 'torch') {
      inventory.torch = Math.min(INVENTORY_CAPS.torch, inventory.torch + 1);
      // A fresh torch scares the nearest wolf for a few seconds.
      let nearest = null; let bestD = FIRE.torchScareRange;
      for (const wolf of state.wolves) {
        const d = dist(player.x, player.y, wolf.x, wolf.y);
        if (d < bestD) { bestD = d; nearest = wolf; }
      }
      if (nearest) { nearest.scared = FIRE.torchScareSeconds; nearest.mode = 'flee'; }
    } else if (kind === 'campfire') {
      state.campfires.push({ x: clamp(player.x, 60, FIELD.width - 60), y: clamp(player.y, 60, FIELD.height - 60), lit: true, radius: FIRE.campfireRadius });
    } else if (kind === 'fence') {
      state.fences.push({ x: clamp(player.x + player.facing * 44, 40, FIELD.width - 40), y: player.y, hp: FENCE.hp, radius: FENCE.radius });
    } else if (kind === 'stew') {
      inventory.stew = Math.min(INVENTORY_CAPS.stew, inventory.stew + 1);
    }
    state.crafted += 1;
    updateScore();
    return true;
  }

  /** Eat 'berry' (+25 hunger) or 'stew' (+60 hunger). Returns true when eaten. */
  function eat(kind) {
    if (kind === 'berry') {
      if (inventory.berry <= 0 || state.hunger >= VITALS.maxHunger) return false;
      inventory.berry -= 1;
      state.hunger = Math.min(VITALS.maxHunger, state.hunger + VITALS.berryHunger);
    } else if (kind === 'stew') {
      if (inventory.stew <= 0 || state.hunger >= VITALS.maxHunger) return false;
      inventory.stew -= 1;
      state.hunger = Math.min(VITALS.maxHunger, state.hunger + VITALS.stewHunger);
    } else return false;
    updateScore();
    return true;
  }

  function inFirelight(x, y) {
    for (const fire of state.campfires) {
      if (fire.lit && dist(x, y, fire.x, fire.y) < fire.radius) return true;
    }
    if (inventory.torch > 0 && dist(x, y, player.x, player.y) < FIRE.torchRadius) return true;
    return false;
  }

  function spawnWolf() {
    // Wolves enter from a random treeline edge.
    const edge = Math.floor(random() * 4);
    let x = 0; let y = 0;
    if (edge === 0) { x = random() * FIELD.width; y = 20; }
    else if (edge === 1) { x = random() * FIELD.width; y = FIELD.height - 20; }
    else if (edge === 2) { x = 20; y = random() * FIELD.height; }
    else { x = FIELD.width - 20; y = random() * FIELD.height; }
    state.wolves.push({
      x, y, hp: 3, mode: 'chase', scared: 0, biteCooldown: 0,
      fenceCooldown: 0, speed: Math.min(WOLF.maxSpeed, WOLF.baseSpeed + WOLF.speedPerDay * (state.day - 1)),
    });
  }

  function spawnBat() {
    const edge = Math.floor(random() * 4);
    let x = 0; let y = 0;
    if (edge === 0) { x = random() * FIELD.width; y = 20; }
    else if (edge === 1) { x = random() * FIELD.width; y = FIELD.height - 20; }
    else if (edge === 2) { x = 20; y = random() * FIELD.height; }
    else { x = FIELD.width - 20; y = random() * FIELD.height; }
    state.bats.push({ x, y, hp: 1, biteCooldown: 0, speed: BAT.baseSpeed, swoop: random() * 6 });
  }

  function damagePlayer(amount, events) {
    if (player.invulnerable > 0 || state.over) return events;
    state.health = Math.max(0, state.health - amount);
    player.invulnerable = PLAYER.invulnerable;
    player.timeSinceHit = 0;
    state.wolvesBitten += 1;
    events |= EVENT_HIT;
    if (state.health <= 0) {
      state.over = true;
      events |= EVENT_OVER;
    }
    return events;
  }

  function moveCreature(c, tx, ty, speed, dt) {
    const d = dist(c.x, c.y, tx, ty);
    if (d < 1) return;
    const stepLen = speed * dt;
    const nx = c.x + ((tx - c.x) / d) * Math.min(stepLen, d);
    const ny = c.y + ((ty - c.y) / d) * Math.min(stepLen, d);
    // Fences block: a creature may not cross a fence's circle; instead it chews it.
    for (const fence of state.fences) {
      if (fence.hp <= 0) continue;
      if (dist(nx, ny, fence.x, fence.y) < fence.radius + 10) {
        if (c.fenceCooldown <= 0) {
          fence.hp -= 1;
          c.fenceCooldown = 1.5;
          if (fence.hp <= 0) state.message = 'A fence was torn down!';
        }
        return;
      }
    }
    c.x = clamp(nx, 10, FIELD.width - 10);
    c.y = clamp(ny, 10, FIELD.height - 10);
  }

  /**
   * One fixed step. `move` is {x, y, sprint} (a unit-ish vector) or a legacy
   * number -1/0/1 for horizontal movement. With `harmless` set (the title
   * screen's backdrop) the clock still turns but nothing hurts the player.
   */
  function step(dt, move, harmless) {
    let events = 0;
    if (state.over) return events;
    state.elapsed += dt;

    // --- day / dusk / night clock ---
    const prevPhase = state.phase;
    state.cycleTime += dt;
    if (state.cycleTime >= CYCLE_LENGTH) {
      state.cycleTime -= CYCLE_LENGTH;
      state.day += 1;
      events |= EVENT_DAWN;
      // Dawn: nodes respawn, wolves retreat, a new day begins.
      for (const node of state.nodes) { node.hitsLeft = GATHER.nodeHits; node.active = true; }
      state.wolves = [];
      state.bats = [];
      state.nightSpawned = 0;
      state.message = `Day ${state.day} — dawn breaks. The vale is quiet... for now.`;
      state.messageTimer = 4;
      updateScore();
    }
    state.phase = phaseAt(state.cycleTime);
    state.isNight = state.phase === 'night';
    state.isDusk = state.phase === 'dusk';
    if (state.phase === 'dusk' && prevPhase === 'day') {
      state.message = 'Night is coming — the ember-wolves are stirring...';
      state.messageTimer = 4;
    }
    if (state.phase === 'night' && prevPhase === 'dusk' && !harmless) {
      // Night falls: wolves enter, more of them on later days.
      const count = Math.min(2 + state.day, 7);
      for (let i = 0; i < count; i += 1) spawnWolf();
      state.nightSpawned = count;
      if (state.day >= BAT.spawnFromDay) {
        spawnBat(); spawnBat();
      }
      state.spawnTimer = 12;
    }
    if (state.messageTimer > 0) state.messageTimer = Math.max(0, state.messageTimer - dt);

    // --- movement ---
    let mx = 0; let my = 0; let sprint = false;
    if (typeof move === 'number') mx = move;
    else if (move) { mx = move.x || 0; my = move.y || 0; sprint = !!move.sprint; }
    // Click-to-move target, used only when no keys are held.
    if (mx === 0 && my === 0 && state.moveTarget) {
      const d = dist(player.x, player.y, state.moveTarget.x, state.moveTarget.y);
      if (d < 10) state.moveTarget = null;
      else { mx = (state.moveTarget.x - player.x) / d; my = (state.moveTarget.y - player.y) / d; }
    }
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    const wantSprint = sprint && state.stamina > 1 && len > 0;
    const speed = wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    player.x = clamp(player.x + mx * speed * dt, PLAYER.radius, FIELD.width - PLAYER.radius);
    player.y = clamp(player.y + my * speed * dt, PLAYER.radius, FIELD.height - PLAYER.radius);
    if (mx !== 0) player.facing = mx > 0 ? 1 : -1;
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    player.timeSinceHit += dt;

    if (harmless) return events;

    // --- stamina / hunger / health ---
    if (wantSprint) state.stamina = Math.max(0, state.stamina - VITALS.staminaSprintDrain * dt);
    else state.stamina = Math.min(VITALS.maxStamina, state.stamina + VITALS.staminaRegen * dt);
    const hungerRate = (state.isNight ? VITALS.hungerDrainNight : VITALS.hungerDrainDay)
      + (wantSprint ? VITALS.hungerDrainSprint : 0);
    state.hunger = Math.max(0, state.hunger - hungerRate * dt);
    if (state.hunger <= 0) {
      state.health = Math.max(0, state.health - VITALS.starveDrain * dt);
      if (state.health <= 0) { state.over = true; events |= EVENT_OVER; return events; }
    } else if (state.hunger > VITALS.regenHungerAbove && player.timeSinceHit > 3) {
      state.health = Math.min(VITALS.maxHealth, state.health + VITALS.regenRate * dt);
    }

    // --- night reinforcements ---
    if (state.isNight) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        const target = Math.min(2 + state.day, 7);
        if (state.wolves.length < target) spawnWolf();
        if (state.day >= BAT.spawnFromDay && state.bats.length < 2) spawnBat();
        state.spawnTimer = 12;
      }
    }

    // --- wolves ---
    for (let i = state.wolves.length - 1; i >= 0; i -= 1) {
      const wolf = state.wolves[i];
      if (wolf.biteCooldown > 0) wolf.biteCooldown -= dt;
      if (wolf.fenceCooldown > 0) wolf.fenceCooldown -= dt;
      if (wolf.scared > 0) {
        wolf.scared -= dt;
        wolf.mode = 'flee';
      } else if (inFirelight(wolf.x, wolf.y)) {
        wolf.mode = 'flee';
      } else {
        wolf.mode = 'chase';
      }
      if (wolf.mode === 'flee') {
        // Run away from the player; leaving the field counts as repelled.
        moveCreature(wolf, wolf.x + (wolf.x - player.x), wolf.y + (wolf.y - player.y), WOLF.fleeSpeed, dt);
        if (wolf.x <= 12 || wolf.x >= FIELD.width - 12 || wolf.y <= 12 || wolf.y >= FIELD.height - 12) {
          state.wolves.splice(i, 1);
          state.wolvesRepelled += 1;
          updateScore();
          continue;
        }
      } else {
        moveCreature(wolf, player.x, player.y, wolf.speed, dt);
        if (dist(wolf.x, wolf.y, player.x, player.y) < WOLF.biteRange && wolf.biteCooldown <= 0) {
          wolf.biteCooldown = WOLF.biteCooldown;
          events = damagePlayer(WOLF.biteDamage, events);
          if (state.over) return events;
        }
      }
    }
    // Fences with no HP left are gone.
    state.fences = state.fences.filter((f) => f.hp > 0);

    // --- cinder bats (from day 2 nights) ---
    for (let i = state.bats.length - 1; i >= 0; i -= 1) {
      const bat = state.bats[i];
      if (bat.biteCooldown > 0) bat.biteCooldown -= dt;
      bat.swoop += dt;
      const wobble = Math.sin(bat.swoop * 3) * 40;
      moveCreature(bat, player.x + wobble, player.y, bat.speed, dt);
      if (inFirelight(bat.x, bat.y)) {
        // Bats hate firelight too: they veer off instead of swooping in.
        bat.x = clamp(bat.x + (bat.x - player.x) * dt * 0.5, 10, FIELD.width - 10);
      }
      if (dist(bat.x, bat.y, player.x, player.y) < BAT.biteRange && bat.biteCooldown <= 0 && !inFirelight(bat.x, bat.y)) {
        bat.biteCooldown = 1.2;
        events = damagePlayer(BAT.biteDamage, events);
        if (state.over) return events;
      }
      if (!state.isNight) { state.bats.splice(i, 1); }
    }

    updateScore();
    return events;
  }

  reset();
  return { state, reset, step, interact, interactAt, craft, eat, inFirelight };
}

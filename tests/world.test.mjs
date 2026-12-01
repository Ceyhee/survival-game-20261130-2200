// Emberfall Vale — pure-rules tests (Node, no DOM, no browser).
// Run: node tests/world.test.mjs
import { createRandom } from '../game/src/random.js';
import { createWorld, EVENT_OVER } from '../game/src/world.js';
import { STEP } from '../game/src/config.js';

let passed = 0;
let failed = 0;
function check(name, cond, detail = '') {
  if (cond) { passed += 1; console.log(`PASS ${name}`); }
  else { failed += 1; console.log(`FAIL ${name} ${detail}`); }
}
function stepSeconds(world, seconds, move = { x: 0, y: 0, sprint: false }) {
  const n = Math.round(seconds / STEP);
  let events = 0;
  for (let i = 0; i < n; i += 1) events |= world.step(STEP, move, false);
  return events;
}
function snapshot(state) {
  return JSON.stringify({
    health: state.health, hunger: state.hunger, stamina: state.stamina,
    day: state.day, cycleTime: state.cycleTime, phase: state.phase, score: state.score,
    inv: state.inventory, px: state.player.x, py: state.player.y,
    nodes: state.nodes.map((n) => [n.kind, n.hitsLeft, n.active]),
    wolves: state.wolves.map((w) => [w.x, w.y, w.mode]),
    bats: state.bats.map((b) => [b.x, b.y]),
    fires: state.campfires.map((f) => [f.x, f.y, f.lit]),
    fences: state.fences.map((f) => [f.x, f.y, f.hp]),
    repelled: state.wolvesRepelled,
  });
}

// 1. Day advances to dusk then night then dawn; isNight flips.
{
  const world = createWorld(createRandom(7));
  check('1a starts day, not night', world.state.phase === 'day' && world.state.isNight === false, world.state.phase);
  stepSeconds(world, 65);
  check('1b dusk after 60s', world.state.phase === 'dusk' && world.state.isDusk === true, world.state.phase);
  stepSeconds(world, 10);
  check('1c night after dusk, isNight true', world.state.phase === 'night' && world.state.isNight === true, world.state.phase);
  check('1d wolves spawn at night', world.state.wolves.length > 0, `wolves=${world.state.wolves.length}`);
  stepSeconds(world, 60);
  check('1e dawn: day 2, back to day', world.state.day === 2 && world.state.phase === 'day', `day=${world.state.day} phase=${world.state.phase}`);
}

// 2. Hunger drains over time; eating a berry raises hunger and lowers berry count.
{
  const world = createWorld(createRandom(7));
  stepSeconds(world, 10);
  check('2a hunger drains', world.state.hunger < 100 && world.state.hunger > 80, `hunger=${world.state.hunger}`);
  world.state.inventory.berry = 2;
  world.state.hunger = 50;
  const ok = world.eat('berry');
  check('2b berry eaten', ok === true && world.state.hunger === 75 && world.state.inventory.berry === 1,
    `hunger=${world.state.hunger} berry=${world.state.inventory.berry}`);
  world.state.hunger = 100;
  const full = world.eat('berry');
  check('2c no berry eaten at full hunger', full === false && world.state.inventory.berry === 1, `berry=${world.state.inventory.berry}`);
}

// 3. Gathering a tree node adds wood and depletes the node.
{
  const world = createWorld(createRandom(7));
  const node = world.state.nodes.find((n) => n.kind === 'tree' && n.active);
  world.state.player.x = node.x; world.state.player.y = node.y;
  const woodBefore = world.state.inventory.wood;
  const hitsBefore = node.hitsLeft;
  const ok = world.interact();
  check('3a gather tree adds 2 wood', ok === true && world.state.inventory.wood === woodBefore + 2,
    `wood=${world.state.inventory.wood}`);
  check('3b node depletes by one hit', node.hitsLeft === hitsBefore - 1, `hitsLeft=${node.hitsLeft}`);
}

// 4. Crafting a torch with 2 wood succeeds and consumes wood; without wood it fails.
{
  const world = createWorld(createRandom(7));
  world.state.inventory.wood = 2;
  const ok = world.craft('torch');
  check('4a torch crafted with 2 wood', ok === true && world.state.inventory.torch === 1 && world.state.inventory.wood === 0,
    `torch=${world.state.inventory.torch} wood=${world.state.inventory.wood}`);
  const fail = world.craft('torch');
  check('4b torch fails without wood, consumes nothing', fail === false && world.state.inventory.torch === 1 && world.state.inventory.wood === 0,
    `torch=${world.state.inventory.torch} wood=${world.state.inventory.wood}`);
  world.state.inventory.wood = 4; world.state.inventory.stone = 2;
  const fire = world.craft('campfire');
  check('4c campfire crafted (4 wood + 2 stone)', fire === true && world.state.campfires.length === 2,
    `campfires=${world.state.campfires.length}`);
}

// 5a. Campfire light repels a wolf (it flees / is repelled, never reaches the player).
{
  const world = createWorld(createRandom(7));
  const fire = world.state.campfires[0];
  world.state.wolves.push({ x: fire.x + 60, y: fire.y, hp: 3, mode: 'chase', scared: 0, biteCooldown: 0, fenceCooldown: 0, speed: 145 });
  const dBefore = Math.hypot(world.state.wolves[0].x - world.state.player.x, world.state.wolves[0].y - world.state.player.y);
  stepSeconds(world, 1);
  const repelled = world.state.wolvesRepelled > 0;
  const dAfter = world.state.wolves.length > 0
    ? Math.hypot(world.state.wolves[0].x - world.state.player.x, world.state.wolves[0].y - world.state.player.y)
    : Infinity;
  check('5a campfire repels wolf', repelled || dAfter > dBefore, `repelled=${repelled} dBefore=${dBefore.toFixed(1)} dAfter=${dAfter === Infinity ? 'gone' : dAfter.toFixed(1)}`);
}

// 5b. A fence blocks a wolf (wolf cannot cross the fence line).
{
  const world = createWorld(createRandom(7));
  world.state.campfires = []; // no firelight in this test, so only the fence stops the wolf
  world.state.player.x = 640; world.state.player.y = 360;
  world.state.fences.push({ x: 520, y: 360, hp: 3, radius: 26 });
  world.state.wolves.push({ x: 400, y: 360, hp: 3, mode: 'chase', scared: 0, biteCooldown: 0, fenceCooldown: 0, speed: 145 });
  stepSeconds(world, 2);
  const wolf = world.state.wolves[0];
  check('5b fence blocks wolf', wolf && wolf.x < 500, `wolf.x=${wolf ? wolf.x.toFixed(1) : 'gone'} fenceHp=${world.state.fences[0] ? world.state.fences[0].hp : 'gone'}`);
}

// 6. A wolf bite reduces health and sets invulnerability; health 0 -> game over.
{
  const world = createWorld(createRandom(7));
  world.state.campfires = [];
  world.state.player.x = 640; world.state.player.y = 360;
  world.state.wolves.push({ x: 660, y: 360, hp: 3, mode: 'chase', scared: 0, biteCooldown: 0, fenceCooldown: 0, speed: 145 });
  stepSeconds(world, 0.5);
  check('6a wolf bite reduces health by 18', world.state.health === 82, `health=${world.state.health}`);
  check('6b bite sets invulnerability', world.state.player.invulnerable > 0, `invuln=${world.state.player.invulnerable}`);
  world.state.health = 10;
  world.state.player.invulnerable = 0;
  world.state.wolves[0].x = 660; world.state.wolves[0].y = 360; world.state.wolves[0].biteCooldown = 0;
  const events = stepSeconds(world, 0.5);
  check('6c health 0 -> game over', world.state.health === 0 && world.state.over === true && (events & EVENT_OVER) !== 0,
    `health=${world.state.health} over=${world.state.over} events=${events}`);
}

// 7. Determinism: same seed + same inputs -> same state after N steps.
{
  function run(seed) {
    const world = createWorld(createRandom(seed));
    const moves = [{ x: 1, y: 0, sprint: false }, { x: 0, y: 1, sprint: true }, { x: -1, y: 0, sprint: false }, { x: 0, y: -1, sprint: false }];
    for (let i = 0; i < 600; i += 1) {
      world.step(STEP, moves[Math.floor(i / 150) % 4], false);
      if (i === 100) { const n = world.state.nodes.find((nd) => nd.active); world.state.player.x = n.x; world.state.player.y = n.y; world.interact(); }
      if (i === 200) { world.state.inventory.wood = 2; world.craft('torch'); }
    }
    return snapshot(world.state);
  }
  const a = run(42);
  const b = run(42);
  const c = run(43);
  check('7a same seed + inputs = same state', a === b, 'snapshots differ');
  check('7b different seed = different state', a !== c, 'snapshots unexpectedly equal');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);

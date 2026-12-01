// The screenshot scenes behind ?shot=start|day|night|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by a simple
// autopilot (walk to the nearest gather node, gather it, head for the campfire at
// dusk), so the frame is what a short game really looks like and the same seed
// always gives the same frame.
import { FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;

/** Move toward (tx, ty) as a unit-ish vector, or stand still when close. */
function toward(state, tx, ty) {
  const dx = tx - state.player.x;
  const dy = ty - state.player.y;
  const d = Math.hypot(dx, dy);
  if (d < 12) return { x: 0, y: 0, sprint: false };
  return { x: dx / d, y: dy / d, sprint: false };
}

function nearestNode(state) {
  let best = null; let bestD = Infinity;
  for (const node of state.nodes) {
    if (!node.active) continue;
    const d = Math.hypot(node.x - state.player.x, node.y - state.player.y);
    if (d < bestD) { bestD = d; best = node; }
  }
  return best;
}

/** Daytime autopilot: gather the nearest node, eat a berry when hungry. */
function dayPilot(world) {
  const state = world.state;
  if (state.hunger < 40 && state.inventory.berry > 0) world.eat('berry');
  const node = nearestNode(state);
  if (!node) return toward(state, FIELD.width / 2, FIELD.height / 2);
  const d = Math.hypot(node.x - state.player.x, node.y - state.player.y);
  if (d < 60) {
    world.interact();
    return { x: 0, y: 0, sprint: false };
  }
  return toward(state, node.x, node.y);
}

/** Night autopilot: stand by the home campfire, inside its light. */
function nightPilot(world) {
  const state = world.state;
  const fire = state.campfires[0];
  return toward(state, fire.x, fire.y + 40);
}

function stepFor(world, seconds, pilot) {
  for (let i = 0; i < seconds / STEP; i += 1) {
    if (world.step(STEP, pilot(world), false) & EVENT_OVER) return true;
  }
  return false;
}

/**
 * Set `world` to the named scene (start, day, night or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'day') {
    stepFor(world, 30, dayPilot);
    if (world.state.inventory.wood >= 2) world.craft('torch');
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'night') {
    // Gather by day, then be at the campfire when night falls; wolves arrive at
    // the firelight edge a few seconds into the night.
    stepFor(world, 55, dayPilot);
    if (world.state.inventory.wood >= 2) world.craft('torch');
    stepFor(world, 16, (w) => (w.state.phase === 'night' ? nightPilot(w) : dayPilot(w)));
    stepFor(world, 3.5, nightPilot);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    // A hurried survivor caught far from the fire: walk to a corner and stand
    // there through the night until the wolves bring the game over.
    const corner = { x: 110, y: 110 };
    for (let i = 0; i < 600 / STEP; i += 1) {
      const move = world.state.phase === 'day' || world.state.phase === 'dusk'
        ? toward(world.state, corner.x, corner.y)
        : { x: 0, y: 0, sprint: false };
      if (world.step(STEP, move, false) & EVENT_OVER) break;
    }
    const over = world.state.over;
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  // start (default): a quiet day meadow behind the title panel.
  for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, 0, true);
  return { screen: SCREEN_TITLE, best: 0 };
}

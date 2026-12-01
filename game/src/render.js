// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the
// backdrop colour. Canvas shapes and text for the field, day/night light, creatures,
// campfires, HUD (health/hunger/stamina, inventory, clock, craft menu) and panels.
import { FIELD, FONT, PALETTE } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** The panel's width; its height grows with its lines: room for the title, the lines and the prompt. */
const PANEL = { width: 680, top: 150, line: 32, bottom: 70 };

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

/** Deterministic pseudo-random from an index, for grass tufts and stars. */
function hash01(i) {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('Score ');
  const dayLabel = cachedLabel('Day ');
  const finalLabel = cachedLabel('Score ');
  const bestLabel = cachedLabel('Best ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function circle(x, y, r, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  }

  function drawField(state) {
    const night = state.phase === 'night';
    const dusk = state.phase === 'dusk';
    const meadow = night ? PALETTE.meadowNight : dusk ? PALETTE.meadowDusk : PALETTE.meadowDay;
    const sky = night ? PALETTE.skyNight : dusk ? PALETTE.skyDusk : PALETTE.skyDay;
    context.fillStyle = sky;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Sun by day, moon + stars by night, low ember sun at dusk.
    if (night) {
      for (let i = 0; i < 60; i += 1) {
        circle(hash01(i) * FIELD.width, hash01(i + 100) * 260, 1.6, '#f4ead8');
      }
      circle(1120, 90, 34, '#f4ead8');
      circle(1108, 80, 30, sky);
    } else if (dusk) {
      circle(640, 120, 46, '#ff9a2e');
    } else {
      circle(1120, 90, 40, '#ffd23e');
    }
    context.fillStyle = meadow;
    context.fillRect(0, 150, FIELD.width, FIELD.height - 150);
    // Grass tufts.
    context.strokeStyle = night ? '#2c4a2a' : '#4a7d3a';
    context.lineWidth = 2;
    for (let i = 0; i < 90; i += 1) {
      const x = hash01(i + 500) * FIELD.width;
      const y = 170 + hash01(i + 700) * (FIELD.height - 190);
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + 4, y - 8);
      context.moveTo(x + 6, y);
      context.lineTo(x + 9, y - 7);
      context.stroke();
    }
    // Treeline ring around the clearing.
    for (let i = 0; i < 34; i += 1) {
      const t = i / 34;
      const x = 24 + t * (FIELD.width - 48);
      circle(x, 168, 16, night ? PALETTE.treeDark : PALETTE.tree);
      circle(x, FIELD.height - 14, 16, night ? PALETTE.treeDark : PALETTE.tree);
    }
    for (let i = 0; i < 12; i += 1) {
      const t = i / 12;
      const y = 180 + t * (FIELD.height - 200);
      circle(24, y, 16, night ? PALETTE.treeDark : PALETTE.tree);
      circle(FIELD.width - 24, y, 16, night ? PALETTE.treeDark : PALETTE.tree);
    }

    // Gather nodes.
    for (const node of state.nodes) {
      if (node.kind === 'tree') {
        context.fillStyle = '#6b4a2f';
        context.fillRect(node.x - 5, node.y - 6, 10, 22);
        circle(node.x, node.y - 18, node.active ? 22 : 12, night ? PALETTE.treeDark : PALETTE.tree);
        if (!node.active) { context.fillStyle = '#8b93a3'; context.fillRect(node.x - 8, node.y + 12, 16, 6); }
      } else if (node.kind === 'rock') {
        context.fillStyle = node.active ? PALETTE.rock : '#5a606e';
        context.beginPath();
        context.arc(node.x, node.y, 18, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#6e7686';
        context.beginPath();
        context.arc(node.x - 5, node.y - 5, 7, 0, Math.PI * 2);
        context.fill();
      } else {
        circle(node.x, node.y, 18, night ? '#224d2a' : PALETTE.bush);
        if (node.active) {
          circle(node.x - 8, node.y - 4, 4, PALETTE.berry);
          circle(node.x + 7, node.y + 3, 4, PALETTE.berry);
          circle(node.x + 2, node.y - 9, 4, PALETTE.berry);
        }
      }
    }

    // Fences.
    for (const fence of state.fences) {
      context.strokeStyle = PALETTE.fence;
      context.lineWidth = 5;
      context.beginPath();
      context.arc(fence.x, fence.y, fence.radius, 0, Math.PI * 2);
      context.stroke();
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        context.fillStyle = PALETTE.fence;
        context.fillRect(fence.x + Math.cos(a) * fence.radius - 3, fence.y + Math.sin(a) * fence.radius - 3, 6, 6);
      }
      text(`x${fence.hp}`, fence.x, fence.y - fence.radius - 6, 14, PALETTE.text, 'center');
    }

    // Campfires, with flickering flame and a warm glow.
    for (const fire of state.campfires) {
      const flicker = Math.sin(state.elapsed * 9 + fire.x) * 3;
      const glow = context.createRadialGradient(fire.x, fire.y, 8, fire.x, fire.y, fire.radius);
      glow.addColorStop(0, 'rgba(255, 180, 60, 0.35)');
      glow.addColorStop(1, 'rgba(255, 180, 60, 0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(fire.x, fire.y, fire.radius, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#6e7686';
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        circle(fire.x + Math.cos(a) * 16, fire.y + Math.sin(a) * 16, 5, '#6e7686');
      }
      context.fillStyle = PALETTE.fire;
      context.beginPath();
      context.moveTo(fire.x - 12, fire.y + 4);
      context.quadraticCurveTo(fire.x - 4, fire.y - 22 - flicker, fire.x, fire.y - 8);
      context.quadraticCurveTo(fire.x + 4, fire.y - 22 - flicker, fire.x + 12, fire.y + 4);
      context.closePath();
      context.fill();
      circle(fire.x, fire.y - 2, 6, PALETTE.fireCore);
    }

    // Ember-wolves: ember-orange bodies, glowing eyes, darker when fleeing.
    for (const wolf of state.wolves) {
      context.fillStyle = wolf.mode === 'flee' ? '#8a3d1e' : PALETTE.wolf;
      context.beginPath();
      context.ellipse(wolf.x, wolf.y, 22, 13, 0, 0, Math.PI * 2);
      context.fill();
      circle(wolf.x + (wolf.x < state.player.x ? 16 : -16), wolf.y - 8, 9, wolf.mode === 'flee' ? '#8a3d1e' : PALETTE.wolf);
      circle(wolf.x + (wolf.x < state.player.x ? 22 : -22), wolf.y - 14, 3, PALETTE.wolfEye);
      circle(wolf.x + (wolf.x < state.player.x ? 14 : -14), wolf.y - 14, 3, PALETTE.wolfEye);
      // Tail flame-ember.
      circle(wolf.x + (wolf.x < state.player.x ? -22 : 22), wolf.y - 4, 4, PALETTE.fire);
    }

    // Cinder bats: purple wings beating.
    for (const bat of state.bats) {
      const flap = Math.sin(bat.swoop * 10) * 8;
      context.fillStyle = PALETTE.bat;
      context.beginPath();
      context.moveTo(bat.x - 6, bat.y);
      context.lineTo(bat.x - 22, bat.y - 10 - flap);
      context.lineTo(bat.x - 14, bat.y + 4);
      context.closePath();
      context.fill();
      context.beginPath();
      context.moveTo(bat.x + 6, bat.y);
      context.lineTo(bat.x + 22, bat.y - 10 - flap);
      context.lineTo(bat.x + 14, bat.y + 4);
      context.closePath();
      context.fill();
      circle(bat.x, bat.y, 8, PALETTE.bat);
      circle(bat.x - 3, bat.y - 2, 2, PALETTE.wolfEye);
      circle(bat.x + 3, bat.y - 2, 2, PALETTE.wolfEye);
    }

    // The survivor: hooded figure with a satchel; torch flame when carrying one.
    const player = state.player;
    if (player.invulnerable === 0 || Math.floor(player.invulnerable * 10) % 2 === 1) {
      if (state.inventory.torch > 0) {
        const glow = context.createRadialGradient(player.x, player.y, 4, player.x, player.y, 95);
        glow.addColorStop(0, 'rgba(255, 190, 70, 0.30)');
        glow.addColorStop(1, 'rgba(255, 190, 70, 0)');
        context.fillStyle = glow;
        context.beginPath();
        context.arc(player.x, player.y, 95, 0, Math.PI * 2);
        context.fill();
        circle(player.x + player.facing * 20, player.y - 10, 6, PALETTE.fireCore);
      }
      context.fillStyle = '#3a5a8a';
      context.beginPath();
      context.ellipse(player.x, player.y + 6, 14, 12, 0, 0, Math.PI * 2);
      context.fill();
      circle(player.x, player.y - 10, 10, '#e8b98a');
      context.fillStyle = '#3a5a8a';
      context.beginPath();
      context.arc(player.x, player.y - 12, 11, Math.PI, 0);
      context.fill();
      circle(player.x - 4, player.y - 10, 2, '#1c2233');
      circle(player.x + 4, player.y - 10, 2, '#1c2233');
    }

    // Night darkness, lifted around every fire and torch.
    if (night) {
      context.fillStyle = 'rgba(8, 12, 28, 0.55)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      context.globalCompositeOperation = 'lighter';
      for (const fire of state.campfires) {
        const glow = context.createRadialGradient(fire.x, fire.y, 10, fire.x, fire.y, fire.radius);
        glow.addColorStop(0, 'rgba(255, 170, 60, 0.30)');
        glow.addColorStop(1, 'rgba(255, 170, 60, 0)');
        context.fillStyle = glow;
        context.beginPath();
        context.arc(fire.x, fire.y, fire.radius, 0, Math.PI * 2);
        context.fill();
      }
      if (state.inventory.torch > 0) {
        const glow = context.createRadialGradient(player.x, player.y, 6, player.x, player.y, 95);
        glow.addColorStop(0, 'rgba(255, 190, 70, 0.28)');
        glow.addColorStop(1, 'rgba(255, 190, 70, 0)');
        context.fillStyle = glow;
        context.beginPath();
        context.arc(player.x, player.y, 95, 0, Math.PI * 2);
        context.fill();
      }
      context.globalCompositeOperation = 'source-over';
    }
  }

  function bar(x, y, w, h, frac, color, label) {
    context.fillStyle = 'rgba(10, 12, 20, 0.65)';
    context.fillRect(x, y, w, h);
    context.fillStyle = color;
    context.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
    context.strokeStyle = 'rgba(244, 234, 216, 0.5)';
    context.lineWidth = 1;
    context.strokeRect(x, y, w, h);
    text(label, x + 6, y + h / 2 + 5, 13, PALETTE.text, 'left');
  }

  function drawHud(state) {
    context.textBaseline = 'top';
    bar(24, 18, 220, 20, state.health / 100, PALETTE.health, `Health ${Math.round(state.health)}`);
    bar(24, 44, 220, 20, state.hunger / 100, PALETTE.hunger, `Hunger ${Math.round(state.hunger)}`);
    bar(24, 70, 220, 20, state.stamina / 100, PALETTE.stamina, `Stamina ${Math.round(state.stamina)}`);
    text(dayLabel(state.day), FIELD.width / 2, 16, 28, PALETTE.text, 'center');
    const phaseText = state.phase === 'day' ? 'Day — gather while the sun is up'
      : state.phase === 'dusk' ? 'Dusk — night is coming!'
      : 'Night — stay in the firelight!';
    text(phaseText, FIELD.width / 2, 48, 18, state.phase === 'night' ? PALETTE.fire : PALETTE.muted, 'center');
    text(scoreLabel(state.score), FIELD.width - 24, 16, 28, PALETTE.text, 'right');
    text(`Wolves repelled ${state.wolvesRepelled}`, FIELD.width - 24, 48, 16, PALETTE.muted, 'right');
    // Inventory slots.
    const slots = [
      ['Wood', state.inventory.wood], ['Stone', state.inventory.stone],
      ['Berry', state.inventory.berry], ['Torch', state.inventory.torch], ['Stew', state.inventory.stew],
    ];
    for (let i = 0; i < slots.length; i += 1) {
      const x = 24 + i * 118;
      context.fillStyle = 'rgba(10, 12, 20, 0.65)';
      context.fillRect(x, FIELD.height - 96, 108, 44);
      context.strokeStyle = 'rgba(244, 234, 216, 0.35)';
      context.strokeRect(x, FIELD.height - 96, 108, 44);
      text(`${slots[i][0]} x${slots[i][1]}`, x + 8, FIELD.height - 84, 17, PALETTE.text, 'left');
    }
    text('E gather   1 Torch (2 wood)   2 Campfire (4 wood + 2 stone)   3 Fence (3 wood)   4 Stew (2 berry + 1 wood, near fire)',
      24, FIELD.height - 44, 16, PALETTE.muted, 'left');
    text('Q eat berry   F eat stew   Shift sprint   P pause   Click: gather / move',
      24, FIELD.height - 22, 16, PALETTE.muted, 'left');
    if (state.messageTimer > 0 && state.message) {
      context.fillStyle = 'rgba(10, 12, 20, 0.75)';
      const w = context.measureText(state.message).width + 40;
      context.fillRect((FIELD.width - w) / 2, 96, w, 36);
      text(state.message, FIELD.width / 2, 106, 18, PALETTE.fireCore, 'center');
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(20, 25, 40, 0.92)';
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.fire;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 48, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 40, 24, PALETTE.fireCore, 'center');
  }

  const TITLE_LINES = [
    'Gather wood, stone and berries by day.',
    'Craft a torch, a campfire, fences and stew —',
    'then survive the ember-wolves that hunt at night.',
    'Stay in the firelight. Cinder bats join the hunt from day 2.',
    'WASD / arrows move · Shift sprint · E gather · 1-4 craft',
    'Q eat berry · F eat stew · P pause · Click to gather / move',
    '',
  ];
  const PAUSED_LINES = ['The wolves will wait for you.'];
  const OVER_LINES = ['', '', ''];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawField(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[6] = bestLabel(best);
      drawPanel('Emberfall Vale', TITLE_LINES, 'Press Space or click to start');
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalLabel(state.score);
      OVER_LINES[1] = `Days survived ${state.day - 1} · Wolves repelled ${state.wolvesRepelled}`;
      OVER_LINES[2] = bestLabel(best);
      drawPanel('The vale claims another...', OVER_LINES, 'Press Space or click to try again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view };
}

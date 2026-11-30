// The DOM layer: the title card, the compact HUD (crystal pips, island bar, strain, score, hotbar,
// hint), the mining ring under the crosshair, short toasts and the win or fail card. Plain text, no
// images and no fonts are loaded.
import { CRYSTALS, HOTBAR } from './config.js';

const SWATCH = {
  2: 'linear-gradient(160deg, #a97448, #6f4729)',
  3: 'linear-gradient(160deg, #9aa6b5, #5d6a7b)',
  4: 'linear-gradient(160deg, #efe2b6, #c5ab74)',
  5: 'linear-gradient(160deg, #a97747, #6a4527)',
  6: 'linear-gradient(160deg, #7ccb68, #3f8a42)',
};

const $ = (id) => document.getElementById(id);

export function createUi() {
  const els = {
    hud: $('hud'),
    title: $('screen-title'),
    end: $('screen-end'),
    best: $('best-line'),
    pips: $('crystal-pips'),
    crystalCount: $('crystal-count'),
    islandChip: $('island-chip'),
    islandFill: $('island-fill'),
    islandValue: $('island-value'),
    strainChip: $('strain-chip'),
    strainFill: $('strain-fill'),
    strainValue: $('strain-value'),
    score: $('score-value'),
    hint: $('hint'),
    toast: $('toast'),
    ring: $('mine-ring'),
    hotbar: $('hotbar'),
    endEyebrow: $('end-eyebrow'),
    endTitle: $('end-title'),
    endReason: $('end-reason'),
    endCrystals: $('end-crystals'),
    endScore: $('end-score'),
    endIsland: $('end-island'),
    endTip: $('end-tip'),
    start: $('start-button'),
    restart: $('restart-button'),
  };

  const pips = [];
  for (let i = 0; i < CRYSTALS; i += 1) {
    const pip = document.createElement('span');
    pip.className = 'pip';
    els.pips.appendChild(pip);
    pips.push(pip);
  }
  const tally = document.createElement('span');
  tally.id = 'crystal-count';
  tally.textContent = `0/${CRYSTALS}`;
  els.pips.appendChild(tally);

  const slots = HOTBAR.map((id, index) => {
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.innerHTML = `<span class="num">${index + 1}</span><span class="swatch"></span><span class="count">0</span>`;
    slot.querySelector('.swatch').style.background = SWATCH[id] || SWATCH[3];
    els.hotbar.appendChild(slot);
    return { slot, count: slot.querySelector('.count') };
  });

  let toastTimer = 0;
  let shownHint = '';

  return {
    els,
    showTitle(best) {
      els.title.classList.add('on');
      els.end.classList.remove('on');
      els.hud.classList.add('hidden');
      els.best.innerHTML = `BEST SCORE <b>${best}</b>`;
    },
    showHud() {
      els.title.classList.remove('on');
      els.end.classList.remove('on');
      els.hud.classList.remove('hidden');
    },
    showEnd(info) {
      els.title.classList.remove('on');
      els.end.classList.add('on');
      els.hud.classList.add('hidden');
      els.endEyebrow.textContent = info.win ? 'THE ISLE IS YOURS' : 'RUN OVER';
      els.endTitle.textContent = info.win ? 'The beacon burns' : info.title;
      els.endReason.textContent = info.reason;
      els.endCrystals.textContent = `${info.crystals} / ${CRYSTALS}`;
      els.endScore.textContent = String(info.score);
      els.endIsland.textContent = `${info.island}%`;
      els.endTip.textContent = info.tip;
      els.restart.textContent = info.win ? 'BUILD A NEW ISLE' : 'TRY AGAIN';
    },
    update(state) {
      const pct = Math.max(0, Math.round(state.islandPct));
      els.islandFill.style.width = `${pct}%`;
      els.islandValue.textContent = `${pct}% · ${pct < 58 ? 'failing' : pct < 78 ? 'strained' : 'holding'}`;
      els.islandChip.classList.toggle('warn', pct < 58);
      els.score.textContent = String(state.score);
      pips.forEach((pip, i) => pip.classList.toggle('on', i < state.crystals));
      tally.textContent = `${state.crystals}/${CRYSTALS}`;
      els.strainFill.style.width = `${Math.round(Math.min(1, state.strain) * 100)}%`;
      els.strainValue.textContent = state.strain > 0.72 ? 'slipping' : state.strain > 0.4 ? 'working' : 'calm';
      els.strainChip.classList.toggle('hot', state.strain > 0.72);
      if (state.hint !== shownHint) {
        els.hint.textContent = state.hint;
        shownHint = state.hint;
      }
      slots.forEach((entry, i) => {
        entry.slot.classList.toggle('sel', i === state.selected);
        const count = state.inventory[HOTBAR[i]] || 0;
        entry.count.textContent = String(count);
        entry.slot.classList.toggle('empty', count === 0);
      });
    },
    setMining(fraction) {
      const deg = Math.round(Math.max(0, Math.min(1, fraction)) * 360);
      els.ring.style.background = `conic-gradient(rgba(255,212,121,0.95) ${deg}deg, transparent ${deg}deg)`;
    },
    toast(text) {
      els.toast.textContent = text;
      els.toast.classList.add('on');
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => els.toast.classList.remove('on'), 1900);
    },
  };
}

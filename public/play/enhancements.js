/* Purely additive visual enhancement layer for Gem Merchant Classic:
 * 1. Physical stacked coins in the bank and every player panel (with counts).
 * 2. Physical card-stack thickness on discount badges and market decks.
 * 3. Click-to-spread stacked cards grouped by color inside the collection modal.
 *
 * Leaves original app-PNHUELO3.js event delegation, API sync, audio, and flights intact.
 */
(() => {
  'use strict';

  const COLORS = ['white', 'blue', 'green', 'red', 'black'];
  const COLOR_LABELS = {
    white: 'Diamond',
    blue: 'Sapphire',
    green: 'Emerald',
    red: 'Ruby',
    black: 'Onyx',
    gold: 'Gold',
  };

  let applying = false;
  const openGroups = new Set();

  function parseCount(el) {
    if (!el) return 0;
    const m = String(el.textContent || '').match(/\d+/);
    return m ? Number(m[0]) : 0;
  }

  function ensureCoinStack(disc, count) {
    const layers = Math.max(0, Math.min(count - 1, 6));
    const step = 3.5;
    const lift = layers * step;
    const btn = disc.closest('.token-button');
    if (btn) {
      btn.dataset.coinCount = String(count);
      btn.style.setProperty('--coin-lift', `${lift}px`);
    }

    let stack = disc.querySelector(':scope > .coin-stack');
    if (layers === 0) {
      stack?.remove();
      return;
    }
    if (!stack) {
      stack = document.createElement('span');
      stack.className = 'coin-stack';
      stack.setAttribute('aria-hidden', 'true');
      disc.prepend(stack);
    }
    if (stack.children.length !== layers) {
      stack.textContent = '';
      for (let i = 1; i <= layers; i++) {
        const slice = document.createElement('i');
        slice.style.setProperty('--slice-y', `${i * step}px`);
        stack.appendChild(slice);
      }
    }
  }

  function ensureMiniCoinStack(container, count, maxVisual) {
    const shown = Math.max(0, Math.min(count, maxVisual));
    const step = maxVisual >= 6 && container.closest('.my-assets') ? 3.2 : 2.3;
    let stack = container.querySelector(':scope > .mini-coin-stack');
    if (!stack) {
      stack = document.createElement('span');
      stack.className = 'mini-coin-stack';
      stack.setAttribute('aria-hidden', 'true');
      container.appendChild(stack);
    }
    stack.classList.toggle('is-empty', count === 0);
    stack.dataset.count = String(count);
    stack.title = `${count} coin${count === 1 ? '' : 's'}`;

    if (stack.children.length !== shown) {
      stack.textContent = '';
      for (let i = 0; i < shown; i++) {
        const disc = document.createElement('i');
        disc.style.setProperty('--mc-bottom', `${i * step}px`);
        disc.style.setProperty('--mc-hover', `${i * 1.4}px`);
        stack.appendChild(disc);
      }
    }
  }

  function decorateBank(root) {
    const buttons = root.querySelectorAll('.bank .token-button[data-color]');
    for (const btn of buttons) {
      const disc = btn.querySelector('.token-disc');
      const stock = btn.querySelector('.stock');
      if (!disc || !stock) continue;
      ensureCoinStack(disc, parseCount(stock));
    }
  }

  function decoratePlayers(root) {
    const resources = root.querySelectorAll('.rival-resource[data-resource-color]');
    for (const res of resources) {
      const countEl = res.querySelector('.rival-token-count');
      if (countEl) {
        const tokenCount = parseCount(countEl);
        const inDock = Boolean(res.closest('.my-assets'));
        ensureMiniCoinStack(countEl, tokenCount, inDock ? 7 : 5);
        countEl.classList.add('has-mini-coins');
      }

      const discBtn = res.querySelector('.rival-discount');
      if (discBtn) {
        const cardCount = parseCount(discBtn);
        discBtn.dataset.cardCount = String(cardCount);
        const layers = Math.max(0, Math.min(cardCount - 1, 5));
        let stack = discBtn.querySelector(':scope > .card-stack-layers');
        if (layers === 0) {
          stack?.remove();
        } else {
          if (!stack) {
            stack = document.createElement('span');
            stack.className = 'card-stack-layers';
            stack.setAttribute('aria-hidden', 'true');
            discBtn.prepend(stack);
          }
          if (stack.children.length !== layers) {
            stack.textContent = '';
            for (let i = 1; i <= layers; i++) {
              const card = document.createElement('i');
              card.style.setProperty('--cs-x', `${i * 2.2}px`);
              card.style.setProperty('--cs-y', `${-i * 2.2}px`);
              stack.appendChild(card);
            }
          }
        }
      }
    }

    const golds = root.querySelectorAll('.rival-gold');
    for (const gold of golds) {
      const countEl = gold.querySelector(':scope > b');
      if (!countEl) continue;
      const inDock = Boolean(gold.closest('.my-assets'));
      ensureMiniCoinStack(countEl, parseCount(countEl), inDock ? 5 : 4);
    }
  }

  function decorateDecks(root) {
    const decks = root.querySelectorAll('.market .deck[data-tier]');
    for (const deck of decks) {
      const count = parseCount(deck.querySelector('b'));
      const layers = count === 0 ? 0 : Math.min(5, Math.max(1, Math.ceil(count / 7)));
      deck.dataset.deckLayers = String(layers);
      let thickness = deck.querySelector(':scope > .deck-thickness');
      if (layers === 0) {
        thickness?.remove();
        continue;
      }
      if (!thickness) {
        thickness = document.createElement('span');
        thickness.className = 'deck-thickness';
        thickness.setAttribute('aria-hidden', 'true');
        deck.prepend(thickness);
      }
      if (thickness.children.length !== layers) {
        thickness.textContent = '';
        for (let i = 1; i <= layers; i++) {
          const sheet = document.createElement('i');
          sheet.style.setProperty('--dt-x', `${i * 2.2}px`);
          sheet.style.setProperty('--dt-y', `${i * 2.2}px`);
          thickness.appendChild(sheet);
        }
      }
    }
  }

  function cardColor(cardEl) {
    for (const c of COLORS) {
      if (cardEl.classList.contains(c)) return c;
    }
    return 'white';
  }

  function cardPoints(cardEl) {
    const el = cardEl.querySelector('.prestige');
    if (!el) return 0;
    const n = Number((el.textContent || '').trim());
    return Number.isFinite(n) ? n : 0;
  }

  function decorateCollectionModal() {
    const modal = document.getElementById('modal');
    if (!modal || !modal.classList.contains('modal-collection')) return;
    const grid = modal.querySelector('.collection-grid');
    if (!grid || grid.dataset.stackedEnhanced === '1') return;

    const cards = [...grid.querySelectorAll(':scope > .development')];
    if (cards.length === 0) return;

    grid.dataset.stackedEnhanced = '1';
    const byColor = new Map();
    for (const card of cards) {
      const c = cardColor(card);
      if (!byColor.has(c)) byColor.set(c, []);
      byColor.get(c).push(card);
    }

    const title = modal.querySelector('#modal-title')?.textContent || 'collection';
    const groupKeys = [...byColor.keys()].map((c) => `${title}:${c}`);

    // Toolbar: Spread all / Stack all
    const toolbar = document.createElement('div');
    toolbar.className = 'collection-stack-toolbar';
    const summary = document.createElement('span');
    const colorCount = byColor.size;
    summary.textContent = `${cards.length} card${cards.length === 1 ? '' : 's'} in ${colorCount} stack${colorCount === 1 ? '' : 's'} · click a stack to spread`;

    const toggleAllBtn = document.createElement('button');
    toggleAllBtn.type = 'button';
    toggleAllBtn.className = 'button secondary';

    const updateToggleLabel = () => {
      const allOpen = groupKeys.every((k) => openGroups.has(k));
      toggleAllBtn.textContent = allOpen ? 'Stack all' : 'Spread all';
    };

    const stacksWrap = document.createElement('div');
    stacksWrap.className = 'collection-stacks';

    const groupEls = [];

    for (const color of COLORS) {
      const groupCards = byColor.get(color);
      if (!groupCards || groupCards.length === 0) continue;

      const key = `${title}:${color}`;
      const isOpen = openGroups.has(key);
      const totalPts = groupCards.reduce((sum, el) => sum + cardPoints(el), 0);

      const group = document.createElement('section');
      group.className = `card-stack-group ${color}${isOpen ? ' is-open' : ''}`;
      group.dataset.stackColor = color;

      const header = document.createElement('button');
      header.type = 'button';
      header.className = 'card-stack-header';
      header.setAttribute('aria-expanded', String(isOpen));

      const left = document.createElement('span');
      left.className = 'card-stack-header-left';
      const label = document.createElement('strong');
      label.textContent = COLOR_LABELS[color];
      const pill = document.createElement('span');
      pill.className = 'card-stack-count-pill';
      pill.textContent = `×${groupCards.length}`;
      left.append(label, pill);

      if (totalPts > 0) {
        const pts = document.createElement('span');
        pts.className = 'card-stack-pts';
        pts.textContent = `${totalPts} pt${totalPts === 1 ? '' : 's'}`;
        left.append(pts);
      }

      const hint = document.createElement('span');
      hint.className = 'card-stack-hint';
      hint.textContent = isOpen ? 'Click to stack ▲' : 'Click to spread ▼';
      header.append(left, hint);

      const pile = document.createElement('div');
      pile.className = 'card-stack-pile';
      pile.setAttribute('role', 'region');
      pile.setAttribute('aria-label', `${COLOR_LABELS[color]} card stack (${groupCards.length})`);

      const visualMax = Math.min(groupCards.length - 1, 7);
      const mid = visualMax / 2;
      groupCards.forEach((card, i) => {
        const vi = Math.min(i, 7);
        card.style.setProperty('--i', String(i));
        card.style.setProperty('--vi', String(vi));
        card.style.setProperty('--mid', String(mid));
        pile.appendChild(card);
      });

      const topBadge = document.createElement('span');
      topBadge.className = 'card-stack-top-badge';
      topBadge.setAttribute('aria-hidden', 'true');
      topBadge.textContent = String(groupCards.length);
      const lastOffset = Math.max(0, visualMax) * 18;
      topBadge.style.setProperty('--last-offset', `${lastOffset}px`);
      pile.appendChild(topBadge);

      const setOpen = (next) => {
        if (next) openGroups.add(key);
        else openGroups.delete(key);
        group.classList.toggle('is-open', next);
        header.setAttribute('aria-expanded', String(next));
        hint.textContent = next ? 'Click to stack ▲' : 'Click to spread ▼';
        updateToggleLabel();
      };

      header.addEventListener('click', () => setOpen(!group.classList.contains('is-open')));
      pile.addEventListener('click', (ev) => {
        if (!group.classList.contains('is-open')) {
          ev.stopPropagation();
          setOpen(true);
        }
      });

      group.append(header, pile);
      stacksWrap.appendChild(group);
      groupEls.push({ key, setOpen });
    }

    toggleAllBtn.addEventListener('click', () => {
      const shouldOpen = !groupKeys.every((k) => openGroups.has(k));
      for (const g of groupEls) g.setOpen(shouldOpen);
    });
    updateToggleLabel();

    toolbar.append(summary, toggleAllBtn);
    grid.replaceWith(toolbar, stacksWrap);
  }

  function enhanceAll() {
    if (applying) return;
    applying = true;
    try {
      const app = document.getElementById('app');
      if (app) {
        decorateBank(app);
        decoratePlayers(app);
        decorateDecks(app);
      }
      decorateCollectionModal();
    } finally {
      applying = false;
    }
  }

  const observer = new MutationObserver(() => enhanceAll());

  function boot() {
    enhanceAll();
    const app = document.getElementById('app');
    const modal = document.getElementById('modal');
    if (app) observer.observe(app, { childList: true, subtree: true });
    if (modal) observer.observe(modal, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

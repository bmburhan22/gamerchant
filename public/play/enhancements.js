/* Boundary-safe additive visual enhancement layer for Gem Merchant Classic:
 * 1. Physical stacked coins in reserved tower slots (bank) & auto-sized player cells.
 * 2. Physical card stacks inside reserved discount badge slots & tight deck edges.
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
    }

    // Wrap .token-disc in .coin-tower-slot so vertical space is RESERVED inside the button.
    let slot = disc.parentElement?.classList.contains('coin-tower-slot')
      ? disc.parentElement
      : null;
    if (!slot) {
      slot = document.createElement('div');
      slot.className = 'coin-tower-slot';
      disc.parentNode.insertBefore(slot, disc);
      slot.appendChild(disc);
    }
    slot.style.setProperty('--coin-lift', `${lift}px`);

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
        slice.style.setProperty('--slice-i', String(i));
        slice.style.setProperty('--slice-y', `${i * step}px`);
        stack.appendChild(slice);
      }
    }
  }

  function ensureMiniCoinStack(container, count, maxVisual, isDock) {
    const shown = Math.max(0, Math.min(count, maxVisual));
    const discHeight = isDock ? 7 : 5;
    const step = isDock ? 4.2 : 3.1;
    const totalHeight = shown === 0 ? (isDock ? 5 : 4) : discHeight + (shown - 1) * step + 3;

    let stack = container.querySelector(':scope > .mini-coin-stack');
    if (!stack) {
      stack = document.createElement('span');
      stack.className = 'mini-coin-stack';
      stack.setAttribute('aria-hidden', 'true');
      container.appendChild(stack);
    }
    stack.classList.toggle('is-empty', count === 0);
    stack.dataset.count = String(count);
    stack.style.setProperty('--mc-height', `${totalHeight}px`);
    stack.title = `${count} coin${count === 1 ? '' : 's'}`;

    if (stack.children.length !== shown) {
      stack.textContent = '';
      for (let i = 0; i < shown; i++) {
        const disc = document.createElement('i');
        if (i === shown - 1) disc.className = 'is-top';
        disc.style.setProperty('--mc-i', String(i));
        disc.style.setProperty('--mc-bottom', `${i * step}px`);
        stack.appendChild(disc);
      }
    }
  }

  function ensureCardStackSlot(discBtn, cardCount, isDock) {
    const layers = Math.max(0, Math.min(cardCount - 1, 4));
    const step = isDock ? 2.2 : 1.8;
    const pad = layers * step;

    let slot = discBtn.parentElement?.classList.contains('card-stack-slot')
      ? discBtn.parentElement
      : null;
    if (!slot) {
      slot = document.createElement('span');
      slot.className = 'card-stack-slot';
      discBtn.parentNode.insertBefore(slot, discBtn);
      slot.appendChild(discBtn);
    }
    slot.style.setProperty('--cs-pad-x', `${pad}px`);
    slot.style.setProperty('--cs-pad-y', `${pad}px`);

    discBtn.dataset.cardCount = String(cardCount);
    let stack = discBtn.querySelector(':scope > .card-stack-layers');
    if (layers === 0) {
      stack?.remove();
      return;
    }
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
        card.style.setProperty('--cs-x', `${i * step}px`);
        card.style.setProperty('--cs-y', `${-i * step}px`);
        stack.appendChild(card);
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
      const inDock = Boolean(res.closest('.my-assets'));

      const countEl = res.querySelector('.rival-token-count');
      if (countEl) {
        ensureMiniCoinStack(countEl, parseCount(countEl), inDock ? 7 : 5, inDock);
      }

      const discBtn = res.querySelector('.rival-discount');
      if (discBtn) {
        ensureCardStackSlot(discBtn, parseCount(discBtn), inDock);
      }
    }

    const golds = root.querySelectorAll('.rival-gold');
    for (const gold of golds) {
      const countEl = gold.querySelector(':scope > b');
      if (!countEl) continue;
      const inDock = Boolean(gold.closest('.my-assets'));
      ensureMiniCoinStack(countEl, parseCount(countEl), inDock ? 5 : 4, inDock);
    }
  }

  function decorateDecks(root) {
    const decks = root.querySelectorAll('.market .deck[data-tier]');
    for (const deck of decks) {
      const count = parseCount(deck.querySelector('b'));
      const layers = count === 0 ? 0 : Math.min(4, Math.max(1, Math.ceil(count / 9)));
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
          sheet.style.setProperty('--dt-x', `${i * 1.5}px`);
          sheet.style.setProperty('--dt-y', `${i * 1.5}px`);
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

  let historyExpanded = false;
  let cachedHistoryKey = '';
  let cachedHistoryEntries = [];
  let historyFetching = false;

  function relocateRoomPill(app) {
    const headerRight = app.querySelector('.site-header .header-right');
    const pill = app.querySelector('.game-heading .room-pill');
    if (headerRight && pill) {
      // Remove any stale duplicate pill left over from a previous header render
      for (const old of headerRight.querySelectorAll('.room-pill')) {
        if (old !== pill) old.remove();
      }
      pill.title = 'Click to copy invite link';
      pill.setAttribute('aria-label', `Room code ${pill.textContent.replace(/[^A-Z0-9]/g, '')} — click to copy invite link`);
      const conn = headerRight.querySelector('#connection');
      if (conn) headerRight.insertBefore(pill, conn);
      else headerRight.prepend(pill);
    }
    // Remove 3-dot table menu button completely — its actions live on the main screen now.
    for (const menuBtn of app.querySelectorAll('.mobile-table-menu')) {
      menuBtn.remove();
    }
  }

  function ensureMainPassButton(app) {
    const bankAction = app.querySelector('.bank .bank-action');
    if (!bankAction) return;

    // Keep selection summary strictly single-line so selecting coins never shifts the bank height.
    const summarySpan = bankAction.querySelector('.selection-summary > span');
    if (summarySpan) {
      const m = summarySpan.textContent?.match(/Selected\s+(\d+)\s+tokens?/i);
      if (m) {
        summarySpan.textContent = `${m[1]} selected`;
      }
    }

    if (bankAction.querySelector(':scope > .main-pass-btn')) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'text-button main-pass-btn';
    btn.dataset.do = 'pass';
    btn.textContent = 'No action: Pass';
    btn.title = 'Pass turn when no legal action is available';
    bankAction.appendChild(btn);
  }

  function currentRoomCode() {
    const q = new URLSearchParams(location.search).get('room');
    if (q && /^[A-Za-z2-9]{6}$/.test(q)) return q.toUpperCase();
    const pill = document.querySelector('.room-pill');
    const m = pill?.textContent?.match(/[A-Z2-9]{6}/);
    return m ? m[0] : '';
  }

  async function refreshHistoryLog(forceKey) {
    if (historyFetching) return;
    const code = currentRoomCode();
    if (!code) return;
    let sess = null;
    try {
      sess = JSON.parse(localStorage.getItem('session:' + code) || 'null');
    } catch {}
    if (!sess?.token) return;
    historyFetching = true;
    try {
      const res = await fetch(`/api/rooms/${code}?lang=en`, {
        headers: { Authorization: `Bearer ${sess.token}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      const log = data?.room?.game?.log;
      if (Array.isArray(log)) {
        cachedHistoryKey = forceKey;
        cachedHistoryEntries = log;
        renderInlineHistoryList();
      }
    } catch {
      // Ignore transient network errors; next board update retries
    } finally {
      historyFetching = false;
    }
  }

  let lastRenderedHistorySig = '';

  function renderInlineHistoryList() {
    const panel = document.querySelector('.inline-history');
    if (!panel) return;
    const list = panel.querySelector('.inline-history-list');
    const countBadge = panel.querySelector('.inline-history-count');
    const toggleBtn = panel.querySelector('.inline-history-toggle');
    if (!list || !toggleBtn) return;

    const entries = cachedHistoryEntries;
    const sig = `${historyExpanded ? 1 : 0}|${entries.length}|${entries[0]?.round || ''}|${entries[0]?.text || ''}`;
    if (sig === lastRenderedHistorySig && list.children.length > 0) return;
    lastRenderedHistorySig = sig;

    if (countBadge) countBadge.textContent = String(entries.length);
    const shown = historyExpanded ? entries : entries.slice(0, 5);

    list.textContent = '';
    if (shown.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'inline-history-empty';
      empty.textContent = 'Waiting for the first move…';
      list.appendChild(empty);
    } else {
      for (const item of shown) {
        const row = document.createElement('p');
        row.className = 'inline-history-item';
        const rnd = document.createElement('span');
        rnd.className = 'inline-history-round';
        rnd.textContent = `R${item.round}`;
        const txt = document.createElement('span');
        txt.className = 'inline-history-text';
        txt.textContent = item.text;
        row.append(rnd, txt);
        list.appendChild(row);
      }
    }

    panel.classList.toggle('is-expanded', historyExpanded);
    toggleBtn.textContent = historyExpanded
      ? 'Top 5 ▲'
      : entries.length > 5
        ? `All (${entries.length}) ▼`
        : 'Expand ▼';
    toggleBtn.setAttribute('aria-expanded', String(historyExpanded));
  }

  function ensureInlineHistory(app) {
    const noblesArea = app.querySelector('.nobles-area');
    if (!noblesArea) return;

    let panel = noblesArea.querySelector(':scope > .inline-history');
    if (!panel) {
      panel = document.createElement('aside');
      panel.className = `inline-history${historyExpanded ? ' is-expanded' : ''}`;
      panel.setAttribute('aria-label', 'Recent game history');

      const header = document.createElement('div');
      header.className = 'inline-history-header';

      const titleBtn = document.createElement('button');
      titleBtn.type = 'button';
      titleBtn.className = 'inline-history-title';
      titleBtn.dataset.do = 'history';
      titleBtn.title = 'Open full game history modal';
      const titleText = document.createElement('strong');
      titleText.textContent = 'History';
      const countBadge = document.createElement('span');
      countBadge.className = 'inline-history-count';
      countBadge.textContent = '0';
      const openIcon = document.createElement('span');
      openIcon.setAttribute('aria-hidden', 'true');
      openIcon.textContent = '↗';
      titleBtn.append(titleText, countBadge, openIcon);

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'inline-history-toggle';
      toggleBtn.setAttribute('aria-expanded', String(historyExpanded));
      toggleBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        historyExpanded = !historyExpanded;
        renderInlineHistoryList();
      });

      header.append(titleBtn, toggleBtn);

      const list = document.createElement('div');
      list.className = 'inline-history-list';

      panel.append(header, list);
      noblesArea.appendChild(panel);
    }

    const roundText = app.querySelector('.table-title span')?.textContent?.trim() || '';
    const latestText = app.querySelector('.live-activity [role="log"]')?.textContent?.trim() || '';
    const key = `${currentRoomCode()}|${roundText}|${latestText}`;
    renderInlineHistoryList();
    if (key !== cachedHistoryKey) {
      refreshHistoryLog(key);
    }
  }

  function enhanceAll() {
    if (applying) return;
    applying = true;
    observer.disconnect();
    try {
      const app = document.getElementById('app');
      if (app) {
        relocateRoomPill(app);
        decorateBank(app);
        decoratePlayers(app);
        decorateDecks(app);
        ensureMainPassButton(app);
        ensureInlineHistory(app);
      }
      decorateCollectionModal();
    } finally {
      observeTargets();
      applying = false;
    }
  }

  const observer = new MutationObserver(() => enhanceAll());

  function observeTargets() {
    const app = document.getElementById('app');
    const modal = document.getElementById('modal');
    if (app) observer.observe(app, { childList: true, subtree: true });
    if (modal) observer.observe(modal, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  }

  function boot() {
    enhanceAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

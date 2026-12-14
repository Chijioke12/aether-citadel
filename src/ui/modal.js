import {
  getUpgradeCost,
  getUpgradeMaxLevel,
  RIG_SPECS,
  SECTOR_THEMES,
} from '../game/storage.js';
import { ICONS, TOY } from './icons.js';

const UPGRADE_LIST = [
  { key: 'hull', name: 'Hull Armor', desc: '+1 hull heart per tier' },
  { key: 'cannon', name: 'Pulse Blaster', desc: 'Faster fire & bolt power' },
  { key: 'chrono', name: 'Chrono Core', desc: 'Longer slow & faster charge' },
  { key: 'magnet', name: 'Shard Magnet', desc: 'Wider crystal pull radius' },
];

let modalFocusIdx = 0;

export function resetModalFocus() {
  modalFocusIdx = 0;
}

function getModalScrollContainer(container) {
  return container.querySelector('.toy-kai-body') || container.querySelector('.modal-body');
}

export function scrollIntoViewCustom(scrollContainer, element, padding = 6) {
  if (!scrollContainer || !element) return;

  const containerRect = scrollContainer.getBoundingClientRect();
  const itemRect = element.getBoundingClientRect();
  const viewHeight = scrollContainer.clientHeight;
  if (viewHeight <= 0) return;

  const relTop = itemRect.top - containerRect.top;
  const relBottom = itemRect.bottom - containerRect.top;

  if (relTop < padding) {
    scrollContainer.scrollTop = Math.max(0, scrollContainer.scrollTop + relTop - padding);
  } else if (relBottom > viewHeight - padding) {
    const maxScroll = Math.max(0, scrollContainer.scrollHeight - viewHeight);
    scrollContainer.scrollTop = Math.min(
      maxScroll,
      scrollContainer.scrollTop + relBottom - (viewHeight - padding),
    );
  }
}

export function handleModalKey(key, container, { activeTab, onTabChange, onClose }) {
  const focusables = Array.from(
    container.querySelectorAll('[data-modal-item="true"]:not([disabled])'),
  );

  if (key === 'SoftLeft') {
    const order = ['hangar', 'sectors', 'controls'];
    const next = order[(order.indexOf(activeTab) + 1) % order.length];
    modalFocusIdx = 0;
    onTabChange(next);
    return true;
  }

  if (key === 'SoftRight' || key === 'Backspace' || key === 'Escape') {
    onClose();
    return true;
  }

  const scrollContainer = getModalScrollContainer(container);

  if (focusables.length === 0) {
    if (scrollContainer && (key === 'ArrowDown' || key === 'ArrowUp')) {
      scrollContainer.scrollTop += key === 'ArrowDown' ? 40 : -40;
      return true;
    }
    return false;
  }

  if (key === 'ArrowDown' || key === 'ArrowRight') {
    modalFocusIdx = (modalFocusIdx + 1) % focusables.length;
    applyModalFocus(container, focusables);
    return true;
  }

  if (key === 'ArrowUp' || key === 'ArrowLeft') {
    modalFocusIdx = (modalFocusIdx - 1 + focusables.length) % focusables.length;
    applyModalFocus(container, focusables);
    return true;
  }

  if (key === 'Enter') {
    const target = focusables[Math.min(modalFocusIdx, focusables.length - 1)];
    if (target && target.getAttribute('data-disabled') !== 'true') {
      target.click();
    }
    return true;
  }

  return false;
}

function applyModalFocus(container, focusables) {
  let activeEl = null;
  focusables.forEach((el, idx) => {
    const active = idx === modalFocusIdx;
    if (active) {
      el.classList.add('kai-focused');
      activeEl = el;
    } else {
      el.classList.remove('kai-focused');
    }
  });

  const scrollContainer = getModalScrollContainer(container);
  if (scrollContainer && activeEl) {
    if (modalFocusIdx === 0) {
      scrollContainer.scrollTop = 0;
    } else {
      scrollIntoViewCustom(scrollContainer, activeEl, 6);
    }
  }
}

function renderLevelPips(lvl, max) {
  let out = '<span class="toy-pip-row">';
  for (let i = 0; i < max; i++) {
    out += `<span class="toy-pip ${i < lvl ? 'filled' : ''}"></span>`;
  }
  out += '</span>';
  return out;
}

function renderKaiNativeModal(container, props) {
  const { activeTab, saveData } = props;

  const tabs = [
    { id: 'hangar', label: 'Rig' },
    { id: 'sectors', label: 'Sec' },
    { id: 'controls', label: 'Key' },
  ]
    .map(
      (t) =>
        `<button type="button" class="toy-kai-tab ${activeTab === t.id ? 'active' : ''}" data-tab="${t.id}">${t.label}</button>`,
    )
    .join('');

  let bodyHtml = '';

  if (activeTab === 'hangar') {
    const rigsRows = Object.keys(RIG_SPECS)
      .map((rigId) => {
        const rig = RIG_SPECS[rigId];
        const unlocked = saveData.unlockedRigs.includes(rigId);
        const selected = saveData.selectedRig === rigId;
        const canAfford = saveData.shards >= rig.cost;

        let badgeClass = 'toy-badge-sky';
        let badgeText = 'USE';
        let disabledAttr = '';

        if (selected) {
          badgeClass = 'toy-badge-amber';
          badgeText = 'ON';
        } else if (!unlocked) {
          if (canAfford) {
            badgeClass = 'toy-badge-emerald';
            badgeText = `${rig.cost}`;
          } else {
            badgeClass = 'toy-badge-locked';
            badgeText = `${rig.cost}`;
            disabledAttr = 'data-disabled="true"';
          }
        }

        return `
          <div role="button" tabindex="-1" class="toy-kai-row ${selected ? 'selected' : ''}" data-modal-item="true" data-rig="${rigId}" ${disabledAttr}>
            <span class="toy-kai-icon">${TOY.rig[rigId]}</span>
            <span class="toy-kai-info">
              <span class="toy-kai-title">${rig.name}</span>
              <span class="toy-kai-sub font-mono-num">H${rig.baseHull} · S${Math.round(rig.speedBonus * 100)} · F${Math.round(rig.fireRateBonus * 100)}</span>
            </span>
            <span class="toy-kai-badge ${badgeClass}">${badgeText}</span>
          </div>
        `;
      })
      .join('');

    const upgRows = UPGRADE_LIST.map((item) => {
      const lvl = saveData.upgrades[item.key];
      const max = getUpgradeMaxLevel(item.key);
      const maxed = lvl >= max;
      const cost = getUpgradeCost(item.key, lvl);
      const canAfford = saveData.shards >= cost;

      let badgeClass = 'toy-badge-locked';
      let badgeText = `${cost}`;
      let disabledAttr = 'data-disabled="true"';

      if (maxed) {
        badgeClass = 'toy-badge-emerald';
        badgeText = 'MAX';
      } else if (canAfford) {
        badgeClass = 'toy-badge-amber';
        badgeText = `${cost}`;
        disabledAttr = '';
      }

      return `
        <div role="button" tabindex="-1" class="toy-kai-row" data-modal-item="true" data-upgrade="${item.key}" ${disabledAttr}>
          <span class="toy-kai-icon">${TOY.upgrade[item.key]}</span>
          <span class="toy-kai-info">
            <span class="toy-kai-title">${item.name}</span>
            ${renderLevelPips(lvl, max)}
          </span>
          <span class="toy-kai-badge ${badgeClass}">${badgeText}</span>
        </div>
      `;
    }).join('');

    bodyHtml = `
      <div class="toy-kai-sec-label">EXO-RIGS</div>
      <div class="toy-kai-list">${rigsRows}</div>
      <div class="toy-kai-sec-label" style="margin-top:8px;">UPGRADES</div>
      <div class="toy-kai-list">${upgRows}</div>
    `;
  } else if (activeTab === 'sectors') {
    const secRows = SECTOR_THEMES.map((sec, idx) => {
      const selected = saveData.startingSector === sec.id;
      return `
        <div role="button" tabindex="-1" class="toy-kai-row ${selected ? 'selected' : ''}" data-modal-item="true" data-sector="${sec.id}">
          <span class="toy-kai-icon">${TOY.sector[sec.id]}</span>
          <span class="toy-kai-info">
            <span class="toy-kai-title">0${idx + 1} · ${sec.name.split(' ')[0]}</span>
            <span class="toy-kai-sub">${sec.bossName}</span>
          </span>
          <span class="toy-kai-badge ${selected ? 'toy-badge-amber' : 'toy-badge-sky'}">${selected ? 'ON' : 'GO'}</span>
        </div>
      `;
    }).join('');

    bodyHtml = `
      <div class="toy-kai-sec-label">SELECT SECTOR</div>
      <div class="toy-kai-list">${secRows}</div>
    `;
  } else {
    const keys = [
      ['4 / ◀', '6 / ▶', 'Steer Lanes'],
      ['2 / ▲', '8 / ▼', 'Jump / Slide'],
      ['OK / 5', '', 'Fire Cannon'],
      ['LSK / 1', '', 'Aegis EMP'],
      ['RSK / 3', '', 'Chrono Slow'],
      ['End', '', 'Pause / Back'],
    ];
    bodyHtml = `
      <div class="toy-kai-sec-label">KAIOS KEYPAD</div>
      <div class="toy-kai-list">
        ${keys
          .map(
            ([k1, k2, desc]) => `
          <div class="toy-kai-keyrow">
            <span class="toy-keycap-wrap">
              <span class="toy-keycap">${k1}</span>
              ${k2 ? `<span class="toy-keycap">${k2}</span>` : ''}
            </span>
            <span class="toy-kai-keydesc">${desc}</span>
          </div>
        `,
          )
          .join('')}
      </div>
    `;
  }

  const prevScrollEl = getModalScrollContainer(container);
  const prevScrollTop = prevScrollEl ? prevScrollEl.scrollTop : 0;

  container.innerHTML = `
    <div class="toy-kai-modal" role="dialog" aria-modal="true" aria-label="Hangar and Sectors">
      <div class="toy-kai-header">
        <div class="toy-kai-tabs">${tabs}</div>
        <div class="toy-shard-pill font-mono-num">
          ${TOY.shard}
          <span>${saveData.shards}</span>
        </div>
      </div>
      <div class="toy-kai-body">${bodyHtml}</div>
      <div class="kaios-softbar">
        <button type="button" id="modal-soft-left" style="color:#38bdf8;text-align:left;">Tab</button>
        <button type="button" id="modal-soft-ok" class="font-display" style="color:#fbbf24;font-weight:700;">Select</button>
        <button type="button" id="modal-soft-right" style="color:#34d399;text-align:right;">Back</button>
      </div>
    </div>
  `;

  const newScrollEl = getModalScrollContainer(container);
  if (newScrollEl && prevScrollTop > 0) {
    newScrollEl.scrollTop = prevScrollTop;
  }

  wireModalEvents(container, props);
}

function renderDesktopModal(container, props) {
  const { activeTab, saveData } = props;

  const tabBtns = ['hangar', 'sectors', 'controls']
    .map((tab) => {
      const label =
        tab === 'hangar' ? 'Craft & Upgrades' : tab === 'sectors' ? 'Sectors' : 'Controls';
      return `<button type="button" class="seg-btn ${activeTab === tab ? 'active-amber' : ''}" data-tab="${tab}">${label}</button>`;
    })
    .join('');

  let bodyHtml = '';

  if (activeTab === 'hangar') {
    const rigsHtml = Object.keys(RIG_SPECS)
      .map((rigId) => {
        const rig = RIG_SPECS[rigId];
        const unlocked = saveData.unlockedRigs.includes(rigId);
        const selected = saveData.selectedRig === rigId;
        const canAfford = saveData.shards >= rig.cost;

        let btnClass = 'btn-secondary';
        let btnLabel = `Unlock (${rig.cost})`;
        let disabledAttr = '';
        if (selected) {
          btnClass = 'btn-primary';
          btnLabel = 'Equipped';
        } else if (unlocked) {
          btnClass = 'btn-secondary';
          btnLabel = 'Equip Rig';
        } else if (!canAfford) {
          btnClass = 'btn-ghost';
          disabledAttr = 'disabled style="opacity:0.45;cursor:not-allowed;"';
        }

        return `
          <div class="item-card ${selected ? 'selected' : ''}">
            <div>
              <div style="display:flex;align-items:center;margin-bottom:8px;">
                <span style="display:inline-flex;margin-right:10px;">${TOY.rig[rigId]}</span>
                <span class="font-display" style="font-weight:700;font-size:16px;color:#fff;">${rig.name}</span>
              </div>
              <p style="margin:0 0 10px;font-size:12px;color:#cbd5e1;line-height:1.45;">${rig.subtitle}</p>
              <div class="font-mono-num" style="font-size:11px;color:#fbbf24;">
                Hull ${rig.baseHull} · Spd ${Math.round(rig.speedBonus * 100)}% · Fire ${Math.round(rig.fireRateBonus * 100)}%
              </div>
            </div>
            <button type="button" class="${btnClass}" style="width:100%;" data-modal-item="true" data-rig="${rigId}" ${disabledAttr}>${btnLabel}</button>
          </div>
        `;
      })
      .join('');

    const upgradesHtml = UPGRADE_LIST.map((item) => {
      const lvl = saveData.upgrades[item.key];
      const max = getUpgradeMaxLevel(item.key);
      const maxed = lvl >= max;
      const cost = getUpgradeCost(item.key, lvl);
      const canAfford = saveData.shards >= cost;

      let btnHtml = '';
      if (maxed) {
        btnHtml = `<button type="button" class="btn-ghost" disabled style="color:#34d399;cursor:default;">Maxed</button>`;
      } else if (canAfford) {
        btnHtml = `<button type="button" class="btn-primary" data-modal-item="true" data-upgrade="${item.key}">${cost} Shards</button>`;
      } else {
        btnHtml = `<button type="button" class="btn-ghost" disabled style="opacity:0.45;cursor:not-allowed;">${cost}</button>`;
      }

      return `
        <div class="item-card" style="flex-direction:row;align-items:center;padding:14px;">
          <div style="display:flex;align-items:center;min-width:0;margin-right:10px;">
            <span style="display:inline-flex;margin-right:10px;flex-shrink:0;">${TOY.upgrade[item.key]}</span>
            <div style="min-width:0;">
              <div style="display:flex;align-items:center;">
                <span style="font-size:14px;font-weight:700;color:#fff;margin-right:8px;">${item.name}</span>
                ${renderLevelPips(lvl, max)}
              </div>
              <p style="margin:4px 0 0;font-size:11px;color:#94a3b8;">${item.desc}</p>
            </div>
          </div>
          ${btnHtml}
        </div>
      `;
    }).join('');

    bodyHtml = `
      <div>
        <h3 class="font-display" style="margin:0 0 10px;font-size:14px;font-weight:700;color:#fbbf24;">Select Exo-Rig</h3>
        <div class="grid-3">${rigsHtml}</div>
      </div>
      <div style="border-top:2px solid #1e293b;padding-top:14px;">
        <h3 class="font-display" style="margin:0 0 10px;font-size:14px;font-weight:700;color:#38bdf8;">System Upgrades</h3>
        <div class="grid-2">${upgradesHtml}</div>
      </div>
    `;
  } else if (activeTab === 'sectors') {
    bodyHtml = `<div class="grid-3">${SECTOR_THEMES.map((sec, idx) => {
      const selected = saveData.startingSector === sec.id;
      return `
        <div class="item-card ${selected ? 'selected' : ''}">
          <div>
            <div style="display:flex;align-items:center;margin-bottom:10px;">
              <span style="display:inline-flex;margin-right:10px;">${TOY.sector[sec.id]}</span>
              <div>
                <div style="font-size:10px;color:#94a3b8;">Sector 0${idx + 1}</div>
                <div class="font-display" style="font-size:16px;font-weight:700;color:#fff;">${sec.name}</div>
              </div>
            </div>
            <div style="font-size:12px;color:#cbd5e1;">Guardian: ${sec.bossName}</div>
          </div>
          <button type="button" class="${selected ? 'btn-primary' : 'btn-secondary'}" style="width:100%;" data-modal-item="true" data-sector="${sec.id}">
            ${selected ? 'Active Sector' : 'Select Sector'}
          </button>
        </div>
      `;
    }).join('')}</div>`;
  } else {
    bodyHtml = `
      <div class="grid-2">
        <div class="item-card">
          <h3 class="font-display" style="margin:0 0 10px;font-size:14px;font-weight:700;color:#fbbf24;">KaiOS Keypad Controls</h3>
          <div style="font-size:12px;display:flex;flex-direction:column;">
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #1e293b;"><span style="color:#94a3b8;">D-Pad Left / Right (4 / 6)</span><span>Strafe Lanes</span></div>
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #1e293b;"><span style="color:#94a3b8;">D-Pad Up / Down (2 / 8)</span><span>Jump / Slide</span></div>
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #1e293b;"><span style="color:#94a3b8;">Center OK Key (5)</span><span>Fire Cannon</span></div>
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #1e293b;"><span style="color:#94a3b8;">Soft Left Key (1)</span><span>Aegis EMP Pulse</span></div>
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #1e293b;"><span style="color:#94a3b8;">Soft Right Key (3)</span><span>Chrono Slow</span></div>
            <div style="display:flex;justify-content:space-between;padding:6px 0;"><span style="color:#94a3b8;">Back / End Key</span><span>Pause / Back</span></div>
          </div>
        </div>
        <div class="item-card">
          <h3 class="font-display" style="margin:0 0 10px;font-size:14px;font-weight:700;color:#38bdf8;">Desktop Keyboard</h3>
          <div style="font-size:12px;display:flex;flex-direction:column;">
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #1e293b;"><span style="color:#94a3b8;">Shift Lanes</span><span class="font-mono-num">Left / Right or A / D</span></div>
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #1e293b;"><span style="color:#94a3b8;">Jump &amp; Double-Jump</span><span class="font-mono-num">Up or W</span></div>
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #1e293b;"><span style="color:#94a3b8;">Slide / Fast Dive</span><span class="font-mono-num">Down or S</span></div>
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #1e293b;"><span style="color:#94a3b8;">Fire Pulse Cannon</span><span class="font-mono-num">Space or Enter</span></div>
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #1e293b;"><span style="color:#94a3b8;">Aegis EMP Pulse</span><span class="font-mono-num">SoftLeft or Q</span></div>
            <div style="display:flex;justify-content:space-between;padding:6px 0;"><span style="color:#94a3b8;">Chrono Slow</span><span class="font-mono-num">SoftRight or E</span></div>
          </div>
        </div>
      </div>
    `;
  }

  const prevScrollEl = getModalScrollContainer(container);
  const prevScrollTop = prevScrollEl ? prevScrollEl.scrollTop : 0;

  container.innerHTML = `
    <div class="modal-wide" role="dialog" aria-modal="true" aria-label="Workshop and Sectors">
      <div class="modal-header">
        <div style="display:flex;align-items:center;flex-wrap:wrap;">
          <h2 class="font-display" style="margin:0 16px 0 0;font-size:18px;font-weight:700;color:#fff;white-space:nowrap;">Workshop &amp; Sectors</h2>
          <div class="segmented-group">${tabBtns}</div>
        </div>
        <div style="display:flex;align-items:center;">
          <div class="toy-shard-pill font-mono-num" style="margin-right:12px;">
            ${TOY.shard}
            <span>${saveData.shards}</span>
          </div>
          <button type="button" id="modal-close-btn" aria-label="Close" style="padding:2px;display:inline-flex;">${ICONS.close}</button>
        </div>
      </div>
      <div class="modal-body">${bodyHtml}</div>
    </div>
  `;

  const newScrollEl = getModalScrollContainer(container);
  if (newScrollEl && prevScrollTop > 0) {
    newScrollEl.scrollTop = prevScrollTop;
  }

  wireModalEvents(container, props);
}

function wireModalEvents(container, { activeTab, onTabChange, onSelectOrBuyRig, onUpgrade, onSelectSector, onClose }) {
  container.querySelector('#modal-close-btn')?.addEventListener('click', onClose);
  container.querySelector('#modal-soft-right')?.addEventListener('click', onClose);
  container.querySelector('#modal-soft-left')?.addEventListener('click', () => {
    const order = ['hangar', 'sectors', 'controls'];
    const next = order[(order.indexOf(activeTab) + 1) % order.length];
    modalFocusIdx = 0;
    onTabChange(next);
  });
  container.querySelector('#modal-soft-ok')?.addEventListener('click', () => {
    const focusables = Array.from(
      container.querySelectorAll('[data-modal-item="true"]:not([disabled])'),
    );
    const target = focusables[Math.min(modalFocusIdx, focusables.length - 1)];
    if (target && target.getAttribute('data-disabled') !== 'true') {
      target.click();
    }
  });

  container.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      modalFocusIdx = 0;
      onTabChange(btn.getAttribute('data-tab'));
    });
  });
  container.querySelectorAll('[data-rig]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.getAttribute('data-disabled') === 'true') return;
      onSelectOrBuyRig(btn.getAttribute('data-rig'));
    });
  });
  container.querySelectorAll('[data-upgrade]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.getAttribute('data-disabled') === 'true') return;
      onUpgrade(btn.getAttribute('data-upgrade'));
    });
  });
  container.querySelectorAll('[data-sector]').forEach((btn) => {
    btn.addEventListener('click', () => onSelectSector(btn.getAttribute('data-sector')));
  });

  const focusables = Array.from(
    container.querySelectorAll('[data-modal-item="true"]:not([disabled])'),
  );
  if (focusables.length > 0) {
    modalFocusIdx = Math.min(modalFocusIdx, focusables.length - 1);
    applyModalFocus(container, focusables);
  }
}

export function renderWorkshopModal(container, props) {
  if (!props.activeTab) {
    container.classList.add('hidden');
    container.innerHTML = '';
    return;
  }

  container.classList.remove('hidden');
  if (props.isNativeKai) {
    renderKaiNativeModal(container, props);
  } else {
    renderDesktopModal(container, props);
  }
}

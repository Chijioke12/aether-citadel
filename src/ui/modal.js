import {
  getUpgradeCost,
  getUpgradeMaxLevel,
  RIG_SPECS,
  SECTOR_THEMES,
} from '../game/storage.js';
import { ICONS } from './icons.js';

const UPGRADE_LIST = [
  { key: 'hull', name: 'Hull Plating', desc: 'Adds +1 maximum hull integrity per tier' },
  { key: 'cannon', name: 'Pulse Cannon', desc: 'Increases plasma bolt fire rate and damage' },
  { key: 'chrono', name: 'Chrono Capacitor', desc: 'Extends Chrono Slow duration and recharge speed' },
  { key: 'magnet', name: 'Aether Magnet', desc: 'Expands shard attraction radius across lanes' },
];

let modalFocusIdx = 0;

export function resetModalFocus() {
  modalFocusIdx = 0;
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

  if (focusables.length === 0) return false;

  if (key === 'ArrowDown' || key === 'ArrowRight') {
    modalFocusIdx = (modalFocusIdx + 1) % focusables.length;
    applyModalFocus(focusables);
    return true;
  }

  if (key === 'ArrowUp' || key === 'ArrowLeft') {
    modalFocusIdx = (modalFocusIdx - 1 + focusables.length) % focusables.length;
    applyModalFocus(focusables);
    return true;
  }

  if (key === 'Enter') {
    const target = focusables[Math.min(modalFocusIdx, focusables.length - 1)];
    if (target) target.click();
    return true;
  }

  return false;
}

function applyModalFocus(focusables) {
  focusables.forEach((el, idx) => {
    const active = idx === modalFocusIdx;
    el.classList.toggle('kai-focused', active);
    if (active && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  });
}

export function renderWorkshopModal(
  container,
  { activeTab, saveData, isNativeKai, onTabChange, onSelectOrBuyRig, onUpgrade, onSelectSector, onClose },
) {
  if (!activeTab) {
    container.classList.add('hidden');
    container.innerHTML = '';
    return;
  }

  container.classList.remove('hidden');

  const tabBtns = ['hangar', 'sectors', 'controls']
    .map((tab) => {
      const label =
        tab === 'hangar' ? (isNativeKai ? 'Hangar' : 'Craft & Upgrades') : tab === 'sectors' ? 'Sectors' : 'Controls';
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
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
                <span class="font-display" style="font-weight:700;font-size:${isNativeKai ? '13px' : '16px'};color:#fff;">${rig.name}</span>
                <span style="width:10px;height:10px;border-radius:3px;border:1px solid rgba(255,255,255,0.2);background:${rig.primaryColor};"></span>
              </div>
              <p style="margin:0 0 8px;font-size:11px;color:#94a3b8;line-height:1.4;">${rig.subtitle}</p>
              <div class="font-mono-num" style="font-size:10px;color:#cbd5e1;">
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
        <div class="item-card" style="flex-direction:row;align-items:center;padding:${isNativeKai ? '10px' : '14px'};">
          <div style="min-width:0;margin-right:8px;">
            <div style="display:flex;align-items:center;">
              <span style="font-size:${isNativeKai ? '12px' : '14px'};font-weight:600;color:#fff;margin-right:6px;">${item.name}</span>
              <span class="font-mono-num" style="font-size:11px;color:#fbbf24;">${lvl}/${max}</span>
            </div>
            <p style="margin:3px 0 0;font-size:11px;color:#94a3b8;">${item.desc}</p>
          </div>
          ${btnHtml}
        </div>
      `;
    }).join('');

    bodyHtml = `
      <div>
        <h3 style="margin:0 0 10px;font-size:13px;font-weight:600;color:#e2e8f0;">Select Exo-Rig</h3>
        <div class="grid-3">${rigsHtml}</div>
      </div>
      <div style="border-top:1px solid #1e293b;padding-top:14px;">
        <h3 style="margin:0 0 10px;font-size:13px;font-weight:600;color:#e2e8f0;">System Upgrades</h3>
        <div class="grid-2">${upgradesHtml}</div>
      </div>
    `;
  } else if (activeTab === 'sectors') {
    bodyHtml = `<div class="grid-3">${SECTOR_THEMES.map((sec, idx) => {
      const selected = saveData.startingSector === sec.id;
      return `
        <div class="item-card ${selected ? 'selected' : ''}">
          <div>
            <div style="height:${isNativeKai ? '36px' : '64px'};border-radius:6px;margin-bottom:8px;border:1px solid rgba(255,255,255,0.1);background:linear-gradient(180deg, ${sec.skyTop} 0%, ${sec.skyHorizon} 100%);"></div>
            <div style="font-size:10px;color:#94a3b8;margin-bottom:2px;">Sector 0${idx + 1}</div>
            <div class="font-display" style="font-size:${isNativeKai ? '13px' : '16px'};font-weight:700;color:#fff;">${sec.name}</div>
            <div style="font-size:11px;color:#94a3b8;margin-top:3px;">Guardian: ${sec.bossName}</div>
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
        <div>
          <h3 class="font-display" style="margin:0 0 10px;font-size:14px;font-weight:700;color:#fff;">KaiOS Keypad Controls</h3>
          <div style="font-size:11px;display:flex;flex-direction:column;">
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #1e293b;">
              <span style="color:#94a3b8;">D-Pad Left / Right (4 / 6)</span>
              <span>Strafe Lanes</span>
            </div>
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #1e293b;">
              <span style="color:#94a3b8;">D-Pad Up / Down (2 / 8)</span>
              <span>Jump / Slide</span>
            </div>
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #1e293b;">
              <span style="color:#94a3b8;">Center OK Key (5)</span>
              <span>Fire Cannon</span>
            </div>
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #1e293b;">
              <span style="color:#94a3b8;">Soft Left Key (1)</span>
              <span>Aegis EMP Pulse</span>
            </div>
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #1e293b;">
              <span style="color:#94a3b8;">Soft Right Key (3)</span>
              <span>Chrono Slow</span>
            </div>
            <div style="display:flex;justify-content:space-between;padding:6px 0;">
              <span style="color:#94a3b8;">Back / End Key</span>
              <span>Pause / Back</span>
            </div>
          </div>
        </div>
        ${
          isNativeKai
            ? ''
            : `
        <div>
          <h3 class="font-display" style="margin:0 0 10px;font-size:14px;font-weight:700;color:#fff;">Desktop Keyboard</h3>
          <div style="font-size:11px;display:flex;flex-direction:column;">
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #1e293b;">
              <span style="color:#94a3b8;">Shift Lanes</span>
              <span class="font-mono-num">Left / Right or A / D</span>
            </div>
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #1e293b;">
              <span style="color:#94a3b8;">Jump & Double-Jump Glide</span>
              <span class="font-mono-num">Up or W</span>
            </div>
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #1e293b;">
              <span style="color:#94a3b8;">Slide / Fast Dive</span>
              <span class="font-mono-num">Down or S</span>
            </div>
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #1e293b;">
              <span style="color:#94a3b8;">Fire Pulse Cannon</span>
              <span class="font-mono-num">Space or Enter</span>
            </div>
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #1e293b;">
              <span style="color:#94a3b8;">Aegis EMP Pulse</span>
              <span class="font-mono-num">SoftLeft or Q</span>
            </div>
            <div style="display:flex;justify-content:space-between;padding:6px 0;">
              <span style="color:#94a3b8;">Chrono Slow</span>
              <span class="font-mono-num">SoftRight or E</span>
            </div>
          </div>
        </div>`
        }
      </div>
    `;
  }

  container.innerHTML = `
    <div class="modal-wide ${isNativeKai ? 'modal-kai-full' : ''}" role="dialog" aria-modal="true" aria-label="Workshop and Sectors">
      <div class="modal-header" style="${isNativeKai ? 'padding:8px 10px;' : ''}">
        <div style="display:flex;align-items:center;flex-wrap:wrap;">
          ${isNativeKai ? '' : '<h2 class="font-display" style="margin:0 16px 0 0;font-size:18px;font-weight:700;color:#fff;white-space:nowrap;">Workshop & Sectors</h2>'}
          <div class="segmented-group">${tabBtns}</div>
        </div>
        <div style="display:flex;align-items:center;">
          <div class="font-mono-num" style="font-size:11px;color:#cbd5e1;white-space:nowrap;margin-right:${isNativeKai ? '0' : '12px'};">
            <span style="color:#94a3b8;margin-right:3px;">Shards:</span>
            <strong style="color:#38bdf8;">${saveData.shards}</strong>
          </div>
          ${
            isNativeKai
              ? ''
              : `<button type="button" id="modal-close-btn" aria-label="Close" style="padding:6px;border-radius:8px;color:#94a3b8;">${ICONS.close}</button>`
          }
        </div>
      </div>
      <div class="modal-body" style="${isNativeKai ? 'padding:10px;flex:1;' : ''}">${bodyHtml}</div>
      ${
        isNativeKai
          ? `<div class="kaios-softbar">
              <button type="button" id="modal-soft-left" style="color:#38bdf8;">Tab</button>
              <button type="button" id="modal-soft-ok" class="font-display" style="color:#fbbf24;font-weight:700;">Select</button>
              <button type="button" id="modal-soft-right" style="color:#34d399;">Back</button>
            </div>`
          : ''
      }
    </div>
  `;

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
    if (target) target.click();
  });

  container.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      modalFocusIdx = 0;
      onTabChange(btn.getAttribute('data-tab'));
    });
  });
  container.querySelectorAll('[data-rig]').forEach((btn) => {
    btn.addEventListener('click', () => onSelectOrBuyRig(btn.getAttribute('data-rig')));
  });
  container.querySelectorAll('[data-upgrade]').forEach((btn) => {
    btn.addEventListener('click', () => onUpgrade(btn.getAttribute('data-upgrade')));
  });
  container.querySelectorAll('[data-sector]').forEach((btn) => {
    btn.addEventListener('click', () => onSelectSector(btn.getAttribute('data-sector')));
  });

  const focusables = Array.from(
    container.querySelectorAll('[data-modal-item="true"]:not([disabled])'),
  );
  if (focusables.length > 0) {
    modalFocusIdx = Math.min(modalFocusIdx, focusables.length - 1);
    applyModalFocus(focusables);
  }
}

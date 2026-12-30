import { QUALITY_NAMES } from '../config/retro';
import { ASSETS, CREATURES, FACES, PROPS } from '../config/assets';
import { BOSS_ROSTER, type BossDefinition } from '../config/bosses';
import { LEVELS } from '../config/levels';
import type { RetroSettings } from '../config/retro';
import { glamourFrameUrl } from './AnekimArt';
import { MERCY_OPTIONS, PROGRESSION_ORDER, STAGE_INTROS, renderNetNalaTicket, type MercyKind } from './MuseumPass';
import type { HudSnapshot, PlayerWeapon } from './types';

export interface UICallbacks {
  onStart: () => void;
  onRestart: () => void;
  onNextLevel: () => void;
  onMenu: () => void;
  onSelectBoss: (bossId: BossDefinition['id']) => void;
  onSelectLevel: (levelIndex: number) => void;
  onSelectWeapon: (weapon: PlayerWeapon) => void;
  onUiClick: () => void;
  onSfxVolumeChange: (v: number) => void;
  onMusicVolumeChange: (v: number) => void;
  onShuffle: () => void;
  onQuality: (quality:number) => void;
  onRetroChange: (patch: Partial<RetroSettings>) => void;
  onAcceptMercy: (kind: MercyKind) => void;
  onPlayerNameChange: (name: string) => void;
  onToggleUnlockAll: () => void;
  onToggleSecrets: () => void;
  onReplayGreeting: () => void;
}

/**
 * Dark Souls styled DOM HUD (sharp native resolution even when PS1 mode is active):
 * - Title screen: Nameless Hero banner, Opponent Selector, Location Selector
 * - In-game HUD: HP/Stamina/Olivier Flask, Weapon Switcher (Sword / Machine Gun),
 *   Boss Bar, Level Badge, and compact Settings popover (SFX/Music volume + PS1 toggles)
 */
export class UI {
  private readonly hudRoot: HTMLElement;
  private readonly overlayRoot: HTMLElement;
  private readonly callbacks: UICallbacks;

  private playerHpFill!: HTMLElement;
  private playerHpTrail!: HTMLElement;
  private playerStamFill!: HTMLElement;
  private playerStamTrail!: HTMLElement;
  private flaskCountEl!: HTMLElement;
  private levelBadgeEl!: HTMLElement;
  private wepSwordBtn!: HTMLButtonElement;
  private wepGunBtn!: HTMLButtonElement;
  private mercyBadgeEl!: HTMLElement;
  private nameInput!: HTMLInputElement;
  private placardEl!: HTMLElement;
  private mercyOfferEl!: HTMLElement;
  private ticketWrapEl!: HTMLElement;
  private ticketCanvas!: HTMLCanvasElement;
  private downloadTicketBtn!: HTMLButtonElement;
  private dioramaEl!: HTMLElement;
  private dioramaLeftEl!: HTMLElement;
  private dioramaPropEl!: HTMLImageElement;
  private dioramaRightEl!: HTMLElement;
  private dioramaBubbleEl!: HTMLElement;
  private dioramaDisclaimerEl!: HTMLElement;
  private introPortraitEl!: HTMLElement;
  private introCompanionEl!: HTMLImageElement;
  private introTextEl!: HTMLElement;
  private dioramaMoodIdx = 0;
  private dioramaBossKey = '';
  private glamourEl!: HTMLElement;
  private unlockBtnEl!: HTMLButtonElement;
  private secretUnlockBtnEl!: HTMLButtonElement;
  private secretEls: HTMLElement[] = [];
  private greetingOverlay!: HTMLElement;
  private greetingTitleEl!: HTMLElement;
  private greetingStatusEl!: HTMLElement;
  private greetingProgFillEl!: HTMLElement;
  private greetingReplayBtnEl!: HTMLButtonElement;
  private cardBioEl!: HTMLElement;
  private lastUnlockedLimit = 1;
  private sealImg: HTMLImageElement;
  private lastPhaseRendered = '';

  private settingsBtn!: HTMLButtonElement;
  private settingsPanel!: HTMLElement;
  private sfxSlider!: HTMLInputElement;
  private sfxValEl!: HTMLElement;
  private musicSlider!: HTMLInputElement;
  private musicValEl!: HTMLElement;
  private ps1Toggle!: HTMLInputElement;
  private jitterToggle!: HTMLInputElement;
  private adaptiveToggle!: HTMLInputElement;

  private bossWrap!: HTMLElement;
  private warningEl!: HTMLElement;
  private eventBannerEl!: HTMLElement;
  private bossNameEl!: HTMLElement;
  private bossDmgEl!: HTMLElement;
  private bossHpFill!: HTMLElement;
  private bossHpTrail!: HTMLElement;

  private titleOverlay!: HTMLElement;
  private endOverlay!: HTMLElement;
  private endTitleEl!: HTMLElement;
  private endSubEl!: HTMLElement;
  private endBtnEl!: HTMLButtonElement;
  private nextBtnEl!: HTMLButtonElement;
  private menuBtnEl!: HTMLButtonElement;

  private bossCards: HTMLButtonElement[] = [];
  private levelTabs: HTMLButtonElement[] = [];

  private hpTrailVal = 1;
  private stamTrailVal = 1;
  private bossTrailVal = 1;
  private quality!: HTMLSelectElement;
  private intro!: HTMLElement;
  private settingsSynced = false;

  constructor(hudRoot: HTMLElement, overlayRoot: HTMLElement, callbacks: UICallbacks) {
    this.hudRoot = hudRoot;
    this.overlayRoot = overlayRoot;
    this.callbacks = callbacks;
    this.sealImg = new Image();
    this.sealImg.crossOrigin = 'anonymous';
    this.sealImg.src = FACES.gognitogHead;
    this.build();
  }

  private build(): void {
    this.hudRoot.innerHTML = `
      <div class="hud-player">
        <div class="flask-badge" title="Olivier Flask (E / Q / H)">
          <img src="${ASSETS.olivier.path}" alt="Olivier Flask" draggable="false" />
          <span class="flask-count">5</span>
        </div>
        <div class="player-bars">
          <div class="ds-bar ds-bar-hp">
            <div class="ds-bar-trail" data-role="hp-trail"></div>
            <div class="ds-bar-fill ds-hp-fill" data-role="hp-fill"></div>
          </div>
          <div class="ds-bar ds-bar-stam">
            <div class="ds-bar-trail" data-role="stam-trail"></div>
            <div class="ds-bar-fill ds-stam-fill" data-role="stam-fill"></div>
          </div>
          <div class="weapon-bar">
            <button type="button" class="wep-btn" data-wep="sword">[1] 👊 РУКОПАШКА</button>
            <button type="button" class="wep-btn" data-wep="gun">[2] ПУЛЕМЁТ</button>
          </div>
          <div class="mercy-active-badge" hidden></div>
        </div>
      </div>

      <div class="event-banner"></div>
      <div class="attack-warning"></div>
      <div class="hud-level-badge">I · СОВЕТСКАЯ ГОСТИНАЯ</div>

      <div class="hud-boss">
        <div class="boss-header">
          <span class="boss-name">GOGNITOG, THE LAST OLIVIER</span>
          <span class="boss-dmg"></span>
        </div>
        <div class="ds-bar ds-bar-boss">
          <div class="ds-bar-trail" data-role="boss-trail"></div>
          <div class="ds-bar-fill ds-boss-fill" data-role="boss-fill"></div>
        </div>
      </div>
    `;

    this.playerHpFill = this.hudRoot.querySelector('[data-role="hp-fill"]')!;
    this.playerHpTrail = this.hudRoot.querySelector('[data-role="hp-trail"]')!;
    this.playerStamFill = this.hudRoot.querySelector('[data-role="stam-fill"]')!;
    this.playerStamTrail = this.hudRoot.querySelector('[data-role="stam-trail"]')!;
    this.flaskCountEl = this.hudRoot.querySelector('.flask-count')!;
    this.levelBadgeEl = this.hudRoot.querySelector('.hud-level-badge')!;
    this.wepSwordBtn = this.hudRoot.querySelector('[data-wep="sword"]')!;
    this.wepGunBtn = this.hudRoot.querySelector('[data-wep="gun"]')!;
    this.mercyBadgeEl = this.hudRoot.querySelector('.mercy-active-badge')!;
    this.bossWrap = this.hudRoot.querySelector('.hud-boss')!;
    this.eventBannerEl = this.hudRoot.querySelector('.event-banner')!;
    this.warningEl=this.hudRoot.querySelector(".attack-warning")!;
    this.bossNameEl = this.hudRoot.querySelector('.boss-name')!;
    this.bossDmgEl = this.hudRoot.querySelector('.boss-dmg')!;
    this.bossHpFill = this.hudRoot.querySelector('[data-role="boss-fill"]')!;
    this.bossHpTrail = this.hudRoot.querySelector('[data-role="boss-trail"]')!;

    this.wepSwordBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onSelectWeapon('sword');
    });
    this.wepGunBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onSelectWeapon('gun');
    });

    const bossCardsHtml = BOSS_ROSTER.map(
      (boss) => `
        <button type="button" class="hero-card${boss.secret ? ' secret-boss' : ''}" data-boss="${boss.id}"${boss.secret ? ' data-secret="1" hidden' : ''} style="--hero-accent: ${boss.accent}">
          <span class="hero-portrait" style="background-image: url('${boss.face}'); background-size: ${boss.staticFace ? 'contain' : '400% 400%'}; background-position: ${boss.staticFace ? 'center' : '0% 0%'}"></span>
          <span class="hero-name">${boss.name}</span>${boss.secret ? '<span class="secret-tag">SECRET</span>' : ''}
        </button>
      `,
    ).join('');

    const levelTabsHtml = LEVELS.map(
      (lvl, idx) => `
        <button type="button" class="level-tab" data-level="${idx}"${lvl.secret ? ' data-secret="1" hidden' : ''}>
          <span class="level-num">${lvl.numeral}</span>
          <span class="level-title">${lvl.name}</span>
        </button>
      `,
    ).join('');

    this.overlayRoot.innerHTML = `
      <div class="fight-intro">
        <div class="intro-stage">
          <span class="intro-portrait"></span>
          <img class="intro-companion" alt="" hidden />
        </div>
        <div class="intro-text"></div>
      </div>
      <div class="glamour-overlay"><div class="glamour-tag">СДЕЛАН МАКИЯЖ</div></div>
      <div class="settings-wrap">
        <button type="button" class="settings-btn shuffle-btn" title="Шаффл · Следующий трек" aria-label="Шаффл · Следующий трек">⇄ ♪</button>
        <button type="button" class="settings-btn" title="Settings">⚙</button>
        <div class="settings-panel">
          <div class="settings-title">НАСТРОЙКИ</div>
          <select aria-label="Графика" class="quality-select">
            ${QUALITY_NAMES.map((name,i)=>`<option value="${i}">${name}</option>`).join('')}
          </select>
          <label class="settings-row">
            <span>SFX</span>
            <input type="range" min="0" max="100" value="80" data-role="sfx-slider" />
            <b data-role="sfx-val">80%</b>
          </label>
          <label class="settings-row">
            <span>Музыка</span>
            <input type="range" min="0" max="100" value="48" data-role="music-slider" />
            <b data-role="music-val">48%</b>
          </label>
          <label class="settings-check">
            <input type="checkbox" data-role="ps1-toggle" />
            <span>PS1 Retro (пиксели + дизеринг)</span>
          </label>
          <label class="settings-check">
            <input type="checkbox" data-role="jitter-toggle" />
            <span>Дрожание вершин (PS1)</span>
          </label>
          <label class="settings-check">
            <input type="checkbox" data-role="adaptive-toggle" />
            <span>Адаптивное разрешение</span>
          </label>
        </div>
      </div>

      <div class="overlay title-overlay visible">
        <div class="title-card">
          <div class="title-eyebrow">ТЫ — БЕЗЫМЯННЫЙ ГЕРОЙ</div>
          <h1 class="title-main">GOGNITOG</h1>
          <div class="title-sub">THE LAST OLIVIER</div>

          <div class="selector-block">
            <div class="selector-label">
              ВЫБЕРИ ПРОТИВНИКА
              <button type="button" class="unlock-toggle-btn" data-role="unlock-btn">СНЯТЬ ЗАМКИ</button>
            </div>
            <div class="hero-grid">${bossCardsHtml}</div>
            <div class="hero-bio"></div>
          </div>

          <div class="selector-block">
            <div class="selector-label">ВЫБЕРИ ЛОКАЦИЮ</div>
            <div class="level-grid">${levelTabsHtml}</div>
          </div>

          <div class="name-row">
            <input type="text" class="name-input" maxlength="22" placeholder="ИМЯ ДЛЯ ПРОПУСКА" aria-label="Имя для пропуска" />
          </div>

          <button type="button" class="ds-btn" data-role="start-btn">В БОЙ</button>
          <div class="controls-legend">
            <span><b>PC:</b> WASD · Space Перекат · ЛКМ/J Атака · 1/2/Tab Рукопашка/Пулемёт · E Оливье</span>
            <span><b>Mobile:</b> Джойстик + Кнопки (горизонтальный экран)</span>
          </div>
        </div>
        <button type="button" class="secret-unlock-btn" data-role="secret-unlock-btn" title="···" aria-label="Секретные боссы">☾</button>
      </div>

      <div class="overlay end-overlay">
        <div class="end-banner">
          <div class="end-title">ВЫ НЕ ПРОШЛИ ФЕЙСКОНТРОЛЬ</div>
          <div class="museum-placard" hidden></div>
          <div class="end-sub"></div>
          <div class="mercy-offer" hidden>
            <div class="mercy-title">ПОБЛАЖКА КУРАТОРА · 3 СМЕРТИ ПОДРЯД</div>
            <div class="mercy-grid">
              ${MERCY_OPTIONS.map(
                (m) => `
                  <button type="button" class="mercy-btn" data-mercy="${m.id}">
                    <span class="mercy-name">${m.label}</span>
                    <span class="mercy-desc">${m.desc}</span>
                  </button>
                `,
              ).join('')}
            </div>
          </div>
          <div class="story-diorama" hidden>
            <div class="diorama-actors">
              <button type="button" class="diorama-actor diorama-left" title="Нажми для смены эмоции"></button>
              <button type="button" class="diorama-prop-btn" title="Интерактивный объект">
                <img class="diorama-prop" alt="" draggable="false" />
              </button>
              <button type="button" class="diorama-actor diorama-right" title="Нажми для смены эмоции"></button>
            </div>
            <div class="diorama-bubble"></div>
            <div class="diorama-disclaimer"></div>
          </div>
          <div class="ticket-wrap" hidden>
            <canvas class="ticket-canvas" width="900" height="680"></canvas>
          </div>
          <div class="end-actions">
            <button type="button" class="ds-btn ds-btn-primary" data-role="download-ticket-btn" hidden>СКАЧАТЬ ПРОПУСК</button>
            <button type="button" class="ds-btn ds-btn-primary" data-role="next-btn">ДАЛЬШЕ</button>
            <button type="button" class="ds-btn" data-role="restart-btn">ЗАНОВО</button>
            <button type="button" class="ds-btn ds-btn-ghost" data-role="menu-btn">МЕНЮ</button>
          </div>
        </div>
      </div>

      <div class="overlay greeting-overlay">
        <div class="greeting-top">
          <div class="greeting-eyebrow">✦ ЛИЧНОЕ НОВОГОДНЕЕ ПОЗДРАВЛЕНИЕ ОТ TROAKAR ✦</div>
          <div class="greeting-title">С НОВЫМ ГОДОМ!</div>
        </div>
        <div class="greeting-dock">
          <div class="greeting-status">🔊 TROAKAR ГОВОРИТ...</div>
          <div class="greeting-progress"><div class="greeting-progress-fill"></div></div>
          <div class="greeting-actions">
            <button type="button" class="ds-btn ds-btn-primary" data-role="greeting-replay-btn">↻ ПОСЛУШАТЬ ЕЩЁ РАЗ</button>
            <button type="button" class="ds-btn" data-role="greeting-restart-btn">ЕЩЁ РАЗ</button>
            <button type="button" class="ds-btn ds-btn-ghost" data-role="greeting-menu-btn">МЕНЮ</button>
          </div>
        </div>
      </div>
    `;

    this.settingsBtn = this.overlayRoot.querySelector('.settings-btn:not(.shuffle-btn)')!;
    const shuffle = this.overlayRoot.querySelector<HTMLButtonElement>('.shuffle-btn')!;
    let lastShuffleAt = 0;
    const triggerShuffle = () => {
      const now = performance.now();
      if (now - lastShuffleAt < 350) return;
      lastShuffleAt = now;
      this.callbacks.onShuffle();
      shuffle.animate?.([{ opacity: 0.35, transform: 'scale(0.92)' }, { opacity: 1, transform: 'scale(1)' }], 240);
    };
    shuffle.addEventListener('pointerdown', (e) => e.stopPropagation());
    shuffle.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    shuffle.addEventListener('touchend', (e) => {
      e.preventDefault();
      e.stopPropagation();
      triggerShuffle();
    }, { passive: false });
    shuffle.addEventListener('click', (e) => {
      e.stopPropagation();
      triggerShuffle();
    });
    this.intro=this.overlayRoot.querySelector('.fight-intro')!;
    this.introPortraitEl = this.overlayRoot.querySelector('.intro-portrait')!;
    this.introCompanionEl = this.overlayRoot.querySelector('.intro-companion')!;
    this.introTextEl = this.overlayRoot.querySelector('.intro-text')!;
    this.glamourEl = this.overlayRoot.querySelector('.glamour-overlay')!;
    this.quality=this.overlayRoot.querySelector('.quality-select')!;
    this.quality.onchange=()=>this.callbacks.onQuality(Number(this.quality.value));
    this.settingsPanel = this.overlayRoot.querySelector('.settings-panel')!;
    this.sfxSlider = this.overlayRoot.querySelector('[data-role="sfx-slider"]')!;
    this.sfxValEl = this.overlayRoot.querySelector('[data-role="sfx-val"]')!;
    this.musicSlider = this.overlayRoot.querySelector('[data-role="music-slider"]')!;
    this.musicValEl = this.overlayRoot.querySelector('[data-role="music-val"]')!;
    this.ps1Toggle = this.overlayRoot.querySelector('[data-role="ps1-toggle"]')!;
    this.jitterToggle = this.overlayRoot.querySelector('[data-role="jitter-toggle"]')!;
    this.adaptiveToggle = this.overlayRoot.querySelector('[data-role="adaptive-toggle"]')!;

    this.settingsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onUiClick();
      this.settingsPanel.classList.toggle('open');
    });
    this.settingsPanel.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.settingsPanel.addEventListener('click', (e) => e.stopPropagation());

    this.sfxSlider.addEventListener('input', () => {
      const val = Number(this.sfxSlider.value) / 100;
      this.sfxValEl.textContent = `${this.sfxSlider.value}%`;
      this.callbacks.onSfxVolumeChange(val);
    });
    this.musicSlider.addEventListener('input', () => {
      const val = Number(this.musicSlider.value) / 100;
      this.musicValEl.textContent = `${this.musicSlider.value}%`;
      this.callbacks.onMusicVolumeChange(val);
    });
    this.ps1Toggle.addEventListener('change', () => {
      this.callbacks.onUiClick();
      this.callbacks.onRetroChange({ enabled: this.ps1Toggle.checked });
    });
    this.jitterToggle.addEventListener('change', () => {
      this.callbacks.onUiClick();
      this.callbacks.onRetroChange({ vertexJitter: this.jitterToggle.checked });
    });
    this.adaptiveToggle.addEventListener('change', () => {
      this.callbacks.onUiClick();
      this.callbacks.onRetroChange({ adaptiveResolution: this.adaptiveToggle.checked });
    });

    this.titleOverlay = this.overlayRoot.querySelector('.title-overlay')!;
    this.endOverlay = this.overlayRoot.querySelector('.end-overlay')!;
    this.endTitleEl = this.overlayRoot.querySelector('.end-title')!;
    this.endSubEl = this.overlayRoot.querySelector('.end-sub')!;
    this.endBtnEl = this.overlayRoot.querySelector('[data-role="restart-btn"]')!;
    this.nextBtnEl = this.overlayRoot.querySelector('[data-role="next-btn"]')!;
    this.menuBtnEl = this.overlayRoot.querySelector('[data-role="menu-btn"]')!;
    this.nameInput = this.overlayRoot.querySelector('.name-input')!;
    this.placardEl = this.overlayRoot.querySelector('.museum-placard')!;
    this.mercyOfferEl = this.overlayRoot.querySelector('.mercy-offer')!;
    this.ticketWrapEl = this.overlayRoot.querySelector('.ticket-wrap')!;
    this.ticketCanvas = this.overlayRoot.querySelector('.ticket-canvas')!;
    this.downloadTicketBtn = this.overlayRoot.querySelector('[data-role="download-ticket-btn"]')!;
    this.dioramaEl = this.overlayRoot.querySelector('.story-diorama')!;
    this.dioramaLeftEl = this.overlayRoot.querySelector('.diorama-left')!;
    this.dioramaPropEl = this.overlayRoot.querySelector('.diorama-prop')!;
    this.dioramaRightEl = this.overlayRoot.querySelector('.diorama-right')!;
    this.dioramaBubbleEl = this.overlayRoot.querySelector('.diorama-bubble')!;
    this.dioramaDisclaimerEl = this.overlayRoot.querySelector('.diorama-disclaimer')!;

    const cycleMood = (e: Event) => {
      e.stopPropagation();
      this.callbacks.onUiClick();
      this.dioramaMoodIdx += 1;
      this.renderDioramaStep(this.dioramaBossKey);
      this.dioramaEl.classList.remove('jiggle');
      void this.dioramaEl.offsetWidth;
      this.dioramaEl.classList.add('jiggle');
    };
    this.dioramaLeftEl.addEventListener('click', cycleMood);
    this.dioramaRightEl.addEventListener('click', cycleMood);
    this.overlayRoot.querySelector('.diorama-prop-btn')!.addEventListener('click', cycleMood);

    this.nameInput.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.nameInput.addEventListener('keydown', (e) => e.stopPropagation());
    this.nameInput.addEventListener('keyup', (e) => e.stopPropagation());
    this.nameInput.addEventListener('input', () => {
      this.callbacks.onPlayerNameChange(this.nameInput.value);
    });

    for (const btn of Array.from(this.overlayRoot.querySelectorAll<HTMLButtonElement>('.mercy-btn'))) {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const kind = btn.dataset.mercy as MercyKind;
        this.callbacks.onAcceptMercy(kind);
      });
    }

    this.downloadTicketBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onUiClick();
      const link = document.createElement('a');
      link.download = 'net-nala-2027-pass.png';
      link.href = this.ticketCanvas.toDataURL('image/png');
      link.click();
    });

    this.bossCards = Array.from(this.overlayRoot.querySelectorAll('.hero-card'));
    this.secretEls = Array.from(this.overlayRoot.querySelectorAll('[data-secret="1"]'));
    this.cardBioEl = this.overlayRoot.querySelector('.hero-bio')!;
    this.unlockBtnEl = this.overlayRoot.querySelector('[data-role="unlock-btn"]')!;
    this.unlockBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onToggleUnlockAll();
    });
    this.secretUnlockBtnEl = this.overlayRoot.querySelector('[data-role="secret-unlock-btn"]')!;
    this.secretUnlockBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onToggleSecrets();
    });
    for (const card of this.bossCards) {
      card.addEventListener('click', (e) => {
        e.stopPropagation();
        const bossId = card.dataset.boss as BossDefinition['id'];
        const bossObj = BOSS_ROSTER.find((b) => b.id === bossId);
        const pos = PROGRESSION_ORDER.indexOf(bossId);
        if (!bossObj?.secret && pos >= this.lastUnlockedLimit) {
          this.callbacks.onUiClick();
          return;
        }
        this.callbacks.onUiClick();
        this.callbacks.onSelectBoss(bossId);
      });
    }

    this.levelTabs = Array.from(this.overlayRoot.querySelectorAll('.level-tab'));
    for (const tab of this.levelTabs) {
      tab.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onUiClick();
        const idx = Number(tab.dataset.level ?? 0);
        this.callbacks.onSelectLevel(idx);
      });
    }

    const startBtn = this.overlayRoot.querySelector('[data-role="start-btn"]') as HTMLButtonElement;
    startBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.settingsPanel.classList.remove('open');
      this.callbacks.onStart();
    });

    this.endBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onRestart();
    });

    this.nextBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onNextLevel();
    });

    this.menuBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onUiClick();
      this.callbacks.onMenu();
    });

    this.greetingOverlay = this.overlayRoot.querySelector('.greeting-overlay')!;
    this.greetingTitleEl = this.overlayRoot.querySelector('.greeting-title')!;
    this.greetingStatusEl = this.overlayRoot.querySelector('.greeting-status')!;
    this.greetingProgFillEl = this.overlayRoot.querySelector('.greeting-progress-fill')!;
    this.greetingReplayBtnEl = this.overlayRoot.querySelector('[data-role="greeting-replay-btn"]')!;
    this.greetingReplayBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onReplayGreeting();
    });
    this.overlayRoot.querySelector('[data-role="greeting-restart-btn"]')!.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onRestart();
    });
    this.overlayRoot.querySelector('[data-role="greeting-menu-btn"]')!.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onUiClick();
      this.callbacks.onMenu();
    });
  }

  private renderDioramaStep(bossId: string): void {
    const facePos = [
      ['75% 100%', '75% 0%'], // ko / smirk
      ['0% 66.6%', '100% 33.3%'], // wince / evilGrin
      ['25% 66.6%', '50% 33.3%'], // shocked / roar
      ['50% 66.6%', '0% 100%'], // confused / laugh
    ];
    const scenes: Record<
      string,
      { left: string; right: string; rightStatic?: boolean; prop: string; quips: string[]; disclaimer: string }
    > = {
      roma: {
        left: FACES.roma,
        right: FACES.dasha,
        prop: CREATURES.dante,
        quips: [
          'РОМА: «Хозяин квартиры временно не при исполнении. Просьба не наступать в прихожей, блять.»',
          'ДАНТЕ: «Подал жалобу в профсоюз и ушёл спать в коридор.»',
          'ДАША: «Согласно регламенту, сейчас перешьём организм…»',
        ],
        disclaimer: 'Дисклеймер: ни один хаски, тапок и сервер Linux в ходе съёмок не пострадали.',
      },
      dasha: {
        left: FACES.dasha,
        right: FACES.anekim,
        prop: CREATURES.nyusya,
        quips: [
          'ДАША: «Претензии по качеству швов не принимаются. Проходите дальше, хуй с вами.»',
          'НЮСЯ: *категория «А», не гладить — пизда рукам*',
          'АНЕКИМ: «Вам не пришло приглашение, потому что идите нахуй.»',
        ],
        disclaimer: 'Дисклеймер: шиншилла Нюся действует исключительно в рамках самообороны.',
      },
      anekim: {
        left: FACES.anekim,
        right: FACES.troakar,
        prop: PROPS.santa_pigeon.path,
        quips: [
          'АНЕКИМ: «Специальный гость удалился на перекур. Вопрос его магической профпригодности по-прежнему хуй пойми где.»',
          'ШТАМП: «ОТКАЗАНО: НЕТ АТТЕСТАЦИИ (КТО ЭТО ВООБЩЕ ПОДПИСАЛ, БЛЯТЬ)»',
          'TROAKAR: «Переводим ваш позвоночник в 26-ступенный строй.»',
        ],
        disclaimer: 'Дисклеймер: все совпадения с кофейнями, бариста и комиссией по магии случайны.',
      },
      troakar: {
        left: FACES.troakar,
        right: FACES.gognitogHead,
        rightStatic: true,
        prop: CREATURES.mascot1c,
        quips: [
          'TROAKAR: «Ответственный за всё это блядство временно выведен из эксплуатации. База данных повреждена.»',
          '1С: «Нарушение последовательности проведения документов. Вам пиздец.»',
          'ГОГНИТОГ: «Настоящим уведомляю: вы охуели входить без пропуска.»',
        ],
        disclaimer: 'Дисклеймер: 1С: Предприятие (Пробуждённый) не является официальной техподдержкой.',
      },
    };
    const sc = scenes[bossId] ?? scenes.roma;
    const [lp, rp] = facePos[this.dioramaMoodIdx % facePos.length];
    this.dioramaLeftEl.style.backgroundImage = `url('${sc.left}')`;
    this.dioramaLeftEl.style.backgroundSize = '400% 400%';
    this.dioramaLeftEl.style.backgroundPosition = lp;
    this.dioramaRightEl.style.backgroundImage = `url('${sc.right}')`;
    this.dioramaRightEl.style.backgroundSize = sc.rightStatic ? 'contain' : '400% 400%';
    this.dioramaRightEl.style.backgroundPosition = sc.rightStatic ? 'center' : rp;
    this.dioramaPropEl.src = sc.prop;
    this.dioramaBubbleEl.textContent = sc.quips[this.dioramaMoodIdx % sc.quips.length];
    this.dioramaDisclaimerEl.textContent = sc.disclaimer;
  }

  resetTrails(): void {
    this.hpTrailVal = 1;
    this.stamTrailVal = 1;
    this.bossTrailVal = 1;
  }

  update(dt: number, snap: HudSnapshot): void {
    if(this.quality.selectedIndex!==snap.quality)this.quality.selectedIndex=snap.quality;
    this.intro.hidden = snap.phase !== 'intro' && snap.phase !== 'finalPreamble';
    if (snap.phase === 'intro') {
      const boss = BOSS_ROSTER.find((b) => b.id === snap.selectedBossId) ?? BOSS_ROSTER[0];
      const frames = ['33.333% 0%', '0% 33.333%', '100% 33.333%', '66.667% 33.333%'];
      const frame = frames[Math.floor(performance.now() / 420) % frames.length];
      this.introPortraitEl.style.backgroundImage = `url('${boss.face}')`;
      this.introPortraitEl.style.backgroundSize = boss.staticFace ? 'contain' : '400% 400%';
      this.introPortraitEl.style.backgroundPosition = boss.staticFace ? 'center' : frame;
      const compSrc = boss.hasDante
        ? CREATURES.dante
        : boss.hasNyusya
          ? CREATURES.nyusya
          : boss.hasMascot1c
            ? CREATURES.mascot1c
            : boss.hasMadp1g ? CREATURES.madp1g : '';
      this.introCompanionEl.hidden = !compSrc;
      if (compSrc && this.introCompanionEl.src !== new URL(compSrc, location.href).href) {
        this.introCompanionEl.src = compSrc;
      }
      this.introTextEl.textContent = `${snap.introTitle}\n${snap.introBody}`;
    } else if (snap.phase === 'finalPreamble') {
      this.introPortraitEl.style.backgroundImage = `url('${FACES.gognitogHead}')`;
      this.introPortraitEl.style.backgroundSize = 'contain';
      this.introPortraitEl.style.backgroundPosition = 'center';
      this.introCompanionEl.hidden = true;
      this.introTextEl.textContent =
        'КОЛЛЕКТИВНЫЕ ВИБРАЦИИ ПРИНЯЛИ ВАС.\nРедакция GOGNITOG HOUSE с неохотой признаёт ваше право на присутствие.';
    }
    if (!this.settingsSynced) {
      this.settingsSynced = true;
      const sfxPct = Math.round(snap.sfxVolume * 100);
      const musPct = Math.round(snap.musicVolume * 100);
      this.sfxSlider.value = String(sfxPct);
      this.sfxValEl.textContent = `${sfxPct}%`;
      this.musicSlider.value = String(musPct);
      this.musicValEl.textContent = `${musPct}%`;
      this.ps1Toggle.checked = snap.retro.enabled;
      this.jitterToggle.checked = snap.retro.vertexJitter;
      this.adaptiveToggle.checked = snap.retro.adaptiveResolution;
      this.nameInput.value = snap.playerName === 'БЕЗЫМЯННЫЙ' ? '' : snap.playerName;
    }

    if (snap.activeMercy) {
      const opt = MERCY_OPTIONS.find((m) => m.id === snap.activeMercy);
      this.mercyBadgeEl.textContent = opt ? `ПОБЛАЖКА: ${opt.stamp}` : '';
      this.mercyBadgeEl.hidden = false;
    } else {
      this.mercyBadgeEl.hidden = true;
    }

    const hpRatio = Math.max(0, Math.min(1, snap.playerHp / snap.playerMaxHp));
    const stamRatio = Math.max(0, Math.min(1, snap.playerStamina / snap.playerMaxStamina));
    const bossRatio = Math.max(0, Math.min(1, snap.bossHp / snap.bossMaxHp));

    const decay = dt * 0.55;
    this.hpTrailVal = hpRatio > this.hpTrailVal ? hpRatio : Math.max(hpRatio, this.hpTrailVal - decay);
    this.stamTrailVal =
      stamRatio > this.stamTrailVal ? stamRatio : Math.max(stamRatio, this.stamTrailVal - dt * 0.9);
    this.bossTrailVal =
      bossRatio > this.bossTrailVal ? bossRatio : Math.max(bossRatio, this.bossTrailVal - decay * 0.65);

    this.playerHpFill.style.width = `${hpRatio * 100}%`;
    this.playerHpTrail.style.width = `${this.hpTrailVal * 100}%`;
    this.playerStamFill.style.width = `${stamRatio * 100}%`;
    this.playerStamTrail.style.width = `${this.stamTrailVal * 100}%`;
    this.flaskCountEl.textContent = String(snap.healCharges);
    this.levelBadgeEl.hidden=snap.levelName.startsWith("NET NALA");
    this.levelBadgeEl.textContent = `${snap.levelNumeral} · ${snap.levelName}`;

    this.wepSwordBtn.classList.toggle('active', snap.weapon === 'sword');
    this.wepGunBtn.classList.toggle('active', snap.weapon === 'gun');
    this.wepGunBtn.textContent = snap.gunReloading
      ? '[2] ПЕРЕЗАРЯДКА...'
      : `[2] ПУЛЕМЁТ ${snap.gunAmmo}/${snap.gunMaxAmmo}`;

    this.eventBannerEl.textContent = snap.eventBanner;
    this.warningEl.textContent=snap.warning;
    if (snap.glamourActive && !this.glamourEl.style.backgroundImage) {
      this.glamourEl.style.backgroundImage = `url('${glamourFrameUrl()}')`;
    }
    this.glamourEl.classList.toggle('active', snap.glamourActive);
    this.bossNameEl.textContent = snap.bossName;
    this.bossHpFill.style.width = `${bossRatio * 100}%`;
    this.bossHpTrail.style.width = `${this.bossTrailVal * 100}%`;
    this.bossWrap.classList.toggle('phase-2', snap.bossPhase === 2);

    if (snap.recentBossDamageTimer > 0 && snap.recentBossDamage > 0) {
      this.bossDmgEl.textContent = String(Math.round(snap.recentBossDamage));
      this.bossDmgEl.classList.add('visible');
    } else {
      this.bossDmgEl.classList.remove('visible');
    }

    const limit = snap.allUnlockedOverride ? 5 : snap.unlockedCount;
    this.lastUnlockedLimit = limit;
    this.unlockBtnEl.textContent = snap.allUnlockedOverride ? 'ВЕРНУТЬ ЗАМКИ' : 'СНЯТЬ ЗАМКИ';
    this.secretUnlockBtnEl.classList.toggle('active', snap.secretsUnlocked);
    for (const el of this.secretEls) {
      el.hidden = !snap.secretsUnlocked;
    }
    for (const card of this.bossCards) {
      const id = card.dataset.boss as BossDefinition['id'];
      const bossObj = BOSS_ROSTER.find((b) => b.id === id);
      const pos = PROGRESSION_ORDER.indexOf(id);
      const locked = !bossObj?.secret && pos >= limit;
      card.classList.toggle('locked', locked);
      card.classList.toggle('selected', id === snap.selectedBossId);
    }
    for (const tab of this.levelTabs) {
      tab.classList.toggle('selected', Number(tab.dataset.level) === snap.levelIndex);
    }

    const selectedBossObj = BOSS_ROSTER.find((b) => b.id === snap.selectedBossId);
    this.cardBioEl.textContent = selectedBossObj ? selectedBossObj.cardBio : '';

    const inTitle = snap.phase === 'title';
    const inEnd = snap.phase === 'victory' || snap.phase === 'defeat';
    const inGreeting = snap.phase === 'secretGreeting';
    this.hudRoot.classList.toggle('visible', !inTitle && snap.phase !== 'intro' && snap.phase !== 'finalPreamble' && !inGreeting);
    this.titleOverlay.classList.toggle('visible', inTitle);
    this.endOverlay.classList.toggle('visible', inEnd);
    this.greetingOverlay.classList.toggle('visible', inGreeting);
    if (inGreeting) {
      const targetName = selectedBossObj?.name ?? '';
      this.greetingTitleEl.textContent = targetName ? `С НОВЫМ ГОДОМ, ${targetName}!` : 'С НОВЫМ 2027 ГОДОМ!';
      this.greetingStatusEl.textContent = snap.greetingBlocked
        ? '▶ НАЖМИ ЧТОБЫ ВКЛЮЧИТЬ ГОЛОС'
        : snap.greetingPlaying
          ? '🔊 TROAKAR ГОВОРИТ...'
          : '✦ С НОВЫМ 2027 ГОДОМ!';
      this.greetingStatusEl.classList.toggle('speaking', snap.greetingPlaying);
      this.greetingProgFillEl.style.width = `${Math.round(snap.greetingProgress * 100)}%`;
      this.greetingReplayBtnEl.textContent = snap.greetingBlocked ? '▶ ВКЛЮЧИТЬ ГОЛОС' : '↻ ПОСЛУШАТЬ ЕЩЁ РАЗ';
    }

    if (snap.phase === 'victory') {
      const stagePos = PROGRESSION_ORDER.indexOf(snap.selectedBossId);
      const isFinalClear = snap.selectedBossId === 'gognitog';
      const isSecretClear = Boolean(selectedBossObj?.secret);
      const nextStage = !isFinalClear && !isSecretClear && stagePos >= 0 ? STAGE_INTROS[stagePos + 1] : null;
      this.endOverlay.classList.add('victory');
      this.endOverlay.classList.remove('defeat');
      this.endTitleEl.textContent =
        snap.selectedBossId === 'li'
          ? 'TURBOTRANCE ПОВЕРЖЕНА'
          : snap.selectedBossId === 'gelya'
            ? 'СОЛНЕЧНАЯ ДЕВУШКА ПОВЕРЖЕНА'
            : isSecretClear
              ? 'СЕКРЕТНЫЙ БОСС ПОВЕРЖЕН'
              : isFinalClear
                ? 'ГОГНИТОГ ПОВЕРЖЕНА'
                : 'ЭТАП ПРОЙДЕН';
      this.endSubEl.textContent = isFinalClear
        ? '«Администрация с крайним неудовольствием фиксирует ваш допуск. С наступающим, сука.»'
        : isSecretClear
          ? (selectedBossObj?.victoryQuote ?? '')
          : nextStage
            ? `${nextStage.title} — ${nextStage.lines[0]}`
            : 'Все залы пройдены.';
      this.placardEl.hidden = true;
      this.mercyOfferEl.hidden = true;
      this.dioramaEl.hidden = isFinalClear || isSecretClear;
      this.ticketWrapEl.hidden = !isFinalClear;
      this.downloadTicketBtn.hidden = !isFinalClear;
      if (!isFinalClear && !isSecretClear && this.lastPhaseRendered !== 'victory') {
        this.dioramaBossKey = snap.selectedBossId;
        this.dioramaMoodIdx = 0;
        this.renderDioramaStep(this.dioramaBossKey);
      }
      if (isFinalClear && this.lastPhaseRendered !== 'victory') {
        renderNetNalaTicket(
          this.ticketCanvas,
          {
            playerName: snap.playerName,
            visitorNo: snap.visitorNo,
            elapsedSec: snap.runElapsedSec,
            totalDeaths: snap.totalDeaths,
            attempts: snap.attempts,
            bossName: snap.bossName,
            isFinalBoss: true,
            mercyStamps: snap.mercyStamps,
          },
          this.sealImg,
        );
      }
      this.endBtnEl.textContent = 'ЕЩЁ РАЗ';
      this.nextBtnEl.style.display = !isFinalClear && nextStage ? 'inline-block' : 'none';
    } else if (snap.phase === 'defeat') {
      this.endOverlay.classList.add('defeat');
      this.endOverlay.classList.remove('victory');
      this.endTitleEl.textContent = snap.deathHeadline;
      this.placardEl.textContent = snap.deathPlacard;
      this.placardEl.hidden = false;
      this.mercyOfferEl.hidden = snap.consecutiveDeaths < 3;
      this.dioramaEl.hidden = true;
      this.ticketWrapEl.hidden = true;
      this.downloadTicketBtn.hidden = true;
      this.endSubEl.textContent = `${snap.levelNumeral} · ${snap.levelName}`;
      this.endBtnEl.textContent = 'ЗАНОВО';
      this.nextBtnEl.style.display = 'none';
    }
    this.lastPhaseRendered = snap.phase;
  }
}

/* ============================================================
 * 青崖问道 · 3D Phase 0 —— HUD 与界面状态
 * 只负责 DOM 表现；按钮事件与游戏逻辑由 main.js 绑定。
 * ============================================================ */

import { clamp } from './utils.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtNum = (n) => (n == null || Number.isNaN(Number(n)) ? '' : String(n));

/** 有立绘的说话人（与 assets/portrait_<id>.jpg 一一对应；dizi 预埋，NPC 接入后自动生效） */
const TALK_PORTRAIT_IDS = new Set([
  'hero', 'shibo', 'aheng', 'wenren', 'luo', 'shenpo',
  'xuxiansheng', 'ahe', 'liu', 'gu', 'daoren', 'dizi'
]);

export class HUD {
  constructor() {
    this.el = {
      hud: $('hud'),
      boot: $('boot'),
      intro: $('intro'),
      help: $('help'),
      fatal: $('fatal'),
      fatalMsg: $('fatal-msg'),
      fatalDetail: $('fatal-detail'),
      fps: $('fps'),
      fpsPill: document.querySelector('.fps-pill'),
      swordPill: $('sword-pill'),
      swordState: $('sword-state'),
      qgPill: $('qg-pill'),
      qgState: $('qg-state'),
      staminaFill: $('stamina-fill'),
      staminaNum: $('stamina-num'),
      staminaWrap: document.querySelector('.stamina-wrap'),
      // M70 修为 / 吐纳面板
      cultivateWrap: $('cultivate-wrap'),
      cultivateRealm: $('cultivate-realm'),
      cultivateFill: $('cultivate-fill'),
      cultivateNum: $('cultivate-num'),
      meditatePanel: $('meditate-panel'),
      meditateSpot: $('meditate-spot'),
      meditateRate: $('meditate-rate'),
      meditateProgress: $('meditate-progress'),
      meditateHint: $('meditate-hint'),
      meditateFill: $('meditate-fill'),
      camChip: $('cam-chip'),
      areaName: $('area-name'),
      compassNeedle: $('compass-needle'),
      crosshair: $('crosshair'),
      toast: $('toast'),
      moveReadout: $('move-readout'),
      moveName: $('move-name'),
      moveSub: $('move-sub'),
      phases: [...document.querySelectorAll('#move-readout .phase')],
      hitmark: $('hitmark'),
      prompt: $('prompt'),
      promptBtn: $('prompt-btn'),
      promptGlyph: $('prompt-glyph'),
      promptName: $('prompt-name'),
      promptDesc: $('prompt-desc'),
      promptKey: $('prompt-key'),
      lore: $('lore'),
      loreTitle: $('lore-title'),
      loreText: $('lore-text'),
      loreClose: $('lore-close'),
      talk: $('talk'),
      talkAvatar: $('talk-avatar'),
      talkClose: $('talk-close'),
      talkName: $('talk-name'),
      talkRole: $('talk-role'),
      talkLine: $('talk-line'),
      talkTopics: $('talk-topics'),
      talkHint: $('talk-hint'),
      talkNext: $('talk-next'),
      debug: $('debug'),
      btnSword: $('btn-sword'),
      btnQinggong: $('btn-qinggong'),
      btnDodge: $('btn-dodge'),
      btnAttack: $('btn-attack'),
      btnLock: $('btn-lock'),
      btnPhoto: $('btn-photo'),
      btnPersona: $('btn-persona'),
      persona: $('persona'),
      personaScrim: $('persona-scrim'),
      personaClose: $('persona-close'),
      personaBody: $('persona-body'),
      personaAvatar: $('persona-avatar'),
      personaName: $('persona-name'),
      personaTitle: $('persona-title'),
      personaIdentity: $('persona-identity'),
      personaDate: $('persona-date'),
      photoPill: $('photo-pill'),
      btnFullscreen: $('btn-fullscreen'),
      loadProgress: $('load-progress')
    };
    this.touch = false;
    this.photo = false;
    this.currentPrompt = null;
    this.promptHideTimer = 0;
    this.loreOpen = false;
    this.talkOpen = false;
    this.personaOpen = false;
    this.onTalkTopic = null;
    this.onPersonaAction = null;
    this.onPersonaClose = null;
    this.lastTalkState = null;
    // 立绘：当前请求的 src 与序号（序号用于丢弃过期的 onload/onerror）
    this.talkPortraitSrc = '';
    this.talkPortraitSeq = 0;
    this.toastTimer = 0;
    this.hitTimer = 0;
    this.staminaFlashTimer = 0;
    this.lastFPS = 0;
    this.lastFpsPaint = 0;
    this.lastSword = null;
    this.lastMoveKey = '';
    this.lastPhaseKey = '';
    this.debugVisible = false;
    this.locked = false;
    this.lastLoadProgress = null;
    this.qgCool = 0;
    this.dodgeCool = 0;
    // M70 修为条 / 吐纳面板：缓存上次写入，避免每帧写 DOM
    this.cultivationHidden = true;
    this.lastCultivationKey = '';
    this.meditateOn = false;
    this.lastMeditateKey = '';
    this.cultivationFlashTimer = 0;
    // 与 index.html 的初始 hidden 一致：门路关闭/未入定时两条都不可见（?paths=0 不残留）
    if (this.el.cultivateWrap) this.el.cultivateWrap.hidden = true;
    if (this.el.meditatePanel) this.el.meditatePanel.hidden = true;

    // 人物卷：关闭/遮罩点击 + 卷内按钮事件委托（data-pact / data-pkey）
    if (this.el.personaClose) {
      this.el.personaClose.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.onPersonaClose) this.onPersonaClose();
      });
    }
    if (this.el.personaScrim) {
      this.el.personaScrim.addEventListener('click', () => { if (this.onPersonaClose) this.onPersonaClose(); });
    }
    if (this.el.personaBody) {
      this.el.personaBody.addEventListener('click', (e) => {
        const t = e.target && e.target.closest ? e.target.closest('[data-pact]') : null;
        if (!t) return;
        if (e.preventDefault) e.preventDefault();
        if (e.stopPropagation) e.stopPropagation();
        const act = t.getAttribute('data-pact');
        const key = t.getAttribute('data-pkey') || '';
        if (act && this.onPersonaAction) this.onPersonaAction(act, key);
      });
    }
  }

  setTouch(isTouch) {
    this.touch = !!isTouch;
    document.body.classList.toggle('touch', this.touch);
    this.lastMeditateKey = '';
    if (this.el.promptKey) this.el.promptKey.textContent = this.touch ? '轻触细看' : 'F 细看';
    if (this.talkOpen && this.lastTalkState) this.el.talkHint.textContent = this.talkHintText(this.lastTalkState);
    if (this.currentPrompt) {
      const verb = this.currentPrompt.verb || '细看';
      this.el.promptKey.textContent = this.touch ? ('轻触' + verb) : ('F ' + verb);
    }
    this._paintPhotoPill();
  }

  /** 观景模式：body.photo（隐藏常规 HUD，仅留顶部小胶囊）+ 胶囊文案（PC 键鼠 / 触屏降级） */
  _paintPhotoPill() {
    if (!this.el.photoPill) return;
    this.el.photoPill.textContent = this.touch
      ? '观景模式 · 拖动旋转 · 双指缩放 · 轻触退出'
      : '观景模式 · 拖动旋转 · 滚轮缩放 · V/Esc 退出';
  }

  setPhoto(active) {
    this.photo = !!active;
    document.body.classList.toggle('photo', this.photo);
    this._paintPhotoPill();
    if (this.photo) {
      this.hidePrompt();
      this.hideAttack();
    }
  }

  setPlaying(v) {
    document.body.classList.toggle('playing', !!v);
    if (!v) {
      this.hidePrompt();
      this.hideLore();
      this.hideAttack();
      this.hideTalk();
      this.hidePersona();
    }
  }

  hideBoot() {
    const b = this.el.boot;
    if (!b) return;
    b.classList.add('done');
    setTimeout(() => { b.style.display = 'none'; }, 750);
  }

  showIntro() { this.el.intro.classList.remove('hidden'); }
  hideIntro() { this.el.intro.classList.add('hidden'); }

  /**
   * M66 首屏加载进度（intro 内一行小字）：文案由 main.js 按「主角/村人/道具」实际情况给出。
   * 只改文字与样式类，不介入加载逻辑；同一文案不重复写 DOM。
   */
  setLoadProgress(text) {
    const el = this.el.loadProgress;
    if (!el) return;
    const s = String(text == null ? '' : text);
    if (s === this.lastLoadProgress) return;
    this.lastLoadProgress = s;
    el.textContent = s;
    const settled = /就绪|失败|未载入/.test(s);
    el.classList.toggle('done', settled);
    el.classList.toggle('warn', /未载入/.test(s));
  }

  showHelp() {
    this.el.help.classList.remove('hidden');
    document.body.classList.add('help-open');
  }
  hideHelp() {
    this.el.help.classList.add('hidden');
    document.body.classList.remove('help-open');
  }
  isHelpOpen() { return !this.el.help.classList.contains('hidden'); }

  setFatal(msg, detail) {
    if (this.el.boot) this.el.boot.style.display = 'none';
    if (this.el.intro) this.el.intro.classList.add('hidden');
    this.el.fatal.classList.remove('hidden');
    if (msg) this.el.fatalMsg.textContent = msg;
    if (detail) this.el.fatalDetail.textContent = String(detail).slice(0, 2000);
  }

  /* ---------------- 帧率 / 状态 ---------------- */
  updateFPS(fps) {
    this.lastFPS = fps;
    const now = performance.now();
    if (now - this.lastFpsPaint < 240) return;
    this.lastFpsPaint = now;
    const v = Math.max(0, Math.round(fps));
    this.el.fps.textContent = String(v);
    this.el.fpsPill.classList.toggle('warn', v < 29 && v >= 23);
    this.el.fpsPill.classList.toggle('bad', v < 23);
  }

  setSword(armed) {
    if (this.lastSword === armed) return;
    this.lastSword = armed;
    this.el.swordPill.classList.toggle('armed', armed);
    this.el.swordState.textContent = armed ? '已握剑' : '未握剑';
    this.el.crosshair.classList.toggle('armed', armed);
    if (this.el.btnSword) {
      this.el.btnSword.classList.toggle('armed', armed);
      const main = this.el.btnSword.querySelector('.act-main');
      if (main) main.textContent = armed ? '收剑' : '握剑';
    }
  }

  setQinggong(remain, cooldown, staminaOk = true) {
    const r = Math.max(0, remain || 0);
    const cooling = r > 0.02;
    this.el.qgPill.classList.toggle('cooling', cooling);
    this.el.qgState.textContent = cooling ? `轻功 ${r.toFixed(1)}s` : (staminaOk ? '轻功/起跳' : '气力不足');
    if (this.el.btnQinggong) {
      this.el.btnQinggong.classList.toggle('cooling', cooling);
      this.el.btnQinggong.style.setProperty('--cd', cooling ? String(clamp(r / (cooldown || 1.8), 0, 1)) : '0');
    }
  }

  setDodge(remain, cooldown) {
    const r = Math.max(0, remain || 0);
    const cooling = r > 0.02;
    if (this.el.btnDodge) {
      this.el.btnDodge.classList.toggle('cooling', cooling);
      this.el.btnDodge.style.setProperty('--cd', cooling ? String(clamp(r / (cooldown || 0.85), 0, 1)) : '0');
    }
  }

  setStamina(v, max = 100) {
    const val = clamp(v, 0, max);
    this.el.staminaFill.style.width = `${(val / max * 100).toFixed(1)}%`;
    this.el.staminaNum.textContent = String(Math.round(val));
    this.el.staminaWrap.classList.toggle('low', val < 26);
  }

  flashStamina() {
    this.el.staminaWrap.classList.remove('flash');
    void this.el.staminaWrap.offsetWidth;
    this.el.staminaWrap.classList.add('flash');
    clearTimeout(this.staminaFlashTimer);
    this.staminaFlashTimer = setTimeout(() => this.el.staminaWrap.classList.remove('flash'), 400);
  }

  /* ---------------- M70 · 修为条 / 吐纳面板 ---------------- */
  /**
   * 常驻「修为」条（左上气力下方）：境界名 + 玄气 100 进度。
   * view 为 null 时隐藏（?paths=0 门路系统关闭）；只在文字变化时写 DOM。
   */
  setCultivation(view) {
    const wrap = this.el.cultivateWrap;
    if (!wrap) return;
    if (!view) {
      if (!this.cultivationHidden || !wrap.hidden) {
        wrap.hidden = true;
        this.cultivationHidden = true;
        this.lastCultivationKey = '';
      }
      return;
    }
    if (this.cultivationHidden !== false) {
      wrap.hidden = false;
      this.cultivationHidden = false;
    }
    const name = view.realm || '';
    const max = view.xuanQiMax || 100;
    const val = clamp(view.xuanQi || 0, 0, max);
    const key = `${name}|${Math.round(val)}|${max}`;
    if (key === this.lastCultivationKey) return;
    this.lastCultivationKey = key;
    if (this.el.cultivateRealm) this.el.cultivateRealm.textContent = name;
    if (this.el.cultivateNum) this.el.cultivateNum.textContent = `${Math.round(val)}/${max}`;
    if (this.el.cultivateFill) this.el.cultivateFill.style.width = `${(val / max * 100).toFixed(1)}%`;
  }

  /** 破境时让修为条亮一下（金青闪光） */
  flashCultivation() {
    const wrap = this.el.cultivateWrap;
    if (!wrap || !wrap.classList) return;
    wrap.classList.remove('ascend');
    void wrap.offsetWidth;
    wrap.classList.add('ascend');
    clearTimeout(this.cultivationFlashTimer);
    this.cultivationFlashTimer = setTimeout(() => wrap.classList.remove('ascend'), 1300);
  }

  /**
   * 打坐吐纳面板：view = null 收起；否则 { active:true, spotName, rate, xuanQi, xuanQiMax, gained }。
   * 面板显示地点名、玄气 +X/秒、当前进度与起身提示；触屏文案自动换成「移动 / 轻触提示条 起身」。
   */
  setMeditate(view) {
    const panel = this.el.meditatePanel;
    const on = !!(view && view.active);
    if (document.body && document.body.classList) document.body.classList.toggle('meditating', on);
    if (!panel) return;
    if (!on) {
      if (this.meditateOn || !panel.hidden) {
        panel.hidden = true;
        this.meditateOn = false;
        this.lastMeditateKey = '';
      }
      return;
    }
    if (!this.meditateOn) {
      panel.hidden = false;
      this.meditateOn = true;
      this.lastMeditateKey = '';
    }
    const max = view.xuanQiMax || 100;
    const val = clamp(view.xuanQi || 0, 0, max);
    const rateTxt = `玄气 +${Number(view.rate || 0).toFixed(2)}/秒`;
    const hint = this.touch ? '移动 / 轻触提示条 起身' : 'F / Esc / 移动 起身';
    const gained = view.gained != null ? Math.round(view.gained * 10) / 10 : 0;
    const key = `${view.spotName || ''}|${rateTxt}|${Math.round(val)}|${max}|${gained}|${hint}|${view.elapsed != null ? Math.floor(view.elapsed) : 0}`;
    if (key === this.lastMeditateKey) return;
    this.lastMeditateKey = key;
    if (this.el.meditateSpot) this.el.meditateSpot.textContent = view.spotName || '';
    if (this.el.meditateRate) this.el.meditateRate.textContent = rateTxt;
    if (this.el.meditateProgress) {
      this.el.meditateProgress.textContent = `玄气 ${Math.round(val)}/${max}` + (gained > 0 ? ` · 本次 +${gained}` : '');
    }
    if (this.el.meditateHint) this.el.meditateHint.textContent = hint;
    if (this.el.meditateFill) this.el.meditateFill.style.width = `${(val / max * 100).toFixed(1)}%`;
  }

  setCamera(fov, dist) {
    this.el.camChip.textContent = `FOV ${Math.round(fov)}° · 视距 ${dist.toFixed(1)}m`;
  }

  setArea(name) {
    if (this.el.areaName.textContent !== name) this.el.areaName.textContent = name;
  }

  setCompass(camYaw) {
    const deg = (camYaw * 180) / Math.PI;
    this.el.compassNeedle.style.transform = `rotate(${deg.toFixed(1)}deg)`;
  }

  /* ---------------- 招式读条 ---------------- */
  setAttack(move, spec, phase, visible = true) {
    if (!move || !spec || !visible) {
      if (this.el.moveReadout.classList.contains('show')) {
        this.el.moveReadout.classList.remove('show');
      }
      this.lastMoveKey = '';
      return;
    }
    const key = move + '|' + spec.name + '|' + spec.subtitle;
    if (key !== this.lastMoveKey) {
      this.lastMoveKey = key;
      this.el.moveName.textContent = spec.name;
      this.el.moveSub.textContent = spec.subtitle;
      this.el.moveReadout.classList.add('show');
    }
    const pkey = phase || '';
    if (pkey !== this.lastPhaseKey) {
      this.lastPhaseKey = pkey;
      for (const p of this.el.phases) {
        p.classList.toggle('on', p.dataset.phase === phase);
      }
    }
  }

  hideAttack() {
    this.setAttack(null, null, '', false);
    this.lastPhaseKey = '';
  }

  /* ---------------- 提示 / 见闻 / 轻提示 ---------------- */
  setPrompt(anchor) {
    const el = this.el.prompt;
    if (!anchor) {
      document.body.classList.remove('prompting');
      if (!this.currentPrompt) return;
      this.currentPrompt = null;
      el.classList.remove('show');
      clearTimeout(this.promptHideTimer);
      this.promptHideTimer = setTimeout(() => { if (!this.currentPrompt) el.hidden = true; }, 210);
      return;
    }
    clearTimeout(this.promptHideTimer);
    // 同一 id 的文案变化（如打坐中修为进度/破境）也要重绘
    const changed = !this.currentPrompt || this.currentPrompt.id !== anchor.id
      || this.currentPrompt.name !== anchor.name || this.currentPrompt.desc !== anchor.desc
      || (this.currentPrompt.verb || '细看') !== (anchor.verb || '细看');
    this.currentPrompt = anchor;
    if (changed) {
      const verb = anchor.verb || '细看';
      this.el.promptName.textContent = anchor.name;
      this.el.promptDesc.textContent = anchor.desc;
      this.el.promptGlyph.textContent = anchor.name.slice(0, 1);
      this.el.promptKey.textContent = this.touch ? ('轻触' + verb) : ('F ' + verb);
    }
    // 提示条出现时让底部键鼠提示让位（CSS: body.prompting .desktop-hint）
    document.body.classList.add('prompting');
    if (el.hidden) {
      el.hidden = false;
      requestAnimationFrame(() => { if (this.currentPrompt) el.classList.add('show'); });
    } else {
      el.classList.add('show');
    }
  }

  hidePrompt() {
    const el = this.el.prompt;
    this.currentPrompt = null;
    document.body.classList.remove('prompting');
    clearTimeout(this.promptHideTimer);
    el.classList.remove('show');
    this.promptHideTimer = setTimeout(() => { el.hidden = true; }, 200);
  }

  showLore(anchor) {
    if (!anchor) return;
    this.loreOpen = true;
    document.body.classList.add('lore-open');
    this.el.loreTitle.textContent = anchor.name;
    this.el.loreText.textContent = anchor.lore || anchor.desc || '';
    this.el.lore.hidden = false;
    // 重播入场动画
    this.el.lore.style.animation = 'none';
    void this.el.lore.offsetWidth;
    this.el.lore.style.animation = '';
    this.hidePrompt();
  }

  hideLore() {
    this.loreOpen = false;
    document.body.classList.remove('lore-open');
    this.el.lore.hidden = true;
  }

  /* ---------------- 与人搭话 ---------------- */
  /**
   * 说话人立绘：按 npc.id || npc.def.id || npc.def.key 取 assets/portrait_<id>.jpg。
   * - 有映射：预隐藏 → 加载成功后显示（同一位再次打开命中缓存则直接显示，不重复请求）
   * - 无映射：立刻隐藏并清 src
   * - 加载失败：隐藏 + 清 src（配合 CSS :not([src]) 兜底），绝不出现破图
   * - 保留旧 onerror 状态：每次重新绑定 onload/onerror，并用序号丢弃过期回调
   */
  _paintTalkAvatar(npc) {
    const img = this.el.talkAvatar;
    if (!img) return;
    const def = (npc && npc.def) || {};
    const rawId = (npc && npc.id) || def.id || def.key || (npc && npc.key) || '';
    const key = String(rawId).trim().toLowerCase();
    const name = (npc && npc.name) || '村人';
    img.alt = name + '立绘';

    const hide = () => {
      this.talkPortraitSrc = '';
      this.talkPortraitSeq++;
      img.onload = null;
      img.onerror = null;
      img.hidden = true;
      if (typeof img.removeAttribute === 'function') img.removeAttribute('src');
    };

    if (!TALK_PORTRAIT_IDS.has(key)) { hide(); return; }

    const src = 'assets/portrait_' + key + '.jpg';
    const sameSrc = this.talkPortraitSrc === src;
    this.talkPortraitSrc = src;
    const seq = ++this.talkPortraitSeq;
    img.hidden = true;
    img.onload = () => { if (this.talkPortraitSeq === seq) img.hidden = false; };
    img.onerror = () => { if (this.talkPortraitSeq === seq) hide(); };

    if (sameSrc && img.complete && img.naturalWidth > 0) {
      // 同一位村人再次打开：不重新请求，直接显示
      img.hidden = false;
      return;
    }
    img.src = src;
    // 命中缓存时可能同步完成（不依赖 onload 一定再触发）
    if (img.complete && img.naturalWidth > 0) img.hidden = false;
  }

  showTalk(npc) {
    if (!npc || !this.el.talk) return;
    this.talkOpen = true;
    this.loreOpen = false;
    this.el.lore.hidden = true;
    document.body.classList.remove('lore-open');
    document.body.classList.add('talking');
    this.el.talkName.textContent = npc.name;
    this.el.talkRole.textContent = npc.role || '';
    this._paintTalkAvatar(npc);
    this.el.talk.setAttribute('aria-label', '与' + npc.name + '搭话');
    this.el.talk.hidden = false;
    this.el.talk.scrollTop = 0;
    this.lastTalkState = null;
    this.el.talk.style.animation = 'none';
    void this.el.talk.offsetWidth;
    this.el.talk.style.animation = '';
    this.hidePrompt();
  }

  /** 触屏没有键盘，提示文案换成触屏说法；桌面沿用 main.js 传入的提示 */
  talkHintText(state) {
    if (!this.touch) return (state && state.hint) || '';
    const hasTopics = !!(state && state.topics && state.topics.length);
    const nextLabel = ((state && state.nextLabel) || '继续').replace(/\s*→\s*$/, '');
    if (hasTopics) {
      return state.hideNext ? '轻触话头 · 右上角 × 告辞' : `轻触话头 · 或点「${nextLabel}」`;
    }
    return `轻触「${nextLabel}」· 右上角 × 告辞`;
  }

  /** state: { line, topics:[{label, bye?}], hint, nextLabel, hideNext } */
  setTalk(state) {
    if (!state) return;
    this.lastTalkState = state;
    this.el.talkLine.textContent = state.line || '';
    this.el.talkHint.textContent = this.talkHintText(state);
    this.el.talkNext.textContent = state.nextLabel || '继续 →';
    this.el.talkNext.hidden = !!state.hideNext;
    const box = this.el.talkTopics;
    box.textContent = '';
    const items = state.topics || [];
    box.hidden = items.length === 0;
    items.forEach((it, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'talk-topic' + (it.bye ? ' bye' : '');
      const k = document.createElement('i');
      k.textContent = String(i + 1);
      k.setAttribute('aria-hidden', 'true');
      b.appendChild(k);
      b.appendChild(document.createTextNode(it.label));
      // 键盘数字提示：视觉上由 <i> 显示 1–4；无障碍用 aria-keyshortcuts 说明（PC/触屏都保留语义）
      b.setAttribute('aria-keyshortcuts', String(i + 1));
      // PC：提示可点可按数字键（触屏无键盘，靠轻触，不显示 title 干扰）
      if (!this.touch) b.title = `按数字键 ${i + 1} 选择 · 也可点击`;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.onTalkTopic) this.onTalkTopic(i);
      });
      box.appendChild(b);
    });
    if (this.el.talk && typeof this.el.talk.scrollTop === 'number') this.el.talk.scrollTop = 0;
  }

  hideTalk() {
    this.talkOpen = false;
    this.lastTalkState = null;
    document.body.classList.remove('talking');
    if (this.el.talk) this.el.talk.hidden = true;
    if (this.el.talkTopics) this.el.talkTopics.textContent = '';
  }

  /* ---------------- 人物卷（P） ----------------
   * view 来自 paths.buildPersonaView(state, {dev})：只读纯数据，HUD 负责排版。
   * 卷内按钮统一 data-pact / data-pkey，经 onPersonaAction(act, key) 交给 main.js 结算；
   * 关闭（× / 遮罩）经 onPersonaClose() 交给 main.js 收尾。 */
  setPersonaOpen(open) {
    const on = !!open;
    this.personaOpen = on;
    document.body.classList.toggle('persona-open', on);
    if (this.el.btnPersona) this.el.btnPersona.classList.toggle('active', on);
    if (this.el.persona) this.el.persona.hidden = !on;
    if (!on && this.el.personaBody) this.el.personaBody.innerHTML = '';
  }

  showPersona(view) {
    if (!view || !this.el.persona) return;
    this.setPersonaOpen(true);
    if (this.el.personaName) this.el.personaName.textContent = view.name || '青崖客';
    if (this.el.personaTitle) this.el.personaTitle.textContent = view.title || '散人';
    if (this.el.personaIdentity) this.el.personaIdentity.textContent = view.identityLong || '';
    if (this.el.personaDate) this.el.personaDate.textContent = view.dateLabel || '';
    const avatar = this.el.personaAvatar;
    if (avatar) {
      const show = () => { avatar.hidden = false; };
      avatar.onload = show;
      avatar.onerror = () => { avatar.hidden = true; };
      if (avatar.complete && avatar.naturalWidth > 0) show();
    }
    if (this.el.personaBody) {
      this.el.personaBody.innerHTML = this.renderPersonaBody(view);
      this.el.personaBody.scrollTop = 0;
    }
    // 重播入场动画（每次打开都从右侧滑入）
    if (this.el.persona) {
      this.el.persona.style.animation = 'none';
      void this.el.persona.offsetWidth;
      this.el.persona.style.animation = '';
    }
  }

  hidePersona() {
    if (!this.personaOpen && !(this.el.persona && !this.el.persona.hidden)) return;
    this.setPersonaOpen(false);
  }

  isPersonaOpen() { return this.personaOpen; }

  /** 把 buildPersonaView 的纯数据排成卷面 HTML（全部转义；不依赖外部库） */
  renderPersonaBody(view) {
    const q = clamp((view.xuanQi || 0) / (view.xuanQiMax || 100), 0, 1);
    const items = (view.items || []).length
      ? `<div class="pitems">${view.items.map((i) => `<span class="pitem">${esc(i)}</span>`).join('')}</div>` : '';
    const demonWarn = (view.demonValue || 0) >= 20 ? ' warn' : '';
    const stats = `
      <div class="pstats">
        <div class="pstat wide">
          <div class="pstat-k">境界 · 修为</div>
          <div class="pstat-v"><b>${esc(view.realm || '')}</b><small>玄气 ${fmtNum(view.xuanQi)} / ${fmtNum(view.xuanQiMax || 100)}</small></div>
          <div class="pstat-bar"><i style="width:${(q * 100).toFixed(1)}%"></i></div>
        </div>
        <div class="pstat"><div class="pstat-k">玄关 · 根骨</div><div class="pstat-v">${esc(view.xuanGuan || '')}</div></div>
        <div class="pstat"><div class="pstat-k">道心 · 心性</div><div class="pstat-v">${esc(view.daoHeart || '')}<small>${fmtNum(view.daoHeartValue)}</small></div></div>
        <div class="pstat"><div class="pstat-k">入魔</div><div class="pstat-v"><span class="${demonWarn}">${esc(view.demon || '')}</span>${(view.demonValue || 0) > 0 ? `<small>${fmtNum(view.demonValue)}</small>` : ''}</div></div>
        <div class="pstat"><div class="pstat-k">银两 · 贡献</div><div class="pstat-v"><b>${fmtNum(view.silver)}</b><small>文</small> · <b>${fmtNum(view.contribution)}</b><small>贡献</small></div></div>
      </div>`;
    const devHTML = (view.dev && view.dev.enabled && view.dev.actions && view.dev.actions.length)
      ? `<div class="pdev"><div class="pdev-label">调试（?debug=1 / ?paths=dev）</div><div class="pdev-row">${view.dev.actions.map((a) => `<button class="pbtn dev" type="button" data-pact="dev" data-pkey="${esc(a.key)}">${esc(a.label)}</button>`).join('')}</div></div>` : '';
    const self = `
      <section class="ps">
        <div class="ps-head"><span class="ps-title">自身</span><span class="ps-rule"></span><span class="ps-count">${esc(view.seasonTag || '')}</span></div>
        ${stats}
        ${items}
        <div class="pactions">
          <button class="pbtn primary" type="button" data-pact="wait" data-pkey="1">歇一日</button>
          <button class="pbtn" type="button" data-pact="meditate" data-pkey="30">闭关一月</button>
        </div>
        <p class="pact-note">歇一日只换日、不涨修为；闭关一月涨玄气与道心（道心不足时偶有走火之险，道心稳可化心魔）。日子走过，山门、大比、空位与月例都照常变。</p>
        ${devHTML}
      </section>`;

    const paths = view.paths || [];
    const pathHTML = paths.length
      ? paths.map((p) => {
        const rows = (p.rows || []).map((r) => `<li class="${r.ok ? 'ok' : 'gap'}"><i>${r.ok ? '✓' : '·'}</i><span><span class="rl">${esc(r.label)}</span><span class="rh">${esc(r.have)}</span><span class="rarrow">→</span><span class="rn">${esc(r.need)}</span>${!r.ok && r.gap ? `<span class="rgap">${esc(r.gap)}</span>` : ''}</span></li>`).join('');
        const rowsHTML = rows ? `<ul class="ppath-rows">${rows}</ul>` : '';
        const next = !p.placeholder && p.next ? `<p class="ppath-next"><b>下一步</b>${esc(p.next)}</p>` : '';
        const note = p.placeholder && p.note ? `<p class="ppath-next"><b>眼下</b>${esc(p.note)}</p>` : '';
        const meta = (p.contact || p.when)
          ? `<p class="ppath-meta">${p.contact ? `<span><b>找谁</b>${esc(p.contact)}</span>` : ''}${p.when ? `<span><b>何时</b>${esc(p.when)}</span>` : ''}</p>` : '';
        return `<article class="ppath st-${esc(p.statusKey)}">
          <div class="ppath-head"><h3 class="ppath-title">${esc(p.title)}</h3><span class="ppath-badge ${esc(p.statusKey)}">${esc(p.statusLabel)}</span></div>
          ${p.blurb ? `<p class="ppath-blurb">${esc(p.blurb)}</p>` : ''}
          ${rowsHTML}${next}${note}${meta}
        </article>`;
      }).join('')
      : `<p class="ps-empty">还没打听到门路。先和人搭话：问入宗、问宗门、问山外，路都是问出来的。</p>`;
    const pathSection = `
      <section class="ps">
        <div class="ps-head"><span class="ps-title">门路</span><span class="ps-rule"></span><span class="ps-count">${paths.length} 条 · 只记条件，不派活</span></div>
        ${pathHTML}
      </section>`;

    const chores = view.chores || { ask: [], recent: [] };
    const askHTML = (chores.ask || []).map((c) => `<li class="${c.available ? '' : 'dim'}"><span class="cname">${esc(c.name)}</span><span class="crole">${esc(c.role)}</span><span class="chint">${esc(c.hint)}${c.available ? '' : ' · 眼下还不合宜'} · 当面去问</span></li>`).join('');
    const recentHTML = (chores.recent || []).length
      ? `<ul class="precent">${chores.recent.map((r) => `<li><b>${esc(r.dayLabel)}</b><span>${esc(r.text)}</span></li>`).join('')}</ul>` : '';
    const choresSection = `
      <section class="ps">
        <div class="ps-head"><span class="ps-title">差事 · 当面问、当面做</span><span class="ps-rule"></span></div>
        ${chores.note ? `<p class="ps-note">${esc(chores.note)}</p>` : ''}
        <ul class="pchores">${askHTML}</ul>
        ${recentHTML}
      </section>`;

    const people = view.people || [];
    const metN = people.filter((p) => p.met).length;
    const peopleHTML = people.map((p) => `<li class="${p.met ? 'met' : 'unmet'}">
        <div class="pperson-top"><span class="pperson-name">${esc(p.name)}</span><span class="pperson-role">${esc(p.role)}</span><span class="pperson-tier ${esc(p.tierKey)}">${p.met ? esc(p.tier) : '未识'}</span></div>
        <p class="pperson-note">${esc(p.note)}</p>
        ${p.met && p.address ? `<p class="pperson-note">他称你：${esc(p.address)}</p>` : ''}
      </li>`).join('');
    const peopleSection = `
      <section class="ps">
        <div class="ps-head"><span class="ps-title">认识的人</span><span class="ps-rule"></span><span class="ps-count">见过 ${metN} / ${people.length} · 人情只以档位示人</span></div>
        <ul class="ppeople">${peopleHTML}</ul>
      </section>`;

    const news = view.news || [];
    const newsHTML = news.length
      ? news.map((n) => `<li class="k-${esc(n.kind)}"><span class="nday">${esc(n.dayLabel)}</span><span class="ntext">${esc(n.text)}</span></li>`).join('')
      : '<li><span class="ntext">还没什么见闻。出门走走，和人说说话。</span></li>';
    const newsSection = `
      <section class="ps">
        <div class="ps-head"><span class="ps-title">见闻</span><span class="ps-rule"></span><span class="ps-count">最近 ${news.length} 条</span></div>
        <ul class="pnews">${newsHTML}</ul>
      </section>`;

    return self + pathSection + choresSection + peopleSection + newsSection;
  }

  toast(text, kind = 'info', ms = 1650) {
    const t = this.el.toast;
    t.textContent = text;
    t.classList.remove('warn', 'good');
    if (kind === 'warn') t.classList.add('warn');
    if (kind === 'good') t.classList.add('good');
    t.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.classList.remove('show'), ms);
  }

  hitmark() {
    const h = this.el.hitmark;
    h.classList.remove('show');
    void h.offsetWidth;
    h.classList.add('show');
    clearTimeout(this.hitTimer);
    this.hitTimer = setTimeout(() => h.classList.remove('show'), 420);
  }

  /* ---------------- 锁定 / 调试 ---------------- */
  setLockLabel(locked) {
    this.locked = !!locked;
    if (this.el.btnLock) {
      this.el.btnLock.textContent = locked ? '已锁定 · Esc' : '锁定鼠标';
      this.el.btnLock.classList.toggle('active', locked);
    }
    document.body.classList.toggle('locked', locked);
  }

  setDebug(visible, text) {
    this.debugVisible = !!visible;
    this.el.debug.classList.toggle('hidden', !visible);
    if (visible && text) this.el.debug.textContent = text;
  }
  toggleDebug() {
    this.setDebug(!this.debugVisible, this.el.debug.textContent || '');
    return this.debugVisible;
  }

  setFullscreenLabel(on) {
    if (!this.el.btnFullscreen) return;
    this.el.btnFullscreen.textContent = on ? '退出全屏' : '全屏';
  }
}

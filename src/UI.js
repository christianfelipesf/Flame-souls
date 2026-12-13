// HUD em HTML: vida/stamina (com barra "fantasma" de dano), barra do inimigo, marcador de lock-on.
import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const _v = new THREE.Vector3();

export class UI {
  constructor() {
    this.hp = $('hp'); this.hpGhost = $('hpGhost'); this.st = $('st');
    this.ehp = $('ehp'); this.ehpGhost = $('ehpGhost'); this.boss = $('boss');
    this.reticle = $('reticle'); this.msg = $('msg'); this.sub = $('sub'); this.info = $('info');
    this.flashEl = $('flash');
    this.ghost = 1; this.eghost = 1; this.ghostT = 0; this.eghostT = 0; this.lastHp = 1; this.lastEhp = 1;
    this.flashT = 0;
    this.dmgEl = $('edmg'); this.dmgAcc = 0; this.dmgT = 0;
    this.bname = $('bname'); this.minis = new Map();
  }
  mini(e) {
    let m = this.minis.get(e);
    if (!m) {
      const el = document.createElement('div'); el.className = 'mini'; const f = document.createElement('div'); el.appendChild(f);
      document.body.appendChild(el); m = { el, f, t: 0 }; this.minis.set(e, m);
    }
    return m;
  }
  // vinheta vermelha ao ser ferido; fica pulsando com a vida baixa
  heal(n) { const el = this.healEl ??= $('healTxt'); el.textContent = '+' + n; el.style.left = Math.min(98, this.game ? this.game.player.hp / this.game.player.maxHp * 100 : 50) + '%'; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); }
  burn(k) { const el = this.burnEl ??= $('burn'); if (this._burn !== k) { this._burn = k; el.style.opacity = k * 0.9; } }
  bloodFlash(a) { this.hurtT = 1; this.hurtA = 0.5 + a * 0.5; }
  damage(t, n) {
    if (t.isEnemy && t !== this.game?.bossFight) { const m = this.mini(t); m.t = 300; return; }
    if (t !== this.game?.bossFight) return;
    this.dmgAcc += n; this.dmgT = 130;
    this.dmgEl.textContent = this.dmgAcc; this.dmgEl.style.opacity = 1;
  }
  flash(text) { this.flashEl.textContent = text; this.flashEl.classList.remove('show'); void this.flashEl.offsetWidth; this.flashEl.classList.add('show'); }
  show(text, sub, cls) {
    this.msg.textContent = text; this.msg.className = cls || ''; this.sub.textContent = sub || '';
    this.msg.style.opacity = text ? 1 : 0; this.sub.style.opacity = sub ? 1 : 0;
  }
  _ghost(cur, key, tkey, lastKey) {
    if (cur < this[lastKey]) this[tkey] = 50;
    this[lastKey] = cur;
    if (this[tkey] > 0) this[tkey]--;
    else this[key] = Math.max(cur, this[key] - 0.006);
    if (this[key] < cur) this[key] = cur;
    return this[key];
  }
  update(game, camera) {
    this.game = game;
    if (this.dmgT > 0 && --this.dmgT === 0) { this.dmgAcc = 0; this.dmgEl.style.opacity = 0; }
    const p = game.player, e = game.bossFight || game.boss;
    this.hurtEl ??= $('hurt');
    this.hurtT = Math.max(0, (this.hurtT || 0) - 0.03);
    const low = !p.dead && p.hp < p.maxHp * 0.35 ? 0.35 + Math.sin(performance.now() / 260) * 0.15 : 0;
    this.hurtEl.style.opacity = Math.max(low, this.hurtT * (this.hurtA || 0.6));
    if (this.lastBoss !== e) { this.lastBoss = e; this.bname.textContent = e.name; this.eghost = this.lastEhp = e.hp / e.maxHp; this.dmgAcc = 0; this.dmgEl.style.opacity = 0; }
    // barras pequenas sobre inimigos comuns feridos
    for (const [en, m] of this.minis) {
      if (m.t > 0) m.t--;
      let show = m.t > 0 && !en.dead && en.rig.root.visible;
      if (show) {
        _v.copy(en.pos); _v.y += 2.0 * en.rig.o.scale; _v.project(camera);
        show = _v.z < 1;
        m.el.style.transform = `translate(${(_v.x * 0.5 + 0.5) * innerWidth - 32}px, ${(-_v.y * 0.5 + 0.5) * innerHeight}px)`;
        m.f.style.width = Math.max(0, en.hp / en.maxHp) * 100 + '%';
      }
      m.el.style.display = show ? 'block' : 'none';
    }
    const hp = Math.max(0, p.hp / p.maxHp), ehp = Math.max(0, e.hp / e.maxHp);
    this.hp.style.width = hp * 100 + '%';
    this.hpGhost.style.width = this._ghost(hp, 'ghost', 'ghostT', 'lastHp') * 100 + '%';
    this.st.style.width = Math.max(0, p.stamina / p.maxStamina) * 100 + '%';
    this.st.parentElement.classList.toggle('empty', p.stamina <= 0.5);
    this.ehp.style.width = ehp * 100 + '%';
    this.ehpGhost.style.width = this._ghost(ehp, 'eghost', 'eghostT', 'lastEhp') * 100 + '%';
    this.boss.style.opacity = game.started && game.bossFight && !e.dead ? 1 : 0;

    const lt = p.target;
    if (p.lockOn && lt) {
      _v.copy(lt.pos); _v.y += (lt.rig.o.scale > 1.8 ? 1.25 : 1.45) * lt.rig.o.scale;
      _v.project(camera);
      if (_v.z < 1) {
        this.reticle.style.display = 'block';
        this.reticle.style.transform = `translate(${(_v.x * 0.5 + 0.5) * innerWidth}px, ${(-_v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-50%)`;
      } else this.reticle.style.display = 'none';
    } else this.reticle.style.display = 'none';

    if (game.debug) {
      const d = (c) => `${c.state}${c.move ? ':' + c.moveName + ' f' + c.f + '/' + c.move.frames : ''}${c.iframes ? ' [IFRAME]' : ''}${c.hyperArmor ? ' [HA]' : ''}${c.hitboxActive ? ' [ATIVO]' : ''}${c.parryActive ? ' [APARAR]' : ''}${c.isBlocking ? ' [BLOQ]' : ''} poise ${c.poise.toFixed(0)}`;
      this.info.textContent = `JOGADOR ${d(p)}\nst ${p.stamina.toFixed(0)}  buffer ${p.queued || '-'}\nINIMIGO ${d(e)}\nst ${e.stamina.toFixed(0)}  hp ${e.hp.toFixed(0)}`;
      this.info.style.display = 'block';
    } else this.info.style.display = 'none';
  }
}

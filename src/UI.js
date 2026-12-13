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
  }
  damage(t, n) {
    if (t !== this.game?.enemy) return;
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
    const p = game.player, e = game.enemy;
    const hp = Math.max(0, p.hp / p.maxHp), ehp = Math.max(0, e.hp / e.maxHp);
    this.hp.style.width = hp * 100 + '%';
    this.hpGhost.style.width = this._ghost(hp, 'ghost', 'ghostT', 'lastHp') * 100 + '%';
    this.st.style.width = Math.max(0, p.stamina / p.maxStamina) * 100 + '%';
    this.st.parentElement.classList.toggle('empty', p.stamina <= 0.5);
    this.ehp.style.width = ehp * 100 + '%';
    this.ehpGhost.style.width = this._ghost(ehp, 'eghost', 'eghostT', 'lastEhp') * 100 + '%';
    this.boss.style.opacity = game.started && !e.dead ? 1 : 0;

    if (p.lockOn && !e.dead) {
      _v.copy(e.pos); _v.y += 1.45 * e.rig.o.scale;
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

# Flame Souls — protótipo de combate

Protótipo de combate corpo a corpo 3D em Three.js no estilo soulslike: peso, timing,
stamina, rolagem com i-frames e compromisso das ações. Cavaleiros de armadura de placas com metal
PBR e sombreamento suave, sala de pedra iluminada por tochas. Sem sombras dinâmicas nem
pós-processamento, para rodar leve no mobile.

## GitHub Pages

O projeto é 100% estático (sem build). Em **Settings → Pages**, escolha *Deploy from a branch*,
branch `main`, pasta `/ (root)`. O arquivo `.nojekyll` evita processamento pelo Jekyll.

## Rodar localmente

Precisa de um servidor estático (módulos ES6 não carregam via `file://`):

```bash
python3 -m http.server 8000
# abrir http://localhost:8000
```

Three.js vem via importmap (jsDelivr).

## Controles

| Teclado / mouse | Ação |
|---|---|
| WASD | mover |
| Espaço / Shift | toque: rolar (sem direção: passo atrás) · segurar: correr |
| Clique esq. / J | ataque leve (R1), encadeia 2 golpes |
| Clique dir. / K | ataque pesado (R2), com hyper armor |
| E (segurar) | levantar escudo |
| F | aparar (parry) → ataque leve no inimigo atordoado = riposte |
| Q / Tab | lock-on |
| Y / 2 | empunhar com as duas mãos (mais dano e poise, sem escudo) |
| atrás do inimigo + leve | backstab |
| leve logo após rolar / correndo | ataque de rolagem / ataque de corrida |
| Mouse / setas | câmera |
| H | mostra hitboxes e estado/frames |
| R | recomeçar |

Mobile: joystick dinâmico na metade esquerda, arrastar na direita gira a câmera, botões Leve / Pesado /
Rolar (segurar = correr) / Escudo / Aparar / Lock / 2 Mãos.

## Sistemas

- **Passo fixo 60 Hz**: todo golpe é definido em frames (startup, ativos, recovery) em `src/Moves.js`.
- **Stamina**: tudo gasta. Regenera só fora de ação (mais devagar com escudo erguido). Dá para agir com
  1 de stamina, mas ao zerar a regeneração demora mais e você fica sem rolar/atacar/correr.
- **Rolagem**: i-frames reais (frames 4–25 de 44), direção pelo input, recuperação antes de poder agir.
- **Ataques**: sem cancelamento livre; input entra num buffer e só sai no frame de encadeamento.
  Tracking limitado no início do golpe, hitstop ao acertar.
- **Poise / hyper armor**: cada acerto reduz poise; enquanto segura, não há reação. Ao quebrar → stagger.
  Hyper armor (pesados e golpes do inimigo) reduz o dano de poise pela metade. Poise volta após ~3 s sem apanhar.
- **Escudo**: bloqueio frontal custa stamina (estabilidade 55%); stamina negativa = guard break.
  Parry com janela curta; golpe pesado de cima do inimigo não pode ser aparado.
- **Colisão física da arma** (`Combat.constrainBlade`): a cada frame a lâmina é varrida do ângulo do frame
  anterior até o atual contra os colisores (corpo do alvo, escudo erguido, as próprias pernas). No primeiro
  contato ela para exatamente na superfície — esse contato é o próprio acerto, então a espada nunca aparece
  dentro de ninguém, nem durante o hitstop. Nunca entra no chão nem na parede.
- **Rebote**: ao acertar corpo ou escudo, a arma volta pelo mesmo arco antes da recuperação (dá para emendar
  o combo a partir do rebote). Golpes horizontais que batem na parede ou no escudo ricocheteiam e deixam o
  atacante exposto. Golpes esmagadores do inimigo travam na superfície em vez de voltar.
- **Escudo como corpo físico**: com a guarda erguida, a lâmina que bate no escudo é bloqueada pela física.
- **Pano com física**: tabardos e capa (em duas partes articuladas) com mola, gravidade e colisão com quadril,
  joelhos e pés — nunca atravessam as pernas.
- **Inimigo**: varredura (com golpe de volta opcional), golpe de cima atrasado, estocada com investida e
  salto com esmagamento para fechar a distância.
- **Extras**: backstab, ataque de rolagem e de corrida, duas mãos, número de dano acumulado ao lado da
  barra do inimigo, jato de sangue na direção do golpe, passos com tilintar de armadura.
  Tem stamina e poise próprios; IA persegue, rodeia e ataca em intervalos.

## Estrutura

```
index.html        HUD, controles de toque, importmap
index.js          loop de passo fixo, montagem da cena
src/Rig.js        esqueleto (pernas FK, braços IK)
src/Models.js     armaduras, arma e escudo gerados em código (texturas em canvas)
src/Pose.js       formato de pose e interpolação de keyframes
src/Moves.js      dados de golpes, reações e poses
src/Character.js  base: ações por frame, stamina, poise, blending, locomoção
src/Player.js     input → ações, buffer, lock-on, riposte
src/Enemy.js      IA
src/Combat.js     detecção de acerto e resolução (i-frames, parry, bloqueio, dano, poise)
src/InputManager.js, CameraRig.js, UI.js, Effects.js, Audio.js, Arena.js
```

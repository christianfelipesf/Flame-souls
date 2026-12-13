# Flame Souls — protótipo de combate

Protótipo de combate corpo a corpo 3D em Three.js no estilo soulslike: peso, timing,
stamina, rolagem com i-frames e compromisso das ações. Um pequeno castelo abandonado no alto da
montanha, com tudo construído em volta da colisão física: nenhuma arma, corpo, flecha ou câmera
atravessa nada. Sem sombras dinâmicas nem pós-processamento, para rodar leve no mobile.

## Mapa

- **Pátio (spawn ao sul)**: área dos esqueletos. Espadachins com broquel (erguem o escudo quando você
  ataca, rodeiam e golpeiam) e dois arqueiros atrás das muretas perto do portão norte. Ruínas, colunas,
  poço, caixotes e barris — todos sólidos.
- **Arenas como no DS**: névoas nas portas — só o jogador atravessa; nenhum inimigo entra ou sai (e eles
  não enxergam através dela).
- **Norte — arena do chefe**: atravesse a névoa; ela fecha atrás de você até o Cavaleiro Carcomido cair.
- **Leste — arena do gigante**: duas passagens (entra e sai à vontade). O gigante é largo demais para
  passar pelas portas, mas a clava alcança pelo vão. Seu couro é grosso: o golpe quica e faz cócegas
  (22% do dano). Pisão, esmagamento e salto geram onda de choque — role para fora ou pelo meio dela.
  As colunas da arena param a clava.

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
- **Hitbox por osso**: cada personagem tem cápsulas presas aos ossos (cabeça, ombros, peito, quadril, braço,
  antebraço, mão, coxa, canela, pé), que seguem a animação — um golpe pode passar por cima de quem rola,
  entre as pernas, etc. Os esqueletos têm só ossos finos, com vãos de verdade entre eles.
- **Colisão física da arma** (`Combat.constrainBlade`): a cada frame a lâmina é varrida do ângulo do frame
  anterior até o atual contra as cápsulas dos outros, o escudo erguido, as próprias pernas e o mundo (muros,
  colunas, caixotes, chão). No primeiro contato ela para exatamente na superfície — esse contato é o próprio
  acerto. Uma passagem final garante zero interpenetração, e a mão/cabo também são sólidos: se o golpe
  leva o braço contra a pedra, o corpo é que para. Inimigos não se ferem entre si, mas as armas batem nos
  corpos dos aliados.
- **Ossos x carne**: contra esqueletos, a lâmina com o golpe ativo atravessa e corta os ossos (sem rebote,
  estilhaços); contra carne, para e volta. Flechas ricocheteiam nos ossos.
- **Fogo amigo**: armas, flechas e ondas de choque dos inimigos também ferem outros inimigos (um arqueiro
  pode acertar o esqueleto que está na frente; a varredura do chefe pega quem estiver perto).
- **Música adaptativa** (`src/Music.js`): trilhas originais sintetizadas em tempo real — coral com formantes,
  cordas em ostinato, metais, tímpanos/taikos, cravo e reverberação de salão. Três temas: os esqueletos do
  pátio (Lá frígio, cravo seco e estalos de osso, toca enquanto algum esqueleto luta com você), o cavaleiro
  e o gigante; mais vento ambiente, vinheta de vitória e de morte. A música **se adapta ao combate**:
  - a intensidade vem da vida perdida, do chefe ferido, de quantos esqueletos lutam ao mesmo tempo e do
    "calor" do combate (levar golpe esquenta muito e dá um acento de tímpano; acertar e aparar esquentam um
    pouco; o calor esfria em alguns segundos);
  - tudo **transiciona suavemente**: a intensidade segue o alvo aos poucos, nota a nota; o **tom sobe meio
    tom por compasso** até +5 semitons com a vida baixa (e desce do mesmo jeito ao se curar); o tempo
    acelera até +28%; as camadas (coral agudo, cordas em semicolcheias, percussão, metais) entram com
    volume crescente; o timbre das cordas vai abrindo;
  - a melodia dos metais é **gerada a cada frase** (passeio pelas notas do acorde), então nunca repete igual;
  - trocar de música é sempre um crossfade de ~3 s.
- **Sangue**: inimigos de carne sangram — o jato pinta o chão (gotas viram manchas onde caem), o ferido vai
  ficando manchado, a lâmina escurece de sangue a cada acerto e quem bate de perto se suja também. O jogador sangra igual: vinheta vermelha ao ser ferido e, com pouca
  vida, sangue pingando e a borda da tela pulsando.
- **Flechas**: projéteis com gravidade e mira com antecipação; batem no escudo (bloqueio), cravam no corpo
  (presas ao osso atingido), nos muros e no chão. Rolando (i-frames) a flecha passa.
- **Mundo** (`src/World.js`): toda peça sólida é criada junto com o seu colisor (caixa ou cilindro), então
  nada visível fica sem colisão. Corpos são empurrados para fora; a câmera se aproxima quando um muro
  fica no caminho.
- **Rebote**: ao acertar corpo ou escudo, a arma volta pelo mesmo arco antes da recuperação (dá para emendar
  o combo a partir do rebote). Golpes horizontais que batem na parede ou no escudo ricocheteiam e deixam o
  atacante exposto. Golpes esmagadores do inimigo travam na superfície em vez de voltar.
- **Escudo como corpo físico**: com a guarda erguida, a lâmina que bate no escudo é bloqueada pela física.
- **Pano com física**: tabardos e capa (em duas partes articuladas) com mola, gravidade e colisão com quadril,
  joelhos e pés — nunca atravessam as pernas.
- **Chefe**: varredura (com golpe de volta opcional), golpe de cima atrasado, estocada com investida e
  salto com esmagamento para fechar a distância.
- **Extras**: backstab, ataque de rolagem e de corrida, duas mãos, número de dano acumulado ao lado da
  barra do inimigo, jato de sangue na direção do golpe, passos com tilintar de armadura.
  Tem stamina e poise próprios; IA persegue, rodeia e ataca em intervalos.

## Estrutura

```
index.html        HUD, controles de toque, importmap
index.js          loop de passo fixo, montagem da cena
src/Rig.js        esqueleto (pernas FK, braços IK) e hitboxes por osso
src/Models.js     cavaleiros, esqueletos, gigante, armas, escudos e arco gerados em código
src/Pose.js       formato de pose e interpolação de keyframes
src/Moves.js      dados de golpes, reações e poses
src/Character.js  base: ações por frame, stamina, poise, blending, locomoção
src/Player.js     input → ações, buffer, lock-on, riposte
src/World.js      castelo, colisores (caixas/cilindros), montanha e céu
src/Foe.js        base da IA: percepção, perseguição, volta para casa
src/Enemy.js      chefe, esqueleto espadachim, arqueiro e gigante
src/Combat.js     colisão da arma, flechas, ondas de choque, sangue e resolução de golpes
src/Music.js      trilha sonora dinâmica
src/InputManager.js, CameraRig.js, UI.js, Effects.js, Audio.js
```

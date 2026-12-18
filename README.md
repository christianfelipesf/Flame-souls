# Flame Souls — protótipo de combate

Protótipo de combate corpo a corpo 3D em Three.js no estilo soulslike: peso, timing,
stamina, rolagem com i-frames e compromisso das ações. Um pequeno castelo abandonado no alto da
montanha, com tudo construído em volta da colisão física: nenhuma arma, corpo, flecha ou câmera
atravessa nada. Sem sombras dinâmicas nem pós-processamento, para rodar leve no mobile.

## Mapa

Quanto mais difícil o inimigo, mais longe do começo ele fica:

1. **Estrada de subida (spawn, ao sul)**: dois esqueletos sozinhos, um de cada vez, para aprender o básico.
   Braseiros e uma carroça em chamas no caminho.
2. **Pátio**: esqueletos em grupo (revezam: no máximo dois golpeiam por vez, os outros rondam) e dois
   arqueiros atrás das muretas perto do portão norte.
3. **Leste — arena do gigante**: duas passagens (entra e sai à vontade). Largo demais para passar pelas portas,
   mas a marreta alcança pelo vão. Couro grosso: o golpe quica e faz cócegas (22% do dano).
4. **Oeste — galeria em chamas**: fossos de fogo, respiros que entram em erupção e cabeças de pedra que
   cospem fogo em ciclos; dois esqueletos e um arqueiro no meio disso.
5. **Norte — arena do Cavaleiro Carcomido**: atravesse a névoa; ela fecha atrás de você até ele cair.
6. **Fundo da ala oeste — arena do Duelista do Balde**: névoa que prende, arena limpa, só você e ele.

As névoas são como no DS: só o jogador atravessa; nenhum inimigo entra ou sai (e eles não enxergam através dela).

## Inimigos

| Inimigo | Papel | O que testa |
|---|---|---|
| **Gigante da Muralha** (marreta) | Força bruta, área, punição | Respeito, espaçamento, paciência. Golpes lentos e telegrafados com onda de choque; pisão; **chute** em quem gruda nas pernas; **golpe carregado** (agacha com a marreta no alto, brasas sobem dela, salta e afunda o chão, que fica **em chamas** por ~5 s). Arrasta a marreta soltando faíscas. |
| **Cavaleiro Carcomido** (espada longa) | Pressão média e combos | Ritmo básico. Os combos leem a distância: ficou perto → revés; recuou → estocada que avança; estocada → varrida. |
| **Duelista do Balde** (duas espadas, novo) | Velocidade e fintas | Aparar e timing. Golpes curtos com as duas mãos (cada espada tem hitbox), estocada dupla, investida, **fintas** que punem o aparar adiantado, passo lateral e salto para trás com invencibilidade, contra-ataque logo depois de esquivar. Pouca vida e equilíbrio: cada riposte tira mais da metade da vida dele. |
| **Esqueleto com espada** | Volume e fundamentos | Esquiva, quando atacar, stamina. Em grupo, revezam. |
| **Esqueleto arqueiro** | Pressão à distância | Não ficar parado: quase não erra quem está parado, antecipa quem anda em linha reta e atira mais depressa enquanto você luta com outro. |

**Presença**: antes de notar você, os inimigos ficam imóveis de cabeça baixa, à espreita, e erguem a cabeça
de uma vez ao acordar. Esqueletos chacoalham os ossos, o cavaleiro rosna, o gigante urra, o duelista
cruza e raspa as lâminas. Passos pesados fazem o chão tremer. Com a vida baixa, o coração dispara.

## Fogo

Fossos, respiros (brasas avisam antes da erupção), cabeças que cospem jatos de fogo em ciclos e o chão
incendiado pelo gigante. Entrar nas chamas queima (dano ao entrar e enquanto estiver dentro) e você continua
ardendo um pouco ao sair; **rolar apaga mais rápido** e a invencibilidade da rolagem atravessa um jato.
Os inimigos desviam do fogo.

## Cura e sangramento

- **Matar cura**: cada inimigo derrotado devolve vida (mais nos mais fortes) e estanca o sangramento.
- **Sangramento**: um corte faz você (e inimigos de carne) sangrar por alguns segundos: pinga e deixa
  rastro no chão enquanto anda, depois para sozinho.

## Ragdoll e reação aos golpes

- **Ragdoll na morte**: o corpo vira 15 partículas ligadas por hastes (Verlet, sem biblioteca): tronco
  travado como uma caixa, joelhos e cotovelos que não dobram até fechar. Cai com o empurrão do golpe
  (golpes pesados jogam mais longe), colide com o chão e as paredes, e depois de parado "dorme" (custo zero).
  Riposte e backstab tocam a animação de execução e então o corpo desaba.
- **Tranco procedural**: em vida, cada golpe faz o tronco e a cabeça cederem na direção do impacto e voltarem
  com mola, por cima da animação.

## Efeitos de combate

- **Faíscas** de metal (com gravidade e quique no chão) em bloqueios, aparos, choques de espadas e golpes na pedra.
- **Clarões** de impacto, **rastro da lâmina** durante a janela ativa do golpe, **poeira** em rolamentos, corrida,
  passos do gigante e golpes no chão, **estilhaços de osso** nos esqueletos, e **essência** subindo de quem morre.
- **Soco de zoom** (FOV) em aparos, golpes pesados e pancadas no chão.

## Câmera

Estilo Dark Souls: atrás do personagem, mais próxima (4,1 m), com FOV que abre ao correr; no lock-on ela
fica atrás de você olhando para o alvo e se afasta/sobe um pouco conforme a distância.

## Pausa

- Trocar de aba, clicar fora da janela ou apertar Esc pausa o jogo (tela "PAUSADO"); um clique (ou toque no
  celular) volta. Teclas e botões de toque são soltos ao pausar, para nada ficar "preso".

## Desempenho (celular)

- **Resolução dinâmica**: se os quadros ficam lentos, a resolução interna baixa; se sobra, sobe de volta.
- Fogo = um único `InstancedMesh` (centenas de chamas numa chamada de desenho); fagulhas = um único `Points`.
- Só 3 luzes pontuais, sempre as mesmas, que vão para os fogos mais perto da câmera (sem recompilar shaders).
- Inimigos longe dormem e somem.
- **Música sem travar**: no celular o áudio usa buffer maior, menos vozes por nota, reverberação mais curta e
  agendamento com mais folga; se o jogo engasga, as notas perdidas são puladas em vez de saírem todas juntas.
  O áudio pausa com a aba escondida. O duelista tem tema próprio (Mi menor, 118 bpm).

## GitHub Pages

O projeto é 100% estático (sem build). Em **Settings → Pages**, escolha *Deploy from a branch*,
branch `main`, pasta `/ (root)`. O arquivo `.nojekyll` evita processamento pelo Jekyll.

O site tem ícone próprio (`assets/icon.svg` + PNGs), tags de descrição e de compartilhamento (Open Graph/Twitter)
e um `manifest.webmanifest`: no celular dá para "Adicionar à tela inicial" e abrir em tela cheia.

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
| Y / 2 | empunhar com as duas mãos (+12% dano, +20% poise, golpes gastam 20% mais stamina; sem escudo nem aparar) |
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
src/Ragdoll.js    ragdoll Verlet da morte
src/Combat.js     colisão da arma, flechas, ondas de choque, sangue e resolução de golpes
src/Music.js      trilha sonora dinâmica
src/InputManager.js, CameraRig.js, UI.js, Effects.js, Audio.js
```

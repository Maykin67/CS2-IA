# Counter-Strike Web — FPS tático inspirado em CS2

FPS completo em **Next.js + Three.js + PostgreSQL (Drizzle)**, com multiplayer online autoritativo no servidor.

## Executar
```bash
npm install
npx drizzle-kit push      # cria as tabelas (profiles, matches, friendships)
npm run build && npm start   # http://localhost:3000
```
Multiplayer entre computadores: hospede o servidor em uma máquina acessível (ou túnel/porta aberta) e todos abrem `http://IP:3000`. O estado de salas fica na memória do processo Node (um único servidor), perfil/amigos/histórico ficam no Postgres.

## Controles (remapeáveis em Configurações)
WASD mover · Shift caminhar (silencioso) · Ctrl agachar · Espaço pular · Mouse mirar/atirar · Botão direito: mira/zoom (AWP, SSG, SG553, AUG), golpe forte (faca) · F inspecionar · R recarregar · B menu de compra · E plantar/desarmar (segurar) · 1-5 armas · Q última arma · Tab placar · T painel de treino · Scroll troca de arma.

## O que existe
- **Menu**: personagem 3D que entra caminhando, para, olha ao redor, respira e inspeciona a arma; CT/TR com roupas diferentes; transições; Jogar, Inventário, Equipamento (drag & drop), Loja, Perfil, Amigos, Configurações (9 abas, salvas local + banco).
- **Armas** (35): AK-47, M4A4, M4A1-S, AWP, Galil, FAMAS, SG 553, AUG, SSG 08, SCAR-20, G3SG1, MP9, MAC-10, UMP-45, P90, MP7, PP-Bizon, MP5-SD, Nova, XM1014, Sawed-Off, MAG-7, M249, Negev, Glock, USP-S, P250, Five-SeveN, Tec-9, CZ75, Desert Eagle, Dual Berettas, facas e granadas. Modelos 3D procedurais com dezenas de peças, mãos com dedos, texturas de skin em canvas, ejeção de cápsulas, clarões, fumaça, sons sintetizados por arma.
- **Recoil**: padrão por bala (AK-47, M4A4, M4A1-S, Galil, FAMAS, Deagle, Glock, USP… com keyframes manuais), recuperação, o tiro vai para `mira + padrão` enquanto a câmera mostra só 45% (como no CS). Spread por velocidade/ar/agachado. O painel de treino (T) mostra o gráfico do spray.
- **Movimento**: atrito 5.2, aceleração 5.5, ar com cap 0.76 m/s (air strafe/bhop com buffer), counter-strafe, agachar, caminhar, subir em caixas baixas.
- **Ragdoll**: esqueleto de 16 massas com restrições (Verlet), colisão com grade/paredes/caixas, impulso proporcional à arma/região/direção, impulsos acumulados, joelhos/cotovelos com limites, sono ao parar.
- **Sangue**: jato direcional + névoa, partículas com física, decalques persistentes direcionais na parede *atrás* do alvo e no chão, poças.
- **Penetração**: tiro atravessa vários corpos (AK 3, AWP 4, M4 2, pistolas 1) com perda de dano, e caixas de madeira; colete/capacete e hitgroups (cabeça ×4).
- **Mapas**: Dust II (Long A, Short/Catwalk, Mid, Mid Doors, Túneis, B Window, Sites A/B) e Mirage (Palace, Rampa, Mid, Janela, Conector, Selva, Apartamentos, B Curto, Mercado) em grade de células, low-poly.
- **Modos**: Competitivo (MR12, troca de lados, economia, loss bonus, bomba), Casual, Contra Bots, Mata-mata, Treinamento, Online.
- **Bots**: A* com suavização, visão com FOV+LOS+fumaça, audição de passos/tiros/recarga, reação por dificuldade, erro de mira que decai, controle de spray, contra-strafe, rotas por plano (A/B/split), holds com ângulo, post-plant, defuse com kit, flash/smoke/HE, compra por economia do time.
- **Inventário/skins**: 6 raridades, skins para todas as armas, facas (10), luvas, caixas com roleta animada e revelação 3D, probabilidades públicas, drops por partida, tudo cosmético.
- **Multiplayer**: salas, lobby, times, convites de amigos, sincronização ~15 Hz, servidor valida cadência/origem/velocidade, resolve disparos (hitboxes, penetração, lag compensation até 280 ms), dano, economia, rodadas, bomba, kills/ragdolls, placar.
- **Atalhos**: pointer lock, `preventDefault` em combinações de Ctrl/F-keys, `beforeunload` durante a partida, Keyboard Lock em tela cheia. O navegador **não** permite bloquear Ctrl+W/T/N e similares — para bloqueio total use `desktop/` (Electron): `cd desktop && npm i && GAME_URL=http://host:3000 npm start`.

## Limitações honestas
- Sem assets de Valve: tudo (modelos, sons, texturas, mapas) é procedural/low-poly; os mapas são interpretações simplificadas, sem desníveis.
- Rede por HTTP polling (15 Hz) — funciona por internet/proxy, mas tem mais latência que WebSocket/UDP.
- Os testes automatizados cobrem a lógica compartilhada (penetração, economia, rodadas, pathfinding nos dois mapas, ragdoll vs parede, servidor com dois clientes simulados). A parte gráfica/entrada não foi testada em um navegador com GPU neste ambiente.

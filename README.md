# Mind Rush — Desafio de Memória e Reflexos

Jogo web construído com **Node.js** (sem dependências externas) que combina memória, velocidade e reflexos. O sistema ilumina sequências aleatórias de estímulos, oculta a sequência e desafia o jogador a reproduzi-la antes que o cronômetro chegue a zero.

## Funcionalidades

- **Login simples por nome de jogador**: registro via tela `/login` (com roteamento no cliente e no servidor via `Router`) e sessão em cookie `HttpOnly` (`mind_rush_player`), com opção de trocar de jogador.
- **3 modos de dificuldade**:
  - `Normal` (4 botões — 2×2)
  - `Turbo` (6 botões — 3×2)
  - `Caos` (9 botões — 3×3)
- **Níveis progressivos**: a cada nível concluído, o tamanho da sequência aumenta e os estímulos ficam mais rápidos.
- **Sequências aleatórias**: geradas a cada rodada com `crypto.getRandomValues` (com fallback para `Math.random`).
- **Pontuação, bônus de reflexo e cronômetro**: contagem regressiva em tempo real e cálculo do tempo médio de reação em milissegundos (`ms`).
- **Ranking local com recorde por jogador**: Top 10 salvo em `data/ranking.json`. Cada jogador mantém uma única entrada no ranking, sobrescrita apenas quando supera seu próprio recorde.
- **Interface rústica e áudio**: tema em madeira/pergaminho, suporte a mouse/toque, atalhos de teclado (`1`–`9` e `Espaço` para iniciar) e efeitos sonoros gerados via Web Audio API.

## Estrutura do Projeto

```text
.
├── data/
│   └── ranking.json          # Persistência local do ranking (Top 10)
├── public/
│   ├── index.html            # Estrutura da tela de login e arena do jogo
│   ├── styles.css            # Tema rústico e estilos responsivos
│   ├── router.js             # ClientRouter (History API: /login e /jogo)
│   └── app.js                # Lógica do jogo, áudio e integração com a API
├── src/
│   ├── router.js             # Classe Router para rotas HTTP e sub-roteadores
│   ├── rankingStore.js       # Persistência e regras de recorde por jogador
│   ├── server.js             # Servidor HTTP e arquivos estáticos
│   └── routes/
│       ├── authRouter.js     # Rotas de login/sessão do jogador
│       └── rankingRouter.js  # Rotas CRUD do ranking local
├── tests/
│   ├── rankingStore.test.js
│   ├── router.test.js
│   └── server.test.js
└── package.json
```

## Pré-requisitos

- **Node.js 20+** (testado com Node.js `v24.14.1`)

Nenhuma instalação de pacotes externos é necessária.

## Como Executar

```bash
npm start
```

Por padrão, o servidor escuta em `0.0.0.0:3000` (acessível localmente em `http://localhost:3000`).

Variáveis de ambiente opcionais:

- `PORT` — porta do servidor (padrão: `3000`)
- `HOST` — endereço de bind (padrão: `0.0.0.0`)

## Como Jogar

1. Acesse `/login` (redirecionamento automático ao abrir `/`), informe seu nome e clique em **Entrar no Desafio**.
2. Escolha o modo (`Normal`, `Turbo` ou `Caos`) e clique em **Iniciar Desafio** (ou pressione `Espaço`).
3. Observe os botões se iluminarem em sequência.
4. Quando a sequência desaparecer, reproduza a ordem clicando nos botões ou usando as teclas `1`–`9` antes do cronômetro zerar.
5. Ao fim da partida, salve sua pontuação para atualizar seu recorde no ranking local.

## Endpoints da API

- `GET /api/health` — status do servidor.
- `GET /api/auth/me` — retorna `{ authenticated, player }` com base no cookie de sessão.
- `POST /api/auth/login` — recebe `{ "name": "Jogador" }` e registra o cookie de sessão.
- `POST /api/auth/logout` — limpa o cookie de sessão.
- `GET /api/ranking` — lista o Top 10 e o recorde local atual.
- `POST /api/ranking` — salva/atualiza o recorde do jogador (`{ name, score, level, avgReactionMs, mode }`).
- `DELETE /api/ranking` — limpa todas as entradas do ranking local.

## Testes

Execute a suíte de testes automatizados (`node:test`):

```bash
npm test
```

## Deploy

Para publicar em nuvem (Render, Railway, Fly.io) ou Docker:

1. Configure o comando de build como `npm test` (ou deixe vazio), o comando de inicialização como `npm start` e o health check em `/api/health`.
2. O servidor já escuta em `0.0.0.0` usando a `PORT` fornecida pela plataforma.
3. Monte um volume persistente na pasta `data/` para preservar `data/ranking.json` entre reinicializações.

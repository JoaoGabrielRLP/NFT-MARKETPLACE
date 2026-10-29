# NFT Marketplace

Frontend de um marketplace de NFTs desenvolvido por etapas, conforme o escopo em [`brain-dump/prd.md`](./brain-dump/prd.md). As imagens e referencias visuais estao em [`brain-dump/`](./brain-dump/).

## Estado do projeto

A infraestrutura da **Fase 1 — Setup e Infraestrutura Base** foi implementada. A **Fase 2 — Camada de Mocking (Rede e Dados)** esta implementada e aguarda validacao. As rotas continuam vazias intencionalmente: interface, fluxos de conta, catalogo e checkout pertencem as fases seguintes.

## Requisitos

- Node.js 20.19+ (Node.js 24 recomendado)
- npm

## Configuracao e comandos

```bash
npm install
npm run dev:mock
```

`dev:mock` carrega `.env.mock`, que ativa o MSW no navegador. Para executar o frontend sem mocks, use `npm run dev`. Para gerar um build de demonstracao com MSW habilitado e disponivel em producao, execute:

```bash
npm run build:mock
npm run preview
```

Comandos disponiveis:

| Comando | Descricao |
| --- | --- |
| `npm run dev` | Inicia o servidor Vite sem habilitar os mocks |
| `npm run dev:mock` | Inicia o servidor Vite com os mocks |
| `npm run build` | Executa verificacao TypeScript e build sem os mocks |
| `npm run build:mock` | Verifica tipos e gera build de demonstracao com mocks |
| `npm run typecheck` | Verifica os tipos TypeScript |
| `npm run lint` | Executa Oxlint |
| `npm run preview` | Serve localmente o ultimo build de producao |

O cliente Axios usa `/api` como base por padrao. `VITE_API_BASE_URL` permite configurar outra base. `VITE_ENABLE_MOCKS=true` ativa o worker; `VITE_MOCK_SCENARIO` e `VITE_MOCK_LATENCY_MS` selecionam o cenario inicial. `.env.example` serve como referencia para configuracoes locais. Nao coloque credenciais reais nessas variaveis.

## Publicacao na Vercel

O arquivo `vercel.json` configura o build de demonstracao (`npm run build:mock`), publica `dist/` e redireciona as rotas da SPA para `index.html`, permitindo abrir e atualizar diretamente paginas como `/nft/reliquia-001`. O build carrega `.env.mock`, portanto o MSW e ativado sem variaveis secretas ou backend externo.

Para publicar pelo GitHub, importe `JoaoGabrielRLP/NFT-MARKETPLACE` na Vercel, selecione a branch `main` e mantenha os comandos definidos em `vercel.json`. A cada deploy, a Vercel executa o build configurado. Alternativamente, depois de autenticar e vincular o projeto com o CLI:

```bash
npx vercel login
npx vercel link
npx vercel --prod
```

Depois que o deploy estiver pronto, valide a URL raiz e uma rota de detalhe diretamente (por exemplo, `/nft/reliquia-001`) e atualize essa rota com o navegador. Confirme tambem cadastro/login, carrinho e checkout simulado; o estado do mock fica no `localStorage` de cada navegador.

**URL publica:** pendente da primeira publicacao autenticada na Vercel.

## Fase 1 — Infraestrutura base

- **Rotas:** TanStack Router com geracao baseada em arquivos em `src/routes/`; o plugin Vite gera `src/routeTree.gen.ts`. Rotas registradas: `/`, `/nft/$nftId`, `/cart`, `/checkout`, `/login`, `/signup`, `/profile` e `/wallets`.
- **Estado remoto:** TanStack Query. Consultas permanecem frescas por 5 minutos (`staleTime`); o cache inativo usa o padrao da biblioteca (5 minutos). Consultas tentam novamente ate 2 vezes e nao sao revalidadas automaticamente ao retornar o foco a janela. Mutations nao sao repetidas automaticamente.
- **HTTP:** instancia Axios exportada de `src/lib/api.ts`, com timeout de 10 segundos e base configuravel por `VITE_API_BASE_URL`.
- **Estilos:** Tailwind CSS v4 via plugin do Vite. Tema dark com fundo marrom profundo e acento terracota, seguindo as referencias de `brain-dump/`.
- **Componentes:** `components.json`, aliases e utilitario `cn` configuram a base compativel com shadcn/ui. Componentes de interface serao adicionados nas etapas de UI.
- **Aliases:** `@/` aponta para `src/` tanto no TypeScript quanto no Vite.

## Fase 2 — API mockada

O MSW 2 intercepta os pedidos REST feitos a `/api`. O service worker gerado fica em `public/mockServiceWorker.js`. O banco simulado e persistido no `localStorage` do navegador em `nft-marketplace:mock-database:v1`; dados de usuarios, sessao, favoritos, carrinhos, pedidos e carteiras sobrevivem a refresh. O estado inicial inclui um catalogo deterministico de 12 NFTs. `POST /api/__mock/reset` limpa os dados e restaura esse catalogo.

### Contratos REST

As respostas de erro usam `{ "error": { "code": "...", "message": "...", "details": {} } }`.

| Recurso | Operacoes |
| --- | --- |
| Sessao e conta | `POST /auth/register`, `POST /auth/login`, `GET /auth/session`, `POST /auth/logout` |
| NFTs | `GET /nfts` (busca, filtros, ordenacao, paginacao), `GET /nfts/:nftId` |
| Favoritos | `GET /favorites`, `POST /favorites/:nftId`, `DELETE /favorites/:nftId` |
| Carrinho | `GET /cart`, `POST /cart/items`, `PATCH /cart/items/:nftId`, `DELETE /cart/items/:nftId` |
| Pedidos | `GET /orders`, `GET /orders/:orderId`, `POST /orders` |
| Perfil | `GET /profile`, `PATCH /profile`, `POST /profile/password` |
| Carteiras | `GET /wallets`, `POST /wallets`, `PATCH /wallets/:walletId` |

Rotas de autenticacao recebem e devolvem um token bearer ficticio. Recursos privados exigem `Authorization: Bearer <token>`. Senhas nao sao persistidas em claro; o mock armazena um hash SHA-256 para viabilizar os cenarios de login. Isso e apenas uma simulacao local, nao um mecanismo de armazenamento de senhas adequado para producao.

`GET /nfts` aceita:

| Parametro | Exemplo | Descricao |
| --- | --- | --- |
| `q` ou `search` | `?q=orbita` | Busca por nome, colecao ou descricao |
| `collection` | `?collection=Reliquias` | Filtra por colecao |
| `category` | `?category=Arte` | Filtra por categoria |
| `minPrice`, `maxPrice` | `?minPrice=0.1&maxPrice=1` | Limites inclusivos de preco em ETH |
| `available` | `?available=true` | Exclui itens esgotados |
| `sort` | `?sort=price-asc` | `newest`, `price-asc`, `price-desc`, `popular`, `name-asc` |
| `page`, `pageSize` | `?page=2&pageSize=6` | Paginacao; `pageSize` aceita 1 a 50 |

A listagem responde `{ items, page, pageSize, total, totalPages }`. Precos e totais trafegam como strings decimais; a ordenacao e os totais de pedidos usam aritmetica inteira em unidades de 10^-18 ETH.

### Cenarios de rede

Os cenarios podem ser selecionados pelas variaveis de ambiente (`normal`, `latency`, `timeout`, `offline`, `http-4xx` e `http-5xx`). O valor padrao de latencia e 250 ms em `.env.mock`. Tambem e possivel configurar o cenario sem recompilar:

```js
localStorage.setItem(
  'nft-marketplace:mock-scenario',
  JSON.stringify({ mode: 'latency', latencyMs: 1800 }),
)
```

Para inspecionar, alterar ou remover essa configuracao via HTTP, use `GET /api/__mock/scenario`, `PUT /api/__mock/scenario` e `DELETE /api/__mock/scenario`. O objeto enviado ao `PUT` deve conter `mode` e `latencyMs` (inteiro de 0 a 60000). `timeout` mantem a requisicao pendente ate que o cliente cancele/expire; `offline` simula falha de rede; `http-4xx` e `http-5xx` retornam erros HTTP reproduziveis. Um header `x-mock-scenario` pode substituir o modo em uma requisicao individual.

### Eventos Socket.IO

`socket.io-client` conecta ao caminho `/socket.io/` com transporte WebSocket. A ligacao do MSW decodifica o protocolo Socket.IO para o handler; eventos sao emitidos depois das rotas de cenario:

- `POST /api/__mock/events/nft.updated` com `{ "nftId": "macaco-001", "priceEth": "0.5", "availableSupply": 3 }` atualiza a fonte REST, incrementa a versao e emite `nft.updated`.
- `POST /api/__mock/events/order.updated` com `{ "orderId": "<id>", "status": "confirmed" }` atualiza o pedido e emite `order.updated`.

Os eventos incluem identificador estavel e `version`. O helper `createMockSocket` em `src/mocks/socket-client.ts` cria o cliente usado nos cenarios. Este transporte de mock suporta o namespace padrao e eventos de texto; nao simula acknowledgements Socket.IO, anexos binarios, namespaces personalizados nem rooms. A ligacao e apenas para desenvolvimento e demonstracao local, nao substitui um servidor Socket.IO de producao.

## Proximas fases

Depois da validacao explicita da etapa atual, o PRD define layout e autenticacao, catalogo, carrinho e tempo real, checkout, testes E2E e auditoria Lighthouse. O layout das telas deve seguir as referencias em `brain-dump/`; nenhuma tela de produto foi implementada nesta etapa.

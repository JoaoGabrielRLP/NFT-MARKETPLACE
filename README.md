# NFT Marketplace

Frontend de um marketplace de NFTs desenvolvido por etapas, conforme o escopo em [`brain-dump/prd.md`](./brain-dump/prd.md). As imagens e referencias visuais estao em [`brain-dump/`](./brain-dump/).

## Estado do projeto

As Fases 1 a 6 do produto estao implementadas, e a cobertura E2E foi executada em Chromium desktop e mobile. As Etapas 1 a 4 do `brain-dump/prd2.md` foram concluidas. A Etapa 5 esta preparada para a Vercel, mas a publicacao e a validacao da URL publica ainda estao pendentes; a CLI deste ambiente nao esta autenticada. A Etapa 6 foi concluida com a atualizacao deste README para refletir resultados verificados. A Fase 7 de qualidade permanece em andamento: a auditoria Lighthouse encontrou metas de Performance nao atingidas na tela de detalhe.

## Requisitos

- Node.js 20.19+ (Node.js 24 recomendado)
- npm

## Configuracao e comandos

```bash
npm install
npm run dev
```

O comando `dev` inicia o app em modo mock para que cadastro, login, catalogo, carrinho e checkout funcionem sem um backend externo. `dev:mock` e equivalente. Para apontar o frontend a uma API real configurada em `VITE_API_BASE_URL`, use `npm run dev:api`. Para gerar um build de demonstracao com MSW habilitado e disponivel em producao, execute:

```bash
npm run build:mock
npm run preview
```

Para executar os testes E2E de forma reproduzivel, instale o Chromium uma vez e rode a suite sequencialmente:

```bash
npx playwright install chromium
npm run test:e2e -- --workers=1
```

O Playwright inicia automaticamente uma instancia do app mockado em `127.0.0.1:4175`. A execucao sequencial passou nos 32 casos (16 cenarios em Chromium desktop e mobile). Uma execucao paralela padrao apresentou falhas intermitentes em um cenario HTTP, na conexao Socket.IO e em uma baseline visual mobile; a repeticao sequencial passou integralmente. Para abrir a interface interativa dos testes, use `npm run test:e2e:ui`.

Para gerar uma auditoria Lighthouse, primeiro gere e sirva o build mockado em um terminal:

```bash
npm run build:mock
npm run preview -- --host 127.0.0.1 --port 4175 --strictPort
```

Em outro terminal, execute a auditoria desktop ou mobile:

```bash
npm run lighthouse:desktop
npm run lighthouse:mobile
```

Os relatorios HTML sao gravados em `artifacts/lighthouse/` e nao sao versionados. O objetivo da auditoria e acompanhar a pontuacao Performance acima de 90 e os indicadores LCP, CLS e TBT; resultados dependem do navegador, hardware, rede e build utilizado e devem ser avaliados no proprio relatorio.

Comandos disponiveis:

| Comando | Descricao |
| --- | --- |
| `npm run dev` | Inicia o servidor Vite com os mocks MSW habilitados |
| `npm run dev:mock` | Inicia o servidor Vite com os mocks |
| `npm run dev:api` | Inicia o servidor Vite sem mocks para usar uma API externa |
| `npm run build` | Executa verificacao TypeScript e build sem os mocks |
| `npm run build:mock` | Verifica tipos e gera build de demonstracao com mocks |
| `npm run typecheck` | Verifica os tipos TypeScript |
| `npm run lint` | Executa Oxlint |
| `npm run preview` | Serve localmente o ultimo build de producao |
| `npm run test:e2e` | Executa os fluxos E2E Playwright com MSW |
| `npm run test:e2e:ui` | Abre a interface interativa do Playwright |
| `npm run lighthouse:desktop` | Gera relatorio Lighthouse de Performance desktop |
| `npm run lighthouse:mobile` | Gera relatorio Lighthouse de Performance mobile |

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
- **Componentes:** `components.json`, aliases e utilitario `cn` configuram a base compativel com shadcn/ui. A interface compartilhada inclui header, navegacao responsiva, drawer mobile, skip link e rodape.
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
| Pedidos | `GET /orders`, `GET /orders/:orderId`, `GET /orders/by-idempotency/:key`, `POST /orders` |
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

**Validacao Socket.IO:** a conexao e os eventos `nft.updated` e `order.updated` foram exercitados no navegador com o `socket.io-client` e o MSW. O cliente Socket.IO e carregado depois da inicializacao do interceptor WebSocket do MSW para que use o construtor de WebSocket interceptado.

## Fase 5 — Carrinho e tempo real

- **Carrinho:** `/cart` permite adicionar, ajustar e remover itens; os dados sao persistidos pelo mock. O login/cadastro mescla o carrinho visitante na conta.
- **Cotacao:** `POST /cart/quote` retorna itens e totais como strings decimais. Os calculos usam `BigInt` em wei; a taxa de rede simulada e `0.005 ETH`. Cupons mockados: `ARTE10` (10%), `FUTURO15` (15%) e `EXPIRADO` (erro de cupom expirado); codigos desconhecidos retornam cupom invalido.
- **Tempo real:** o cliente recebe `nft.updated` e `order.updated`; as atualizacoes versionadas sincronizam o cache do catalogo, carrinho e recibo. O polling continua como contingencia para atualizacoes de pedido. A conexao e os dois eventos foram validados com `socket.io-client` e MSW.

## Fase 3 — Layout, acessibilidade e autenticacao

- **Layout responsivo:** o layout compartilhado apresenta navegacao principal, carrinho e acesso a conta. Em telas menores, a navegacao fica em um drawer modal; a pagina inclui link para pular ao conteudo principal.
- **Cadastro e login:** os formularios usam React Hook Form e Zod e enviam os dados para `POST /auth/register` e `POST /auth/login`. A sessao bearer e persistida no navegador; senhas nao sao armazenadas pelo frontend.
- **Perfil:** `/profile` permite atualizar nome de exibicao, descricao, avatar por URL ou imagem de ate 1 MB e senha. O e-mail fica somente para leitura nesta etapa.
- **Carteiras:** `/wallets` permite cadastrar e editar enderecos publicos, selecionar a rede e definir a carteira principal. Nenhuma conexao Web3 e feita; nunca informe uma chave privada.
- **Rotas protegidas:** perfil, carteiras e checkout validam a sessao antes de exibir o conteudo. Ao tentar abrir uma rota protegida sem sessao, a pessoa e enviada ao login e retorna ao destino pretendido depois de autenticar. Uma resposta 401 invalida a sessao local.
- **Acessibilidade:** os dialogs de login/cadastro e o drawer mobile usam Radix Dialog para gerenciamento modal e contencao/restauracao do foco, incluindo fechamento por teclado.

## Fase 4 — Catalogo e descoberta

- **Catalogo:** a pagina inicial consulta `GET /nfts` e exibe obras em cards responsivos, com skeleton durante o carregamento, estado vazio, erro recuperavel e paginacao.
- **Busca e filtros:** termo, colecao, categoria, faixa de preco em ETH, disponibilidade, ordenacao e pagina estao refletidos nos search params da URL. A lista de colecoes/categorias vem do endpoint, sem duplicar dados do mock na interface.
- **Favoritos:** pessoas autenticadas podem salvar/remover obras. O estado atualiza de forma otimista pelo TanStack Query e reverte em caso de falha; visitantes sao direcionados ao login e retornam ao catalogo.
- **Detalhes:** `/nft/$nftId` pode ser aberto diretamente, carrega os dados do endpoint e diferencia obra inexistente de falha de rede. Tambem apresenta outras obras da colecao.

## Fase 6 — Checkout e confirmacao

- **Pagamento simulado:** `/checkout` exige sessao, dados do colecionador, carteira previamente cadastrada e sua rede. Nenhuma conexao Web3 e feita; chaves privadas nunca sao solicitadas.
- **Revalidacao:** antes de criar pedido, a tela consulta uma cotacao REST atual. Alteracoes de preco/estoque bloqueiam o envio ate que os novos valores sejam revisados; o endpoint de pedido tambem compara o snapshot recebido com a cotacao atual para fechar a janela entre validacao e criacao.
- **Idempotencia:** `POST /orders` exige `Idempotency-Key`. O navegador persiste a tentativa e sua carga antes do envio; reenvios reutilizam a mesma chave e carga, e `GET /orders/by-idempotency/:key` recupera o pedido apos refresh ou resposta perdida.
- **Recibo:** pedidos ficam pendentes ate receber `order.updated`. A pagina consulta o status periodicamente como contingencia se a conexao Socket.IO nao estiver disponivel. O evento atualiza o recibo em tempo real; a confirmacao limpa o carrinho e a rejeicao preserva os itens.
- **Validacao:** os testes E2E confirmam a entrega de `nft.updated` e `order.updated` pelo cliente Socket.IO, alem da atualizacao do catalogo e do recibo. Cotacao alterada, recuperacao de tentativa apos refresh e confirmacao/rejeicao via API mock tambem foram verificadas no navegador.

As telas continuam seguindo as referencias visuais em `brain-dump/`.

## Fase 7 — Qualidade e testes E2E (em andamento)

- **Playwright:** a suite em `tests/e2e/` contem 16 cenarios, executados em Chromium desktop e mobile. A execucao serial validada passou em 32/32 testes e cobre conta/sessao, favoritos, perfil e carteiras, cupons, falhas e recuperacao, filtros e historico, carrinho, checkout, idempotencia, Socket.IO, acesso direto e refresh de rota e baselines visuais. A execucao paralela realizada apresentou tres falhas; a repeticao serial passou integralmente. Use `npm run test:e2e -- --workers=1` para reproduzir o resultado aprovado.
- **Auditoria Lighthouse:** a matriz completa executa tres vezes cada combinacao de pagina e perfil e registra medianas de Performance, Accessibility, Best Practices, SEO, LCP, CLS e TBT. Para reproduzir, rode `npm run build:mock`, sirva o build em `127.0.0.1:4176` com `npm run preview -- --host 127.0.0.1 --port 4176 --strictPort` e execute `node scripts/lighthouse-audit.mjs`. Os relatorios finais estao em [`brain-dump/lighthouse-reports/`](./brain-dump/lighthouse-reports/).
- **Resultados Lighthouse (medianas):**

  | Pagina | Perfil | Performance | Accessibility | Best Practices | SEO | LCP | CLS | TBT |
  | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
  | Inicio | Desktop | 99 | 96 | 100 | 92 | 0.85 s | 0.000 | 0 ms |
  | Detalhe NFT | Desktop | 80 | 95 | 100 | 92 | 0.86 s | 0.418 | 0 ms |
  | Inicio | Mobile | 100 | 96 | 100 | 92 | 0.76 s | 0.002 | 16 ms |
  | Detalhe NFT | Mobile | 64 | 95 | 100 | 92 | 3.89 s | 0.774 | 37 ms |

- **Pendencias verificadas:** Performance da pagina de detalhe ficou abaixo da meta 90 em desktop e mobile. O Lighthouse reportou CLS elevado no layout do detalhe e contraste 4,45:1 para `.nft-price-label`, abaixo do minimo 4,5:1. Os diagnosticos e os quatro relatorios HTML estao no [relatorio detalhado](./brain-dump/lighthouse-reports/audit-report.md).
- **Publicacao:** a configuracao e as instrucoes da Vercel estao preparadas, mas ainda nao ha URL publica: a conta nao esta autenticada neste ambiente. Acesso direto e refresh foram validados localmente no build de producao; a validacao hospedada continua pendente.

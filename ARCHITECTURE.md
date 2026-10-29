# Arquitetura do NFT Marketplace

Este documento descreve a arquitetura implementada no frontend e no backend simulado. O projeto é uma SPA React: as rotas e telas consomem a API HTTP, enquanto o MSW intercepta as chamadas no modo de demonstração e mantém os dados de exemplo no navegador.

## Visão geral

```mermaid
flowchart LR
  Browser[Browser]
  UI[React pages and features]
  Router[TanStack Router]
  Query[TanStack Query cache]
  Axios[Axios API client]
  MSW[MSW service worker]
  REST[REST handlers]
  DB[Mock database in localStorage]
  SocketClient[socket.io-client]
  SocketBinding[MSW Socket.IO binding]

  Browser --> UI
  UI --> Router
  UI --> Query
  Query --> Axios
  Axios --> MSW
  MSW --> REST
  REST --> DB
  UI --> SocketClient
  SocketClient --> MSW
  MSW --> SocketBinding
  REST --> SocketBinding
```

### Responsabilidades

| Camada | Responsabilidade |
| --- | --- |
| `src/routes/` | Declarar rotas, validar search params e proteger fluxos autenticados. |
| `src/features/` | Compor telas e interações de catálogo, conta, carrinho e checkout. |
| `src/components/` | Fornecer componentes compartilhados, incluindo sincronização Socket.IO. |
| `src/lib/api.ts` | Configurar Axios, anexar o bearer token e reagir a respostas 401. |
| `src/lib/queryClient.ts` | Definir política compartilhada do TanStack Query. |
| `src/contexts/auth-context.tsx` e `src/lib/session.ts` | Recuperar e administrar a sessão no navegador. |
| `src/mocks/` | Implementar contratos simulados, persistência, cenários e transporte de eventos. |

O ponto de entrada (`src/main.tsx`) inicia o worker do MSW antes de renderizar o React quando `VITE_ENABLE_MOCKS=true`. A árvore de providers em `src/providers.tsx` combina TanStack Query, autenticação, sincronização em tempo real e TanStack Router.

## Rotas

TanStack Router usa geração baseada em arquivos em `src/routes/`; `src/routeTree.gen.ts` é gerado pelo plugin do Vite.

| Rota | Acesso | Função |
| --- | --- | --- |
| `/` | Público | Catálogo, busca, filtros, ordenação e paginação via search params. |
| `/nft/$nftId` | Público | Detalhe e obras relacionadas. |
| `/cart` | Público | Visualização e edição do carrinho, cotação e cupom. |
| `/checkout` | Autenticado | Revisão da cotação e criação/recuperação de pedido. |
| `/login` e `/signup` | Público | Autenticação; preservam o destino de retorno validado na URL. |
| `/profile` e `/wallets` | Autenticado | Dados da conta e carteiras simuladas. |

As rotas privadas usam `beforeLoad` e `requireAuthentication`. Sem uma sessão válida, a navegação redireciona ao login e mantém o destino solicitado para retorno após autenticação.

## Contratos REST

O cliente Axios usa `VITE_API_BASE_URL` ou `/api` como base, timeout de 10 segundos e `Accept`/`Content-Type` JSON. O interceptor de requisição envia `Authorization: Bearer <token>` quando existe sessão local. O interceptor de resposta limpa a sessão e notifica a aplicação quando uma chamada autenticada retorna 401.

Os handlers de demonstração estão em `src/mocks/handlers.ts`. Erros seguem o formato `{ "error": { "code": "...", "message": "...", "details": {} } }`.

| Recurso | Operações simuladas |
| --- | --- |
| Sessão | `POST /auth/register`, `POST /auth/login`, `GET /auth/session`, `POST /auth/logout` |
| NFTs | `GET /nfts` (busca, filtros, ordenação e paginação), `GET /nfts/:nftId` |
| Favoritos | `GET /favorites`, `POST /favorites/:nftId`, `DELETE /favorites/:nftId` |
| Carrinho e cotação | `GET /cart`, `POST /cart/items`, `PATCH /cart/items/:nftId`, `DELETE /cart/items/:nftId`, `POST /cart/quote` |
| Perfil | `GET /profile`, `PATCH /profile`, `POST /profile/password` |
| Carteiras | `GET /wallets`, `POST /wallets`, `PATCH /wallets/:walletId` |
| Pedidos | `GET /orders`, `GET /orders/:orderId`, `GET /orders/by-idempotency/:key`, `POST /orders` |

Os contratos TypeScript compartilhados estão em `src/mocks/contracts.ts`. Preços, taxas, descontos e totais trafegam como strings decimais em ETH; o cálculo de valores usa unidades inteiras de wei para evitar erros de ponto flutuante. Quantidades e versões são inteiros.

## Sessão e isolamento de dados

`src/lib/session.ts` persiste o token fictício e o perfil no `localStorage` sob `nft-marketplace:auth-session:v1`. No início da aplicação, `AuthProvider` recupera a sessão e confirma sua validade com `GET /auth/session`. Login e cadastro limpam o cache anterior antes de aceitar a nova identidade; logout limpa sessão e cache mesmo se a chamada remota falhar. Uma resposta 401 numa requisição autenticada invalida o estado local.

O evento `auth:changed` sincroniza o estado na mesma aba; o evento nativo `storage` observa alterações da sessão em outras abas. Ao trocar de usuário ou encerrar a sessão, `queryClient.clear()` remove os dados em cache para evitar a exposição acidental de informações privadas da identidade anterior.

No modo mock, o token e os dados simulados não são credenciais de produção. A senha não é salva pelo frontend; o banco de demonstração guarda um hash SHA-256, explicitamente inadequado como mecanismo de armazenamento de senhas de um serviço real.

## Carrinho, cotação e pedidos

O carrinho do mock é mantido por identidade (`guest` ou usuário autenticado). Ao autenticar, os itens de visitante são mesclados ao carrinho da conta. O banco simulado completo — catálogo, contas, sessão, favoritos, carrinhos, pedidos, idempotência e carteiras — é salvo no `localStorage` sob `nft-marketplace:mock-database:v1`.

`POST /cart/quote` é a fonte de verdade para subtotal, desconto, taxa de rede, total, cupom, disponibilidade e permissão para checkout. A interface consulta a cotação novamente antes de enviar o pedido; o handler compara a cotação recebida com a atual para detectar mudanças entre a revisão e a criação.

`POST /orders` exige o header `Idempotency-Key`. O cliente persiste a chave e o payload da tentativa para reenvio consistente; `GET /orders/by-idempotency/:key` recupera o pedido após refresh ou resposta perdida. Reutilizar a chave com conteúdo diferente é conflito. Um pedido começa pendente; confirmação remove do carrinho os itens comprados, enquanto recusa preserva os itens.

## Cache e sincronização REST

O `QueryClient` compartilhado (`src/lib/queryClient.ts`) configura:

- `staleTime` de 5 minutos;
- até 2 novas tentativas para queries;
- sem revalidação automática ao voltar o foco à janela;
- nenhuma repetição automática de mutations.

As chaves de query incluem o recurso e, para dados privados, a identidade do usuário. Listagens de NFTs também incluem os search params. Após mutations, as telas invalidam as queries afetadas para reconciliar o cache com a API. Favoritos usam atualização otimista com rollback se a mutation falhar.

## Tempo real e reconciliação

`src/components/nft-realtime-sync.tsx` cria o cliente através de `src/mocks/socket-client.ts`. A conexão usa `socket.io-client`, o caminho `/socket.io/` e somente WebSocket. A assinatura é reconfigurada quando a identidade muda e todos os listeners são removidos no cleanup do componente.

| Evento | Payload tipado | Reconciliação do cliente |
| --- | --- | --- |
| `nft.updated` | `{ nftId, priceEth, availableSupply, version }` | Atualiza cópias do NFT no cache de catálogo e carrinho, invalida listagens e cotações e notifica a interface. |
| `order.updated` | `{ orderId, status, version }` | Atualiza o pedido em cache, invalida a recuperação do pedido e, quando confirmado, invalida carrinho e cotação do usuário atual. |

O cliente valida os payloads e compara `version` com os dados em cache e com a última versão de evento vista. Eventos inválidos são registrados; duplicatas e versões antigas são ignoradas para não regredir o estado. Ao conectar ou reconectar, o cliente invalida listagens, carrinho e cotação e usa REST para reconciliar o estado atual.

No fluxo de compra, mudanças de preço ou disponibilidade invalidam a cotação. O checkout exige que a pessoa revise a cotação atualizada antes do envio. Para pedidos pendentes, a tela recupera o recurso pela API e mantém polling como contingência quando a atualização Socket.IO não chega; a chave de idempotência impede iniciar uma compra duplicada durante a recuperação.

### Transporte de eventos no mock

O MSW registra um handler WebSocket e `@mswjs/socket.io-binding` adapta a conexão ao protocolo usado pelo `socket.io-client`. As rotas de teste `POST /api/__mock/events/nft.updated` e `POST /api/__mock/events/order.updated` alteram primeiro os dados persistidos e então transmitem o evento, para que a leitura REST posterior veja o mesmo estado.

Essa integração local suporta o namespace padrão e eventos de texto. Não simula acknowledgements Socket.IO, anexos binários, namespaces personalizados ou rooms. Ela demonstra o contrato no navegador; não substitui um servidor Socket.IO de produção.

## Cenários e reset do mock

O mock é ativado por `VITE_ENABLE_MOCKS=true`; `npm run dev` e `npm run build:mock` selecionam o modo de demonstração configurado pelo projeto. `VITE_MOCK_SCENARIO` e `VITE_MOCK_LATENCY_MS` definem o cenário inicial. Os modos documentados são `normal`, `latency`, `timeout`, `offline`, `http-4xx` e `http-5xx`; também podem ser configurados por `localStorage` ou pelos endpoints `/api/__mock/scenario`.

`POST /api/__mock/reset` restaura o banco seed, incluindo o catálogo determinístico de 12 NFTs, e limpa as contas e os demais dados criados durante o teste. A configuração de cenário é independente do banco.

## Limitações conhecidas e fronteira de produção

- Não há backend persistente ou integração externa: API, autenticação, carteiras, pedidos e pagamentos são simulações locais no navegador.
- Tokens e hashes de senha do mock não oferecem segurança real; não use dados pessoais ou credenciais reais.
- O banco seed começa sem contas de usuário; cenários com múltiplas identidades precisam criar as contas antes da execução.
- Não há conexão com blockchain, carteira Web3 ou gateway de pagamento. Os endereços, redes e resultados de pagamento são dados simulados.
- O transporte Socket.IO descrito acima é provido pelo binding do MSW e tem as limitações de protocolo listadas na seção correspondente.
- O banco de demonstração usa `localStorage`: o estado é local ao perfil do navegador e não representa persistência compartilhada entre usuários ou dispositivos.
- A auditoria Lighthouse da Etapa 3 encontrou Performance abaixo da meta na tela de detalhe e CLS elevado. Os valores e diagnósticos estão registrados em [`brain-dump/lighthouse-reports/audit-report.md`](./brain-dump/lighthouse-reports/audit-report.md); este documento não declara essas metas como atingidas.

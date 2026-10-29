# NFT Marketplace

Marketplace de NFTs simulado, desenvolvido em React e TypeScript. O projeto implementa descoberta de obras, conta do colecionador, favoritos, carrinho, cotação e checkout com pedidos simulados. A interface funciona sem backend externo: o MSW intercepta a API e mantém os dados de demonstração no navegador.

> **Estado atual:** as funcionalidades principais e as Etapas 1–4 e 6 do [PRD complementar](./brain-dump/prd2.md) estão implementadas. A Etapa 5 está preparada para a Vercel, mas a aplicação ainda não foi publicada: **não há URL pública disponível**. A auditoria Lighthouse também identificou metas de desempenho pendentes na página de detalhe.

## Funcionalidades

- Catálogo responsivo com busca, filtros combináveis, ordenação e paginação refletidos na URL.
- Detalhes de NFT, favoritos, carrinho persistente e cupons simulados.
- Cadastro, login, sessão recuperável, perfil e carteiras fictícias.
- Checkout e pedidos com cotação REST, revalidação, idempotência e recuperação após refresh.
- Atualizações `nft.updated` e `order.updated` via `socket.io-client` e integração Socket.IO do MSW.
- Cenários de latência e falha para testar estados de carregamento, erro e recuperação.

Não há conexão real com blockchain, carteira Web3 ou gateway de pagamento. Não use credenciais ou dados pessoais reais na demonstração.

## Requisitos

- Node.js 20.19 ou superior (Node.js 24 recomendado).
- npm.

## Começar

```bash
npm install
npm run dev
```

Abra o endereço mostrado pelo Vite. O comando inicia a aplicação em modo mock. Para usar uma API externa em vez do MSW, configure `VITE_API_BASE_URL` e execute `npm run dev:api`.

Para experimentar os fluxos como usuário:

1. Crie uma conta pela tela **Criar conta**; o banco de demonstração começa sem usuários.
2. Explore o catálogo e abra uma obra.
3. Adicione a obra ao carrinho. Para testar o checkout, autentique-se e cadastre uma carteira fictícia em **Carteiras**.
4. No carrinho, experimente os cupons `ARTE10`, `FUTURO15` e `EXPIRADO`; códigos desconhecidos também são rejeitados.
5. Continue para o checkout e envie o pedido. O estado do catálogo, da sessão e dos pedidos fica no `localStorage` do navegador.

## Comandos

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Inicia o Vite em modo mock. |
| `npm run dev:mock` | Alias explícito para desenvolvimento com MSW. |
| `npm run dev:api` | Inicia o Vite sem o modo mock. |
| `npm run build` | Verifica TypeScript e cria o build sem mocks. |
| `npm run build:mock` | Verifica TypeScript e cria o build de demonstração com MSW. |
| `npm run preview` | Serve localmente o build mais recente. |
| `npm run typecheck` | Verifica os tipos da aplicação e dos testes E2E. |
| `npm run lint` | Executa Oxlint. |
| `npm run test:e2e -- --workers=1` | Executa sequencialmente os testes Playwright. |
| `npm run test:e2e:ui` | Abre a interface interativa do Playwright. |

O Playwright testa Chromium desktop e mobile e inicia automaticamente o servidor local em `127.0.0.1:4175`. Instale o navegador uma vez antes do primeiro teste:

```bash
npx playwright install chromium
npm run test:e2e -- --workers=1
```

A suíte contém 16 cenários e, na última execução serial registrada, passou em **32/32 testes** (cada cenário nos dois perfis). Uma execução paralela anterior apresentou falhas intermitentes; por isso, o comando sequencial é o resultado reproduzível documentado.

## Mock, cenários e reset

O MSW é habilitado em `npm run dev` e no build `npm run build:mock`. Os valores padrão estão em `.env.mock`:

```dotenv
VITE_ENABLE_MOCKS=true
VITE_MOCK_SCENARIO=normal
VITE_MOCK_LATENCY_MS=250
VITE_API_BASE_URL=/api
```

Os cenários disponíveis são `normal`, `latency`, `timeout`, `offline`, `http-4xx` e `http-5xx`. Para mudar o cenário no navegador sem recompilar, execute no console:

```js
localStorage.setItem(
  'nft-marketplace:mock-scenario',
  JSON.stringify({ mode: 'latency', latencyMs: 1800 }),
)
location.reload()
```

Para restaurar os dados seed (catálogo de 12 NFTs e sem contas criadas), envie:

```js
await fetch('/api/__mock/reset', { method: 'POST' })
```

O reset remove os usuários e dados de demonstração persistidos. As configurações de cenário são independentes do banco.

## Auditoria Lighthouse

A auditoria completa versionada executa três medições para cada combinação de página e perfil (12 medições), incluindo Performance, Accessibility, Best Practices, SEO, LCP, CLS e TBT. Os relatórios, medianas e diagnósticos estão em [`brain-dump/lighthouse-reports/`](./brain-dump/lighthouse-reports/).

Para reproduzir, gere e sirva o build em um terminal:

```bash
npm run build:mock
npm run preview -- --host 127.0.0.1 --port 4176 --strictPort
```

Em outro terminal:

```bash
node scripts/lighthouse-audit.mjs
```

Resultados registrados (medianas):

| Página | Perfil | Performance | Accessibility | Best Practices | SEO | LCP | CLS | TBT |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Início | Desktop | 99 | 96 | 100 | 92 | 0,85 s | 0,000 | 0 ms |
| Detalhe NFT | Desktop | 80 | 95 | 100 | 92 | 0,86 s | 0,418 | 0 ms |
| Início | Mobile | 100 | 96 | 100 | 92 | 0,76 s | 0,002 | 16 ms |
| Detalhe NFT | Mobile | 64 | 95 | 100 | 92 | 3,89 s | 0,774 | 37 ms |

A meta de Performance (90) não foi atingida na página de detalhe em desktop ou mobile. O relatório também aponta CLS elevado no detalhe e contraste 4,45:1 para `.nft-price-label` (abaixo do mínimo 4,5:1). Consulte o [relatório de auditoria](./brain-dump/lighthouse-reports/audit-report.md) para detalhes, causas e relatórios HTML por perfil.

Os scripts `npm run lighthouse:desktop` e `npm run lighthouse:mobile` também estão disponíveis para auditorias pontuais de Performance no endereço `127.0.0.1:4175`; eles não substituem a matriz completa acima.

## Publicação na Vercel

O [vercel.json](./vercel.json) configura `npm run build:mock`, publica `dist/` e encaminha rotas da SPA para `index.html`, permitindo acesso direto e refresh de páginas internas. O build de demonstração usa `.env.mock`; não requer segredos nem backend.

### Pelo painel

1. Envie ao GitHub os commits que devem ser publicados.
2. Entre na Vercel com a conta GitHub e importe `JoaoGabrielRLP/NFT-MARKETPLACE`.
3. Selecione a branch `main`, mantenha a raiz do projeto como diretório e os comandos definidos em `vercel.json`.
4. Inicie o deploy e aguarde o build terminar.
5. Teste a página inicial e `/nft/reliquia-001` tanto com acesso direto quanto após atualizar o navegador; depois valide cadastro, carrinho e checkout.

### Pelo CLI

```bash
npx vercel login
npx vercel link
npx vercel --prod
```

O acesso direto e o refresh foram validados localmente no build de produção, mas ainda não foram verificados em uma hospedagem Vercel.

**URL pública:** pendente da primeira publicação.

## Arquitetura e referências

- [Documentação de arquitetura](./ARCHITECTURE.md): camadas, rotas, contratos REST, sessão, carrinho, cache, Socket.IO e limitações.
- [PRD original](./brain-dump/prd.md) e [PRD complementar](./brain-dump/prd2.md).
- [Referências visuais e materiais](./brain-dump/).

### Limitações da demonstração

- API, autenticação, perfil, carteiras, pedidos e pagamentos são simulados no navegador; os dados ficam no `localStorage` e não são compartilhados entre dispositivos.
- Tokens e hashes de senha do mock não oferecem segurança de produção.
- O transporte Socket.IO via MSW é voltado à demonstração e não simula acknowledgements, anexos binários, namespaces personalizados ou rooms.
- A publicação Vercel e sua validação hospedada continuam pendentes.

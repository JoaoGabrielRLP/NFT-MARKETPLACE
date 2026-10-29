# NFT Marketplace

Frontend de um marketplace de NFTs desenvolvido por etapas, conforme o escopo em [`brain-dump/prd.md`](./brain-dump/prd.md). As imagens e referências visuais estão em [`brain-dump/`](./brain-dump/).

## Estado do projeto

A infraestrutura da **Fase 1 — Setup e Infraestrutura Base** está implementada e aguarda validação. Esta etapa prepara o build, os aliases, o tema dark terroso e as integrações iniciais de roteamento e dados. As telas ainda são rotas vazias: catálogo, autenticação, carrinho, checkout, mocks e fluxos de negócio não fazem parte desta etapa.

## Requisitos

- Node.js 20.19+ (Node.js 24 recomendado)
- npm

## Configuração e comandos

```bash
npm install
npm run dev
```

Comandos disponíveis:

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Inicia o servidor de desenvolvimento Vite |
| `npm run build` | Executa verificação TypeScript e build de produção |
| `npm run typecheck` | Verifica os tipos TypeScript |
| `npm run lint` | Executa Oxlint |
| `npm run preview` | Serve localmente o build de produção |

O cliente Axios usa `/api` como base por padrão. Para apontá-lo a outra origem, defina `VITE_API_BASE_URL` no ambiente antes de iniciar o Vite.

## Infraestrutura da Fase 1

- **Rotas:** TanStack Router com geração baseada em arquivos em `src/routes/`; o plugin Vite gera `src/routeTree.gen.ts`. Rotas registradas: `/`, `/nft/$nftId`, `/cart`, `/checkout`, `/login`, `/signup`, `/profile` e `/wallets`.
- **Estado remoto:** TanStack Query. Consultas permanecem frescas por 5 minutos (`staleTime`); o cache inativo usa o padrão da biblioteca (5 minutos). Consultas tentam novamente até 2 vezes e não são revalidadas automaticamente ao retornar o foco à janela. Mutations não são repetidas automaticamente.
- **HTTP:** instância Axios exportada de `src/lib/api.ts`, com timeout de 10 segundos e base configurável por `VITE_API_BASE_URL`.
- **Estilos:** Tailwind CSS v4 via plugin do Vite. O tema base é dark, com fundo marrom profundo e acento terracota, seguindo as referências em `brain-dump/`.
- **Componentes:** `components.json`, aliases e utilitário `cn` configuram a base compatível com shadcn/ui. Componentes de interface serão adicionados nas etapas de UI.
- **Aliases:** `@/` aponta para `src/` tanto no TypeScript quanto no Vite.

## Próximas fases

O PRD define as fases seguintes para mocking e dados, layout e autenticação, catálogo, carrinho e tempo real, checkout, testes E2E e auditoria. Elas devem ser iniciadas somente após validação explícita da etapa atual.

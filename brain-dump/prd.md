> Atue como uma Engenheira de Software Frontend Sênior especializada em React, TypeScript e arquitetura de aplicações escaláveis.
> Eu tenho um desafio técnico para construir um **Marketplace de NFTs**. O projeto será avaliado por fidelidade visual (Figma não fornecido aqui, mas usaremos um tema dark com tons terrosos), qualidade de interações, integração com APIs, gerenciamento de estado assíncrono, tempo real (WebSocket), acessibilidade e performance.
> **Stack Obrigatória:**
> * React + TypeScript (via Vite)
> * Roteamento: TanStack Router
> * Estado remoto e cache: TanStack Query
> * Cliente HTTP: Axios
> * Estilização: Tailwind CSS + shadcn/ui
> * Mocking: MSW (REST) e @mswjs/socket.io-binding (WebSockets)
> * Testes: Playwright
> * Auditoria: Lighthouse
> 
> 
> Como o projeto é complexo, vamos construí-lo em **etapas estritas**. Eu lhe passarei as tarefas de cada fase. **Não avance para a próxima fase nem gere código das fases futuras até que eu diga que a fase atual foi concluída e validada.** Para cada tarefa, forneça o código completo e as instruções de configuração.
> Aqui está o PRD (Product Requirements Document) com as fases do nosso projeto. Leia e confirme o entendimento respondendo apenas: "Entendido. Podemos começar a Fase 1 quando você estiver pronto."
> ---
> 
> 
> ### Fase 1: Setup e Infraestrutura Base
> 
> 
> **Objetivo:** Configurar o esqueleto do projeto e as ferramentas principais.
> * **Task 1.1:** Inicializar o projeto com Vite (React + TS) e configurar caminhos absolutos (`@/`).
> * **Task 1.2:** Instalar e configurar Tailwind CSS e `shadcn/ui` (tema dark por padrão, customizando variáveis CSS para tons terrosos escuros).
> * **Task 1.3:** Configurar a estrutura básica do TanStack Router (geração de rotas baseada em arquivos) criando as rotas vazias para: Início, Detalhe do NFT, Carrinho, Checkout, Login, Cadastro, Perfil e Carteiras.
> * **Task 1.4:** Configurar a instância do Axios (`/api`) e o TanStack Query (`QueryClient`) documentando a política de cache (ex: staleTime de 5 min) e envelopar a aplicação nos Providers.
> 
> 
> ### Fase 2: Camada de Mocking (Rede e Dados)
> 
> 
> **Objetivo:** Criar a simulação determinística de backend exigida pelo desafio. Componentes não devem ter dados fixos.
> * **Task 2.1:** Configurar o MSW para interceptar chamadas REST do Axios.
> * **Task 2.2:** Criar os contratos mockados com persistência local (para sobreviver a refresh) para: Autenticação/Sessão, NFTs (catálogo completo e detalhes), Favoritos, Carrinho, Pedidos, Perfil e Carteiras.
> * **Task 2.3:** Implementar suporte no MSW para paginação, ordenação e filtros na rota de NFTs.
> * **Task 2.4:** Configurar simulação de eventos via `@mswjs/socket.io-binding` para os eventos `nft.updated` e `order.updated`.
> * **Task 2.5:** Criar um painel de dev (ou variáveis) para simular cenários de falha (latência, timeout, erro 4xx/5xx).
> 
> 
> ### Fase 3: Layout Base, Acessibilidade e Autenticação
> 
> 
> **Objetivo:** Criar a casca visual da aplicação e o fluxo de usuários.
> * **Task 3.1:** Implementar o Layout Base (Header/Navbar com navegação, menu de usuário e carrinho). Garantir responsividade (mobile, tablet, desktop).
> * **Task 3.2:** Desenvolver fluxos de Cadastro, Login, Perfil e Carteiras com validação de formulários (Zod/React Hook Form) interligados ao MSW.
> * **Task 3.3:** Implementar proteção de rotas privadas no TanStack Router. Se a sessão expirar, salvar a URL pretendida para redirecionamento pós-login.
> * **Task 3.4:** Garantir navegação por teclado (focus trap) nos modais/drawers de autenticação.
> 
> 
> ### Fase 4: Catálogo e Descoberta
> 
> 
> **Objetivo:** Listagem de NFTs com sincronização de URL.
> * **Task 4.1:** Construir a página Inicial. Busca, filtros, ordenação e paginação devem ser mapeados via TanStack Router nos *search params* da URL.
> * **Task 4.2:** Implementar a *Query* de listagem com tratamento de loading usando Skeletons e shimmer effect (evitando CLS).
> * **Task 4.3:** Implementar a funcionalidade de Favoritar um NFT utilizando *Optimistic Update* no TanStack Query com rollback em caso de falha do MSW.
> * **Task 4.4:** Construir a página de Detalhes do NFT suportando acesso direto pela URL e tratamento para "NFT inexistente".
> 
> 
> ### Fase 5: Carrinho e Sincronização em Tempo Real
> 
> 
> **Objetivo:** Manipulação de itens e reação a eventos do WebSocket.
> * **Task 5.1:** Implementar a página/drawer de Carrinho. Adicionar, editar, remover itens e aplicar cupom. O carrinho do visitante deve migrar para o autenticado no login.
> * **Task 5.2:** Implementar precisão financeira: valores em ETH devem trafegar e ser calculados como strings (ou biblioteca específica) para evitar perda de precisão decimal.
> * **Task 5.3:** Conectar cliente `socket.io-client`. Ouvir o evento `nft.updated` (com versionamento para ignorar eventos obsoletos) e atualizar instantaneamente o cache do REST (`setQueryData`), refletindo no catálogo e no resumo do carrinho.
> 
> 
> ### Fase 6: Checkout e Confirmação (Resiliência)
> 
> 
> **Objetivo:** Finalizar pedido garantindo consistência e idempotência.
> * **Task 6.1:** Criar a tela de Pagamento com dados do colecionador e simulação de seleção de carteira e rede.
> * **Task 6.2:** Antes de confirmar, fazer uma revalidação de preço/disponibilidade. Se houve alteração via Socket.IO durante o fluxo, bloquear e exigir nova confirmação.
> * **Task 6.3:** Enviar *mutation* do pedido com uma **chave de idempotência** (ex: UUID).
> * **Task 6.4:** Lidar com cenários de resiliência: impedir cliques repetidos, recuperar transação em andamento após refresh (lendo o status atual via idempotência) e ouvir `order.updated` via WebSocket para exibir a tela de Recibo.
> 
> 
> ### Fase 7: Qualidade e Testes E2E
> 
> 
> **Objetivo:** Garantir a robustez através de Playwright e Lighthouse.
> * **Task 7.1:** Configurar e escrever testes Playwright que utilizem os handlers do MSW cobrindo: filtros combinados, carrinho, compra completa e erro de pagamento com recuperação por idempotência.
> * **Task 7.2:** Preparar o *build* e documentar comandos para testes do Lighthouse (LCP, CLS, TBT > 90).
> 
> 
> ---
> 
> 
> **Regra de Execução:** Confirme o entendimento e aguarde meu comando para iniciarmos a **Fase 1**.
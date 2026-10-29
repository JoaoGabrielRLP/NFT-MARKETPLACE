# Lighthouse — Etapa 3

Auditoria realizada em 2026-10-29T15:43:27.111Z no build otimizado de mocks. Cada página e perfil foi executado 3 vezes; as tabelas mostram as medianas. O JSON detalha cada execução e seus diagnósticos; cada HTML é a execução mais próxima das medianas das quatro categorias daquela combinação.

## Resultados

| Página | Perfil | Categorias (mediana; meta) | Métricas (mediana) | Relatório |
| --- | --- | --- | --- | --- |
| Início | desktop | Performance: **99**<br>Accessibility: **96**<br>Best Practices: **100**<br>SEO: **92** | LCP: 0.85 s<br>CLS: 0.000<br>TBT: 0 ms | [HTML](./desktop-home.html) |
| Detalhe NFT | desktop | Performance: **80** (meta 90)<br>Accessibility: **95**<br>Best Practices: **100**<br>SEO: **92** | LCP: 0.86 s<br>CLS: 0.418<br>TBT: 0 ms | [HTML](./desktop-nft-detail.html) |
| Início | mobile | Performance: **100**<br>Accessibility: **96**<br>Best Practices: **100**<br>SEO: **92** | LCP: 0.76 s<br>CLS: 0.002<br>TBT: 16 ms | [HTML](./mobile-home.html) |
| Detalhe NFT | mobile | Performance: **64** (meta 90)<br>Accessibility: **95**<br>Best Practices: **100**<br>SEO: **92** | LCP: 3.89 s<br>CLS: 0.774<br>TBT: 37 ms | [HTML](./mobile-nft-detail.html) |

## Metas não atingidas

- **Detalhe NFT / desktop — Performance 80 (meta 90).**
- **Detalhe NFT / mobile — Performance 64 (meta 90).**

## Análise

- **Desktop:** 80 Performance, 95 Accessibility, 100 Best Practices, 92 SEO. O LCP mediano é 0.86 s e o CLS é 0.418. O Lighthouse aponta deslocamento no layout do detalhe: `div#root > div.app-shell > main#main-content > div.nft-detail-page` (0.415), `main#main-content > div.nft-detail-page > div.nft-detail-layout > section.nft-detail-information` (0.004). A imagem principal não é detectável no documento inicial. O Lighthouse aponta contraste insuficiente em `article.nft-card > div.nft-card-content > div.nft-card-footer > span.nft-price-label`: 4,45:1 (texto #8f7d6d, fundo #211710), abaixo do mínimo 4,5:1.
- **Mobile:** 64 Performance, 95 Accessibility, 100 Best Practices, 92 SEO. O LCP mediano é 3.89 s e o CLS é 0.774. O Lighthouse aponta deslocamento no layout do detalhe: `div.app-shell > main#main-content > div.nft-detail-page > div.nft-detail-layout` (0.774). A imagem principal não é detectável no documento inicial. O Lighthouse aponta contraste insuficiente em `article.nft-card > div.nft-card-content > div.nft-card-footer > span.nft-price-label`: 4,45:1 (texto #8f7d6d, fundo #211710), abaixo do mínimo 4,5:1.

O principal desvio de Performance está nas páginas de detalhe: Lighthouse associa o CLS ao contêiner `.nft-detail-layout` (especialmente no mobile) e registra a imagem LCP como não detectável no documento inicial. A rota é uma SPA: os dados, incluindo o URL da obra, chegam depois da consulta REST e da montagem React; o estado inicial de skeleton também é substituído pelo conteúdo completo do detalhe. TBT permanece baixo, então a oportunidade principal observada não é bloqueio de JavaScript. Lighthouse também registra 150 ms potenciais em CSS de renderização bloqueante no diagnóstico de detalhe mobile.

O ponto de contraste reportado para Accessibility é `.nft-price-label` nos cards relacionados, com razão observada de 4,45:1 ante o mínimo 4,5:1 para o texto. As demais categorias em todos os perfis atingem suas metas.

## Configuração e ambiente

- **Rotas:** `/` e `/nft/reliquia-001`.
- **Build:** `npm run build:mock`; preview local em `http://127.0.0.1:4176`, com cenário padrão do MSW.
- **Execuções:** 3 por rota/perfil; Desktop com `--preset=desktop`; Mobile com `--form-factor=mobile` e emulação padrão Lighthouse. Chrome headless, sem rede externa ou throttle de servidor; o throttling de rede/CPU medido está indicado no JSON.
- **Categorias:** performance, accessibility, best-practices, seo.
- **Métricas:** LCP, CLS e TBT.
- **Versões:** Lighthouse 13.6.0, Chrome 155.0.0.0, Node v24.21.0, Vite 8.3.5, Playwright 1.64.1.
- **Host:** win32 AMD Ryzen 7 3700X 8-Core Processor, 16 CPUs lógicas, 32 GiB RAM.
- **Agente de rede emulado:** `Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Mobile Safari/537.36`.
- **Reproduzir:** com o build otimizado servido, execute `node scripts/lighthouse-audit.mjs`. Os relatórios brutos de cada medição ficam em `artifacts/lighthouse/runs/` (não versionados); os relatórios HTML representativos e o JSON agregado estão neste diretório.

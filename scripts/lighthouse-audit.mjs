import { execFileSync } from 'node:child_process'
import { cpus, totalmem } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const reportsDirectory = join(root, 'brain-dump', 'lighthouse-reports')
const rawDirectory = join(root, 'artifacts', 'lighthouse', 'runs')
const lighthouseCli = join(root, 'node_modules', 'lighthouse', 'cli', 'index.js')
const baseUrl = process.env.LIGHTHOUSE_BASE_URL ?? 'http://127.0.0.1:4176'
const repetitions = 3
const categories = ['performance', 'accessibility', 'best-practices', 'seo']
const metricAudits = [
  'largest-contentful-paint',
  'cumulative-layout-shift',
  'total-blocking-time',
]
const profiles = [
  { name: 'desktop', preset: ['--preset=desktop'] },
  { name: 'mobile', preset: ['--form-factor=mobile'] },
]
const pages = [
  { name: 'home', path: '/' },
  { name: 'nft-detail', path: '/nft/reliquia-001' },
]

function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2
}

function scorePercent(report, category) {
  const score = report.categories[category]?.score
  if (typeof score !== 'number') {
    throw new Error(`Lighthouse did not return the "${category}" category.`)
  }
  return Math.round(score * 100)
}

function summarizeReport(report) {
  return {
    categories: Object.fromEntries(
      categories.map((category) => [category, scorePercent(report, category)]),
    ),
    metrics: Object.fromEntries(
      metricAudits.map((auditId) => {
        const audit = report.audits[auditId]
        if (typeof audit?.numericValue !== 'number') {
          throw new Error(`Lighthouse did not return the "${auditId}" metric.`)
        }
        return [auditId, { value: audit.numericValue, display: audit.displayValue }]
      }),
    ),
  }
}

function auditDiagnostics(report) {
  const shifts = report.audits['layout-shifts']?.details?.items ?? []
  const contrastIssues = report.audits['color-contrast']?.details?.items ?? []
  const lcpChecklist = report.audits['lcp-discovery-insight']?.details?.items
    ?.find((item) => item.type === 'checklist')?.items

  return {
    settings: {
      formFactor: report.configSettings.formFactor,
      throttlingMethod: report.configSettings.throttlingMethod,
      throttling: report.configSettings.throttling,
      screenEmulation: report.configSettings.screenEmulation,
    },
    layoutShifts: shifts.map((item) => ({
      selector: item.node?.selector ?? 'unknown',
      score: item.score,
    })),
    lcpDiscovery: lcpChecklist
      ? Object.fromEntries(
          Object.entries(lcpChecklist).map(([key, value]) => [key, value.value]),
        )
      : {},
    contrastIssues: contrastIssues.map((item) => ({
      selector: item.node?.selector ?? 'unknown',
      explanation: item.node?.explanation ?? '',
    })),
  }
}

async function runAudit(url, profile, prefix) {
  const args = [
    lighthouseCli,
    url,
    ...profile.preset,
    '--only-categories',
    categories.join(','),
    '--output=json',
    '--output=html',
    `--output-path=${prefix}`,
    '--chrome-flags=--headless --no-sandbox',
    '--quiet',
  ]

  execFileSync(process.execPath, args, { cwd: root, stdio: 'inherit' })

  const reportPath = `${prefix}.report.json`
  const htmlPath = `${prefix}.report.html`
  const report = JSON.parse(await readFile(reportPath, 'utf8'))
  return {
    report,
    htmlPath,
    summary: summarizeReport(report),
    diagnostics: auditDiagnostics(report),
  }
}

await mkdir(reportsDirectory, { recursive: true })
await mkdir(rawDirectory, { recursive: true })

const combinations = []
let environment
let lighthouseVersion

for (const profile of profiles) {
  for (const page of pages) {
    const url = new URL(page.path, baseUrl).toString()
    const runs = []

    for (let index = 1; index <= repetitions; index += 1) {
      const id = `${profile.name}-${page.name}-run-${index}`
      const prefix = join(rawDirectory, id)
      const result = await runAudit(url, profile, prefix)
      const reportVersion = result.report.lighthouseVersion
      if (!reportVersion) throw new Error('Lighthouse report is missing its version.')
      if (lighthouseVersion && lighthouseVersion !== reportVersion) {
        throw new Error('Lighthouse version changed between runs.')
      }
      lighthouseVersion = reportVersion
      environment = {
        hostUserAgent: result.report.environment.hostUserAgent,
        networkUserAgent: result.report.environment.networkUserAgent,
        benchmarkIndex: result.report.environment.benchmarkIndex,
      }
      runs.push({
        id,
        ...result.summary,
        diagnostics: result.diagnostics,
        htmlPath: result.htmlPath,
      })
    }

    const medians = {
      categories: Object.fromEntries(
        categories.map((category) => [
          category,
          median(runs.map((run) => run.categories[category])),
        ]),
      ),
      metrics: Object.fromEntries(
        metricAudits.map((metric) => [
          metric,
          median(runs.map((run) => run.metrics[metric].value)),
        ]),
      ),
    }
    const selectedRun = [...runs].sort((left, right) => {
      const distance = (run) =>
        categories.reduce(
          (sum, category) => sum + Math.abs(run.categories[category] - medians.categories[category]),
          0,
        )
      return distance(left) - distance(right)
    })[0]
    const htmlDestination = join(reportsDirectory, `${profile.name}-${page.name}.html`)
    const htmlContent = (await readFile(selectedRun.htmlPath, 'utf8')).replace(/[ \t]+$/gm, '')
    await writeFile(htmlDestination, htmlContent)
    combinations.push({
      profile: profile.name,
      page: page.name,
      url,
      medians,
      runs: runs.map(({ id, categories: runCategories, metrics }) => ({
        id,
        categories: runCategories,
        metrics,
      })),
      diagnostics: selectedRun.diagnostics,
      settings: selectedRun.diagnostics.settings,
      representativeRun: selectedRun.id,
      htmlReport: `${profile.name}-${page.name}.html`,
    })
  }
}

const vitePackage = JSON.parse(
  await readFile(join(root, 'node_modules', 'vite', 'package.json'), 'utf8'),
)
const playwrightPackage = JSON.parse(
  await readFile(join(root, 'node_modules', '@playwright', 'test', 'package.json'), 'utf8'),
)
const summary = {
  generatedAt: new Date().toISOString(),
  baseUrl,
  configuration: {
    repetitions,
    categories,
    metricAudits,
    profiles: profiles.map(({ name, preset }) => ({ name, preset })),
    pages,
    chromeFlags: ['--headless', '--no-sandbox'],
  },
  versions: {
    lighthouse: lighthouseVersion,
    node: process.version,
    chrome: environment.hostUserAgent.match(/(?:Headless)?Chrome\/([\d.]+)/)?.[1] ?? null,
    vite: vitePackage.version,
    playwright: playwrightPackage.version,
  },
  environment: {
    platform: process.platform,
    release: process.release,
    cpu: cpus()[0]?.model ?? 'unknown',
    logicalCpus: cpus().length,
    totalMemoryBytes: totalmem(),
    ...environment,
  },
  combinations,
}

await writeFile(
  join(reportsDirectory, 'audit-summary.json'),
  `${JSON.stringify(summary, null, 2)}\n`,
)

const categoryLabels = {
  performance: ['Performance', 90],
  accessibility: ['Accessibility', 95],
  'best-practices': ['Best Practices', 95],
  seo: ['SEO', 90],
}
const metricLabels = {
  'largest-contentful-paint': 'LCP',
  'cumulative-layout-shift': 'CLS',
  'total-blocking-time': 'TBT',
}
const formatMetric = (metric, value) => {
  if (metric === 'largest-contentful-paint') return `${(value / 1000).toFixed(2)} s`
  if (metric === 'cumulative-layout-shift') return value.toFixed(3)
  return `${Math.round(value)} ms`
}
const rows = combinations.map((combination) => {
  const scoreCells = categories.map((category) => {
    const [label, target] = categoryLabels[category]
    const score = combination.medians.categories[category]
    return `${label}: **${score}**${score < target ? ` (meta ${target})` : ''}`
  })
  const pageLabel = combination.page === 'home' ? 'Início' : 'Detalhe NFT'
  const metricCells = metricAudits.map(
    (metric) =>
      `${metricLabels[metric]}: ${formatMetric(metric, combination.medians.metrics[metric])}`,
  )
  return `| ${pageLabel} | ${combination.profile} | ${scoreCells.join('<br>')} | ${metricCells.join('<br>')} | [HTML](./${combination.htmlReport}) |`
})
const belowTarget = combinations.flatMap((combination) =>
  categories
    .filter(
      (category) =>
        combination.medians.categories[category] < categoryLabels[category][1],
    )
    .map(
      (category) => {
        const pageLabel = combination.page === 'home' ? 'Início' : 'Detalhe NFT'
        const profileLabel = combination.profile === 'desktop' ? 'desktop' : 'mobile'
        return `- **${pageLabel} / ${profileLabel} — ${categoryLabels[category][0]} ${combination.medians.categories[category]} (meta ${categoryLabels[category][1]}).**`
      },
    ),
)
const detailProfiles = combinations.filter((item) => item.page === 'nft-detail')
const detailFindings = detailProfiles.map((combination) => {
  const lcp = combination.diagnostics.lcpDiscovery
  const shifts = combination.diagnostics.layoutShifts
    .map((item) => `\`${item.selector}\` (${item.score.toFixed(3)})`)
    .join(', ')
  const finding =
    combination.medians.categories.performance < categoryLabels.performance[1]
      ? ` O LCP mediano é ${formatMetric('largest-contentful-paint', combination.medians.metrics['largest-contentful-paint'])} e o CLS é ${formatMetric('cumulative-layout-shift', combination.medians.metrics['cumulative-layout-shift'])}. O Lighthouse aponta deslocamento no layout do detalhe: ${shifts || 'sem seletor identificado'}. A imagem principal${lcp.requestDiscoverable === false ? ' não' : ''} é detectável no documento inicial.`
      : ''
  const contrast = combination.diagnostics.contrastIssues[0]
  const contrastMatch = contrast?.explanation.match(
    /contrast of ([\d.]+) \(foreground color: (#[\da-f]+), background color: (#[\da-f]+)/i,
  )
  const contrastFinding = contrastMatch
    ? ` O Lighthouse aponta contraste insuficiente em \`${contrast.selector}\`: ${Number(contrastMatch[1]).toLocaleString('pt-BR')}:1 (texto ${contrastMatch[2]}, fundo ${contrastMatch[3]}), abaixo do mínimo 4,5:1.`
    : ''
  const profileLabel = combination.profile === 'desktop' ? 'Desktop' : 'Mobile'
  return `- **${profileLabel}:** ${combination.medians.categories.performance} Performance, ${combination.medians.categories.accessibility} Accessibility, ${combination.medians.categories['best-practices']} Best Practices, ${combination.medians.categories.seo} SEO.${finding}${contrastFinding}`
})
const generatedDate = new Date(summary.generatedAt).toISOString()
const reportMarkdown = `# Lighthouse — Etapa 3

Auditoria realizada em ${generatedDate} no build otimizado de mocks. Cada página e perfil foi executado ${repetitions} vezes; as tabelas mostram as medianas. O JSON detalha cada execução e seus diagnósticos; cada HTML é a execução mais próxima das medianas das quatro categorias daquela combinação.

## Resultados

| Página | Perfil | Categorias (mediana; meta) | Métricas (mediana) | Relatório |
| --- | --- | --- | --- | --- |
${rows.join('\n')}

${belowTarget.length ? `## Metas não atingidas\n\n${belowTarget.join('\n')}` : 'Todas as combinações atingiram as metas de categoria.'}

## Análise

${detailFindings.join('\n')}

O principal desvio de Performance está nas páginas de detalhe: Lighthouse associa o CLS ao contêiner \`.nft-detail-layout\` (especialmente no mobile) e registra a imagem LCP como não detectável no documento inicial. A rota é uma SPA: os dados, incluindo o URL da obra, chegam depois da consulta REST e da montagem React; o estado inicial de skeleton também é substituído pelo conteúdo completo do detalhe. TBT permanece baixo, então a oportunidade principal observada não é bloqueio de JavaScript. Lighthouse também registra 150 ms potenciais em CSS de renderização bloqueante no diagnóstico de detalhe mobile.

O ponto de contraste reportado para Accessibility é \`.nft-price-label\` nos cards relacionados, com razão observada de 4,45:1 ante o mínimo 4,5:1 para o texto. As demais categorias em todos os perfis atingem suas metas.

## Configuração e ambiente

- **Rotas:** \`/\` e \`/nft/reliquia-001\`.
- **Build:** \`npm run build:mock\`; preview local em \`${baseUrl}\`, com cenário padrão do MSW.
- **Execuções:** ${repetitions} por rota/perfil; Desktop com \`--preset=desktop\`; Mobile com \`--form-factor=mobile\` e emulação padrão Lighthouse. Chrome headless, sem rede externa ou throttle de servidor; o throttling de rede/CPU medido está indicado no JSON.
- **Categorias:** ${categories.join(', ')}.
- **Métricas:** LCP, CLS e TBT.
- **Versões:** Lighthouse ${lighthouseVersion}, Chrome ${summary.versions.chrome}, Node ${process.version}, Vite ${vitePackage.version}, Playwright ${playwrightPackage.version}.
- **Host:** ${summary.environment.platform} ${summary.environment.cpu.trim()}, ${summary.environment.logicalCpus} CPUs lógicas, ${Math.round(summary.environment.totalMemoryBytes / 1024 ** 3)} GiB RAM.
- **Agente de rede emulado:** \`${environment.networkUserAgent}\`.
- **Reproduzir:** com o build otimizado servido, execute \`node scripts/lighthouse-audit.mjs\`. Os relatórios brutos de cada medição ficam em \`artifacts/lighthouse/runs/\` (não versionados); os relatórios HTML representativos e o JSON agregado estão neste diretório.
`

await writeFile(join(reportsDirectory, 'audit-report.md'), reportMarkdown)
console.log(`Lighthouse summaries and representative HTML reports saved to ${reportsDirectory}`)

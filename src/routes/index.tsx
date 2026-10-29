import { createFileRoute } from '@tanstack/react-router'
import { CatalogPage } from '@/features/catalog/catalog-page'
import { catalogSearchSchema } from '@/features/catalog/catalog-search'

export const Route = createFileRoute('/')({
  validateSearch: catalogSearchSchema,
  component: IndexPage,
})

function IndexPage() {
  const search = Route.useSearch()
  return <CatalogPage key={JSON.stringify(search)} search={search} />
}

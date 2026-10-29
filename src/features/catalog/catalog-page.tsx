import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  ArrowDownWideNarrow,
  ArrowLeft,
  ArrowRight,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { api } from '@/lib/api'
import type { Nft, PaginatedNfts } from '@/mocks/contracts'
import type { CatalogSearch } from './catalog-search'
import { NftCard, NftCardSkeleton } from './nft-card'

const PAGE_SIZE = 9

type CatalogResponse = PaginatedNfts

function compareEthStrings(left: string, right: string) {
  const toWei = (value: string) => {
    const [whole, fraction = ''] = value.split('.')
    return BigInt(whole) * 10n ** 18n + BigInt(fraction.padEnd(18, '0'))
  }
  return toWei(left) > toWei(right)
}

function activeFilterCount(search: CatalogSearch) {
  return [
    search.q,
    search.collection,
    search.category,
    search.minPrice,
    search.maxPrice,
    search.available,
  ].filter(Boolean).length
}

export function CatalogPage({ search }: { search: CatalogSearch }) {
  const navigate = useNavigate({ from: '/' })
  const [formValues, setFormValues] = useState({
    q: search.q ?? '',
    collection: search.collection ?? '',
    category: search.category ?? '',
    minPrice: search.minPrice ?? '',
    maxPrice: search.maxPrice ?? '',
    available: search.available ?? false,
  })
  const [filterError, setFilterError] = useState('')

  const listQuery = useQuery({
    queryKey: ['nfts', search],
    queryFn: async () =>
      (
        await api.get<CatalogResponse>('/nfts', {
          params: {
            q: search.q || undefined,
            collection: search.collection || undefined,
            category: search.category || undefined,
            minPrice: search.minPrice || undefined,
            maxPrice: search.maxPrice || undefined,
            available: search.available || undefined,
            sort: search.sort,
            page: search.page,
            pageSize: PAGE_SIZE,
          },
        })
      ).data,
  })

  const facetsQuery = useQuery({
    queryKey: ['nfts', 'facets'],
    queryFn: async () =>
      (
        await api.get<CatalogResponse>('/nfts', {
          params: { page: 1, pageSize: 50, sort: 'name-asc' },
        })
      ).data.items,
  })

  const collections = [...new Set((facetsQuery.data ?? []).map((nft) => nft.collection))].sort()
  const categories = [...new Set((facetsQuery.data ?? []).map((nft) => nft.category))].sort()
  const total = listQuery.data?.total ?? 0
  const page = listQuery.data?.page ?? search.page ?? 1
  const totalPages = listQuery.data?.totalPages ?? 0
  const filtersCount = activeFilterCount(search)

  function updateFormValue(
    field: keyof typeof formValues,
    value: string | boolean,
  ) {
    setFormValues((previous) => ({ ...previous, [field]: value }))
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFilterError('')
    const pricePattern = /^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/
    if (
      [formValues.minPrice, formValues.maxPrice].some(
        (value) => value && !pricePattern.test(value),
      )
    ) {
      setFilterError('Informe precos decimais validos em ETH.')
      return
    }
    if (
      formValues.minPrice &&
      formValues.maxPrice &&
      compareEthStrings(formValues.minPrice, formValues.maxPrice)
    ) {
      setFilterError('O preco minimo deve ser menor ou igual ao preco maximo.')
      return
    }

    void navigate({
      search: (previous) => ({
        ...previous,
        q: formValues.q.trim() || undefined,
        collection: formValues.collection || undefined,
        category: formValues.category || undefined,
        minPrice: formValues.minPrice || undefined,
        maxPrice: formValues.maxPrice || undefined,
        available: formValues.available || undefined,
        page: undefined,
      }),
    })
  }

  function clearFilters() {
    setFilterError('')
    setFormValues({
      q: '',
      collection: '',
      category: '',
      minPrice: '',
      maxPrice: '',
      available: false,
    })
    void navigate({
      search: (previous) => ({
        sort: previous.sort,
      }),
    })
  }

  function changePage(nextPage: number) {
    void navigate({
      search: (previous) => ({ ...previous, page: nextPage }),
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const resultRangeStart = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const resultRangeEnd = Math.min(page * PAGE_SIZE, total)
  const activeFilters = [
    search.q && `Busca: ${search.q}`,
    search.collection,
    search.category,
    search.minPrice && `A partir de ${search.minPrice} ETH`,
    search.maxPrice && `Ate ${search.maxPrice} ETH`,
    search.available && 'Disponiveis',
  ].filter((value): value is string => Boolean(value))

  return (
    <div className="catalog-page page-container">
      <section className="catalog-hero">
        <div className="catalog-hero-copy">
          <span className="eyebrow"><Sparkles size={14} aria-hidden="true" /> Uma curadoria para novos futuros</span>
          <h1>Arte para <em>colecionar</em>, historias para descobrir.</h1>
          <p>Explore obras digitais de artistas e colecoes que imaginam o que vem depois.</p>
        </div>
        <span className="catalog-hero-index" aria-hidden="true">NFT<br />/ 04</span>
      </section>

      <div className="catalog-section-heading">
        <div>
          <span className="eyebrow">Explore o marketplace</span>
          <h2>Descubra sua proxima peca</h2>
        </div>
        <span className="catalog-heading-note">ARTE DIGITAL · EDICOES LIMITADAS</span>
      </div>

      <div className="catalog-layout">
        <aside className="catalog-filter-panel" aria-label="Filtros do catalogo">
          <div className="catalog-filter-heading">
            <span><SlidersHorizontal size={17} aria-hidden="true" /> Filtrar obras</span>
            {filtersCount > 0 && <span className="filter-count">{filtersCount}</span>}
          </div>
          <form className="catalog-filters" onSubmit={applyFilters}>
            <label className="catalog-search-field">
              <span>Buscar</span>
              <span className="catalog-search-input">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Obra, colecao ou descricao"
                  value={formValues.q}
                  onChange={(event) => updateFormValue('q', event.target.value)}
                />
              </span>
            </label>

            <label className="catalog-field">
              <span>Colecao</span>
              <select
                value={formValues.collection}
                onChange={(event) => updateFormValue('collection', event.target.value)}
              >
                <option value="">Todas as colecoes</option>
                {collections.map((collection) => <option key={collection}>{collection}</option>)}
              </select>
            </label>

            <fieldset className="catalog-category-field">
              <legend>Categoria</legend>
              <label className="catalog-radio-option">
                <input
                  type="radio"
                  name="category"
                  checked={!formValues.category}
                  onChange={() => updateFormValue('category', '')}
                />
                <span>Todas as categorias</span>
              </label>
              {categories.map((category) => (
                <label className="catalog-radio-option" key={category}>
                  <input
                    type="radio"
                    name="category"
                    checked={formValues.category === category}
                    onChange={() => updateFormValue('category', category)}
                  />
                  <span>{category}</span>
                </label>
              ))}
            </fieldset>

            <fieldset className="catalog-price-field">
              <legend>Faixa de preco <span>ETH</span></legend>
              <div className="catalog-price-inputs">
                <label>
                  <span className="visually-hidden">Preco minimo em ETH</span>
                  <input
                    inputMode="decimal"
                    placeholder="Min"
                    value={formValues.minPrice}
                    onChange={(event) => updateFormValue('minPrice', event.target.value)}
                    aria-label="Preco minimo em ETH"
                  />
                </label>
                <span aria-hidden="true">—</span>
                <label>
                  <span className="visually-hidden">Preco maximo em ETH</span>
                  <input
                    inputMode="decimal"
                    placeholder="Max"
                    value={formValues.maxPrice}
                    onChange={(event) => updateFormValue('maxPrice', event.target.value)}
                    aria-label="Preco maximo em ETH"
                  />
                </label>
              </div>
            </fieldset>

            <label className="catalog-availability">
              <input
                type="checkbox"
                checked={formValues.available}
                onChange={(event) => updateFormValue('available', event.target.checked)}
              />
              <span>Apenas disponiveis</span>
            </label>

            {filterError && <p className="catalog-filter-error" role="alert">{filterError}</p>}
            <button className="button catalog-apply-button" type="submit">Aplicar filtros</button>
            {filtersCount > 0 && (
              <button className="catalog-clear-button" type="button" onClick={clearFilters}>
                <X size={14} aria-hidden="true" /> Limpar filtros
              </button>
            )}
          </form>
        </aside>

        <section className="catalog-results" aria-label="Obras do marketplace" aria-busy={listQuery.isPending}>
          <div className="catalog-results-toolbar">
            <div className="catalog-results-count" aria-live="polite">
              {listQuery.isPending
                ? 'Carregando obras...'
                : `${resultRangeStart}–${resultRangeEnd} de ${total} obras`}
            </div>
            <label className="catalog-sort">
              <ArrowDownWideNarrow size={16} aria-hidden="true" />
              <span className="visually-hidden">Ordenar obras</span>
              <select
                value={search.sort}
                onChange={(event) => {
                  void navigate({
                    search: (previous) => ({
                      ...previous,
                      sort: event.target.value as NonNullable<CatalogSearch['sort']>,
                      page: undefined,
                    }),
                  })
                }}
              >
                <option value="newest">Mais recentes</option>
                <option value="popular">Mais populares</option>
                <option value="price-asc">Menor preco</option>
                <option value="price-desc">Maior preco</option>
                <option value="name-asc">Nome A–Z</option>
              </select>
            </label>
          </div>

          {activeFilters.length > 0 && (
            <div className="catalog-active-filters" aria-label="Filtros aplicados">
              {activeFilters.map((filter) => <span key={filter}>{filter}</span>)}
              <button type="button" onClick={clearFilters}>Limpar tudo</button>
            </div>
          )}

          {listQuery.isPending ? (
            <div className="nft-grid" aria-label="Carregando obras">
              {Array.from({ length: PAGE_SIZE }, (_, index) => <NftCardSkeleton key={index} />)}
            </div>
          ) : listQuery.isError ? (
            <div className="catalog-state catalog-error-state" role="alert">
              <span className="eyebrow">Nao foi possivel carregar</span>
              <h3>As obras nao estao disponiveis agora.</h3>
              <p>Confira sua conexao e tente novamente.</p>
              <button className="button" type="button" onClick={() => void listQuery.refetch()}>
                Tentar novamente
              </button>
            </div>
          ) : listQuery.data.items.length === 0 ? (
            <div className="catalog-state catalog-empty-state">
              <span className="catalog-empty-icon"><Search size={22} aria-hidden="true" /></span>
              <span className="eyebrow">Nenhuma obra encontrada</span>
              <h3>Tente ajustar sua busca.</h3>
              <p>Experimente remover filtros ou buscar por outro termo.</p>
              <button className="button button-outline" type="button" onClick={clearFilters}>
                Limpar filtros
              </button>
            </div>
          ) : (
            <>
              <div className="nft-grid">
                {listQuery.data.items.map((nft: Nft) => <NftCard key={nft.id} nft={nft} />)}
              </div>
              {totalPages > 1 && (
                <nav className="catalog-pagination" aria-label="Paginacao do catalogo">
                  <button
                    className="pagination-arrow"
                    type="button"
                    aria-label="Pagina anterior"
                    disabled={page <= 1}
                    onClick={() => changePage(page - 1)}
                  >
                    <ArrowLeft size={17} aria-hidden="true" />
                  </button>
                  {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNumber) => (
                    <button
                      className={`pagination-page ${pageNumber === page ? 'pagination-page-active' : ''}`}
                      type="button"
                      key={pageNumber}
                      aria-current={pageNumber === page ? 'page' : undefined}
                      aria-label={`Pagina ${pageNumber}`}
                      onClick={() => changePage(pageNumber)}
                    >
                      {String(pageNumber).padStart(2, '0')}
                    </button>
                  ))}
                  <button
                    className="pagination-arrow"
                    type="button"
                    aria-label="Proxima pagina"
                    disabled={page >= totalPages}
                    onClick={() => changePage(page + 1)}
                  >
                    <ArrowRight size={17} aria-hidden="true" />
                  </button>
                </nav>
              )}
            </>
          )}
        </section>
      </div>

      <section className="catalog-signoff">
        <span className="catalog-signoff-mark" aria-hidden="true">N</span>
        <p>Arte digital, colecionada com intencao.</p>
        <Link to="/" search={{ sort: 'popular' }}>Descubra as mais populares <ArrowRight size={15} aria-hidden="true" /></Link>
      </section>
    </div>
  )
}

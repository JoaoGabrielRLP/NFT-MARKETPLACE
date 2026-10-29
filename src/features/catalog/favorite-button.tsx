import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Heart } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '@/contexts/auth-context'
import { api } from '@/lib/api'

type FavoritesResponse = { ids: string[] }

type FavoriteButtonProps = {
  nftId: string
  className?: string
  label?: boolean
}

export function FavoriteButton({
  nftId,
  className = '',
  label = false,
}: FavoriteButtonProps) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [errorMessage, setErrorMessage] = useState('')
  const favoritesKey = ['favorites', user?.id]

  const favoritesQuery = useQuery({
    queryKey: favoritesKey,
    enabled: Boolean(user),
    queryFn: async () => (await api.get<FavoritesResponse>('/favorites')).data,
  })

  const toggleFavorite = useMutation({
    mutationFn: async (shouldFavorite: boolean) => {
      const { data } = shouldFavorite
        ? await api.post<FavoritesResponse>(`/favorites/${nftId}`)
        : await api.delete<FavoritesResponse>(`/favorites/${nftId}`)
      return data
    },
    onMutate: async (shouldFavorite) => {
      setErrorMessage('')
      await queryClient.cancelQueries({ queryKey: favoritesKey })
      const previous = queryClient.getQueryData<FavoritesResponse>(favoritesKey)
      const ids = previous?.ids ?? []
      queryClient.setQueryData<FavoritesResponse>(favoritesKey, {
        ids: shouldFavorite
          ? [...new Set([...ids, nftId])]
          : ids.filter((id) => id !== nftId),
      })
      return { previous }
    },
    onError: (error, _shouldFavorite, context) => {
      if (context?.previous) queryClient.setQueryData(favoritesKey, context.previous)
      else queryClient.removeQueries({ queryKey: favoritesKey, exact: true })
      setErrorMessage(
        'Nao foi possivel atualizar seus favoritos. Tente novamente.',
      )
      console.error('Unable to update NFT favorite.', error)
    },
    onSuccess: (favorites) => {
      queryClient.setQueryData(favoritesKey, favorites)
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: favoritesKey })
    },
  })

  const isFavorite = favoritesQuery.data?.ids.includes(nftId) ?? false

  function handleClick() {
    if (!user) {
      void navigate({
        to: '/login',
        search: {
          redirect: `${window.location.pathname}${window.location.search}`,
        },
      })
      return
    }

    toggleFavorite.mutate(!isFavorite)
  }

  return (
    <span className="favorite-control">
      <button
        className={`favorite-button ${isFavorite ? 'favorite-button-active' : ''} ${className}`}
        type="button"
        aria-label={isFavorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
        aria-pressed={isFavorite}
        disabled={toggleFavorite.isPending || (Boolean(user) && favoritesQuery.isPending)}
        onClick={handleClick}
      >
        <Heart size={18} fill={isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />
        {label && <span>{isFavorite ? 'Salvo na sua colecao' : 'Salvar na colecao'}</span>}
      </button>
      {errorMessage && <span className="favorite-feedback" role="status">{errorMessage}</span>}
    </span>
  )
}

import { z } from 'zod'

const textSearchParam = z.union([z.string(), z.number()]).transform(String)

export const catalogSearchSchema = z.object({
  q: textSearchParam.optional().catch(undefined),
  collection: textSearchParam.optional().catch(undefined),
  category: textSearchParam.optional().catch(undefined),
  minPrice: textSearchParam.optional().catch(undefined),
  maxPrice: textSearchParam.optional().catch(undefined),
  available: z
    .union([z.boolean(), z.literal('true'), z.literal('false')])
    .optional()
    .transform((value) => value === undefined ? undefined : value === true || value === 'true'),
  sort: z.enum(['newest', 'price-asc', 'price-desc', 'popular', 'name-asc']).optional().catch('newest'),
  page: z.coerce.number().int().min(1).optional().catch(1),
})

export type CatalogSearch = z.infer<typeof catalogSearchSchema>

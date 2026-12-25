import data from '~/data/generated/wish.json'
import type { Wish } from './useSite'

export const useWish = () => data as unknown as { updatedAt: string; wish: Wish[] }

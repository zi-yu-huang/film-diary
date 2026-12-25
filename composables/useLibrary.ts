import data from '~/data/generated/library.json'
import type { Work } from './useSite'

// 看過的作品。和待看片單分成兩個檔案，每一頁只載入自己用得到的
export const useLibrary = () => data as unknown as { sample: boolean; library: Work[] }

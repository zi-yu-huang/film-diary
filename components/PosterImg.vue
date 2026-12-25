<script setup lang="ts">
// 有海報就放海報，沒有就用片名做一張素色的
const props = withDefaults(defineProps<{ path?: string; title: string; size?: number; sizes?: string; framed?: boolean; eager?: boolean; decorative?: boolean }>(), { size: 342 })
const broken = ref(false)
watch(() => props.path, () => { broken.value = false })
const src = computed(() => (props.path && !broken.value ? `https://image.tmdb.org/t/p/w${props.size}${props.path}` : ''))
// 有給 sizes（畫面上實際的寬度），就讓瀏覽器自己挑夠用的最小張
const srcset = computed(() => (src.value && props.sizes
  ? [92, 154, 185, 342, 500, 780].filter((w) => w <= props.size).map((w) => `https://image.tmdb.org/t/p/w${w}${props.path} ${w}w`).join(', ')
  : undefined))
</script>

<template>
  <span class="poster" :class="{ framed }">
    <img v-if="src" :key="src" :sizes="srcset && sizes" :srcset="srcset" :src="src" :alt="decorative ? '' : `${title} 海報`" :loading="eager ? 'eager' : 'lazy'" decoding="async" @error="broken = true">
    <span v-else class="blank" :aria-hidden="decorative || undefined">{{ title }}</span>
  </span>
</template>

<style scoped>
.poster { display: block; width: 100%; container-type: inline-size; }
img, .blank { width: 100%; aspect-ratio: 2 / 3; object-fit: cover; background: #cfd6d4; }
.blank { display: flex; align-items: flex-end; padding: 10%; overflow: hidden; background: linear-gradient(#2d5550, #12302c); color: #fff; font: 900 clamp(9px, 13cqi, 34px)/1.3 var(--serif); }
.framed { border: 6px solid #23211f; border-top-color: #38342f; background: #fdfdfc; padding: 5.5%; box-shadow: inset 0 0 9px rgba(0, 0, 0, .22), 0 2px 3px rgba(30, 32, 36, .3), 0 22px 30px -10px rgba(30, 32, 36, .42), 0 50px 60px -26px rgba(30, 32, 36, .3); }
.framed img, .framed .blank { box-shadow: 0 0 0 1px rgba(0, 0, 0, .25); }
</style>

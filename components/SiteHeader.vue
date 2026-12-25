<script setup lang="ts">
defineProps<{ home?: boolean }>()
const links = [['/', '看過'], ['/wish', '待看片單'], ['/tonight', '今晚看什麼'], ['/review', '年度回顧']] as const
const route = useRoute()
const here = computed(() => pageOf(route.path))
</script>

<template>
  <header :class="{ home }">
    <NuxtLink v-if="!home" to="/" class="brand">觀影紀錄</NuxtLink>
    <nav aria-label="主選單">
      <NuxtLink v-for="[to, name] in links" :key="to" :to="to" :aria-current="here === to ? 'page' : undefined">{{ name }}</NuxtLink>
    </nav>
  </header>
</template>

<style scoped>
/* 大標題的字框會往上超出自己的行高，選單要疊在它上面才點得到 */
header { position: relative; z-index: 1; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 24px; }
header.home { justify-content: flex-end; }
nav { display: flex; flex-wrap: wrap; gap: 0 32px; }
a { display: inline-flex; align-items: center; min-height: 44px; text-decoration: none; text-underline-offset: 8px; text-decoration-thickness: 1px; }
a[aria-current] { text-decoration-line: underline; }
.brand { font: 900 20px var(--serif); }
@media (max-width: 400px) { nav { gap: 0 22px; } }
</style>

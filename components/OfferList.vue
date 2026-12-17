<script setup lang="ts">
import type { Offers } from '~/composables/useSite'
const props = defineProps<{ offers: Offers }>()
const rows = computed(() => ([['訂閱', props.offers.sub], ['免費', props.offers.free], ['租借', props.offers.rent], ['購買', props.offers.buy]] as const).filter(([, v]) => v.length))
</script>

<template>
  <dl v-if="rows.length" class="offers">
    <template v-for="[name, list] in rows" :key="name">
      <dt>{{ name }}</dt>
      <dd :class="{ on: name === '訂閱' || name === '免費' }">{{ list.join('、') }}</dd>
    </template>
  </dl>
  <p v-else>
    <strong>台灣查無上架</strong><br>
    <span class="muted" style="font-size: 14px">friDay影音、MyVideo、Hami Video 的資料可能不完整，可以再到平台上確認。</span>
  </p>
</template>

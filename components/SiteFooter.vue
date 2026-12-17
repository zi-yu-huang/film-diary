<script setup lang="ts">
defineProps<{ platforms?: boolean }>()
</script>

<template>
  <footer class="wrap foot">
    {{ platforms ? '串流平台資料由 JustWatch 提供，可能和實際上架時間有落差。' : '海報與部分作品資料來自 TMDB。' }}This product uses the TMDB API but is not endorsed or certified by TMDB.
  </footer>
</template>

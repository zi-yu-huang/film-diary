<script setup lang="ts">
defineProps<{ error: { statusCode?: number } }>()
</script>

<template>
  <section class="room">
    <div class="wrap">
      <SiteHeader />
      <div style="padding: 60px 0 84px">
        <h1 class="title">{{ error?.statusCode === 404 ? '找不到這一頁' : '出了點問題' }}</h1>
        <p class="lead"><a href="" @click.prevent="clearError({ redirect: '/' })">回到觀影紀錄</a></p>
      </div>
    </div>
    <div class="skirting" aria-hidden="true" />
  </section>
</template>

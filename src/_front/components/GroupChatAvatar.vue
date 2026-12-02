<template>
    <span class="group-avatar" aria-hidden="true">
        <img v-if="src && failedSrc !== src" :src="src" alt="" @error="failedSrc = src" />
        <svg v-else viewBox="0 0 24 24">
            <path d="M17 21v-2a4 4 0 0 0-3-3.87M9 21v-2a4 4 0 0 1 3-3.87" />
            <circle cx="12" cy="7" r="3" />
            <circle cx="5" cy="9" r="2.2" />
            <circle cx="19" cy="9" r="2.2" />
        </svg>
    </span>
</template>

<script setup>
import { ref } from 'vue';

defineProps({ src: { type: String, default: '' } });
const failedSrc = ref('');
</script>

<style scoped>
.group-avatar { display: grid; place-items: center; overflow: hidden; background: #eef4ff; color: var(--blue); }
.group-avatar img { width: 100%; height: 100%; object-fit: cover; }
.group-avatar svg { width: 55%; height: 55%; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
</style>

<!--
  MyCoursePage.vue — "/my_courses?course=<id>" (purchased-course viewer) in the MeetGuru promo (pd-*)
  brand language. Demo at /my-course-demo?course=<id>; the live WeWeb page is untouched until go-live.
  Gets the shared AppHeader/AppFooter.

  Single-course player (not a library): course header, PeerTube lesson video, lesson sidebar (Less_Id order),
  per-lesson material download, «Написать куратору» → /chats, «Вернуться» → /, course rating.

  ACCESS GATE (RLS is OFF site-wide — this is the only protection). Preserves the WeWeb behavior AND closes
  the ownership hole the original had:
    - guest → /login
    - free course → allowed
    - paid course not owned (no user_course row) → /course/<slug> (buy)
    - owned but expired (DurationLong≠0 && real end_period < now) → /course/<slug> (renew)
    - else → play. Also writes users.last_open = course.id (as the original did).
-->
<template>
    <main class="pd" :class="{ 'is-ready': ready }">
        <div v-if="loading" class="pd-wrap pd-load">Загрузка…</div>
        <div v-else-if="authError" class="pd-wrap pd-load" role="alert">
            <p>Не удалось подтвердить вход. Проверьте соединение и повторите попытку.</p>
            <button type="button" class="pd-btn" @click="load">Повторить</button>
        </div>
        <div v-else-if="!course" class="pd-wrap pd-load">
            <p>Курс не найден.</p>
            <a href="/" class="pd-btn">На главную</a>
        </div>

        <section v-else class="pd-section">
            <div class="pd-wrap">
                <div class="pd-head" data-reveal>
                    <a href="/" class="pd-back">
                        <svg viewBox="0 0 24 24" class="pd-ic" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
                        Мои курсы
                    </a>
                    <h1 class="pd-head__title">{{ course.Title }}</h1>
                    <div class="pd-head__meta">
                        <a v-if="author" class="pd-author" :href="`/profile_page?user=${author.id}`">
                            <img v-if="author.Photo" :src="author.Photo" :alt="author.Name" /><span v-else class="pd-author__i">{{ initials(author.Name) }}</span>
                            <b>{{ author.Name }}</b>
                        </a>
                        <span v-if="ratingAvg" class="pd-rate">
                            <svg viewBox="0 0 24 24" class="pd-star" aria-hidden="true"><path d="M12 2l3 6.5 7 .9-5 4.8 1.3 7L12 18l-6.6 3.2L6.7 14l-5-4.8 7-.9z"/></svg>
                            {{ ratingAvg }}
                        </span>
                    </div>
                </div>

                <div class="pd-player" data-reveal>
                    <!-- video -->
                    <div class="pd-video">
                        <div v-if="lessonsLoading || lessonsLoadFailed" class="pd-video__loading">
                            <span role="status">{{ lessonsLoading ? 'Загрузка уроков…' : 'Не удалось загрузить уроки.' }}</span>
                            <div v-if="lessonsLoadFailed" class="pd-video__loading-actions">
                                <button type="button" class="pd-video__retry" @click="loadLessons()">Повторить загрузку</button>
                            </div>
                        </div>
                        <template v-else-if="currentLesson && currentLesson.video_id">
                            <template v-if="videoStarted">
                                <!-- Нативный <video> для VOD — ТОЛЬКО за флагом (?vod=1 / localStorage 'mg_vod'); при любом сбое автооткат на iframe ниже. -->
                                <!-- Готовность = loadedmetadata | loadeddata | canplay (на iOS Safari по мобильным данным loadeddata/canplay до play могут не прийти — loadedmetadata приходит). preload=metadata. -->
                                <video v-if="useNative" :key="`vod-${currentLesson.id}-${videoReload}`" :src="nativeSrc" class="pd-video__el" controls playsinline preload="metadata" autoplay
                                       @loadedmetadata="onNativeLoaded" @loadeddata="onNativeLoaded" @canplay="onNativeLoaded" @error="onNativeError"></video>
                                <!-- iframe монтируем ТОЛЬКО если нативный путь НЕ используется: флаг выключен или произошёл откат (vodFailed).
                                     Пока флаг включён и идёт resolve/ещё нет nativeSrc — iframe НЕ трогаем (иначе параллельно ходит на video.meetgu.ru
                                     и его @load может погасить таймеры/исказить тест); в это время показывается спиннер ниже. -->
                                <iframe v-else-if="!vodNativeOn || vodFailed" :key="`${currentLesson.id}-${videoReload}`" :src="videoUrl" title="Урок" frameborder="0" allowfullscreen allow="autoplay; fullscreen; picture-in-picture" @load="onVideoLoaded"></iframe>
                                <!-- Until the embed fires @load (it can stall on some mobile networks — observed on MTS LTE,
                                     where the embed hangs but the direct PeerTube page still opens), show a spinner, a retry
                                     (re-mounts the iframe), and a direct-watch link so the player is never a silent blank box. -->
                                <div v-if="!videoLoaded" class="pd-video__loading">
                                    <span class="pd-video__spinner" aria-hidden="true"></span>
                                    <span class="pd-video__loading-txt">Видео загружается…</span>
                                    <span class="pd-video__loading-actions">
                                        <button type="button" class="pd-video__retry" @click="reloadVideo">Обновить</button>
                                        <a :href="watchUrl" target="_blank" rel="noopener" class="pd-video__fallback">Открыть напрямую</a>
                                    </span>
                                </div>
                            </template>
                            <button v-else type="button" class="pd-video__poster" @click="startVideo" aria-label="Смотреть урок">
                                <img v-if="posterUrl" :src="posterUrl" alt="" />
                                <span class="pd-video__play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></span>
                            </button>
                        </template>
                        <div v-else class="pd-video__empty">Видео урока недоступно</div>
                    </div>

                    <!-- lessons -->
                    <aside class="pd-lessons">
                        <h2 class="pd-lessons__title">Уроки курса</h2>
                        <ul class="pd-lessons__list">
                            <li v-for="(l, i) in lessons" :key="l.id">
                                <button type="button" class="pd-lesson" :class="{ 'is-on': l.id === currentLessonId }" @click="selectLesson(l.id)">
                                    <span class="pd-lesson__n">{{ i + 1 }}</span>
                                    <span class="pd-lesson__name">{{ l.Title || `Урок ${i + 1}` }}</span>
                                    <svg v-if="l.File" viewBox="0 0 24 24" class="pd-ic pd-lesson__file" aria-hidden="true"><path d="M14 3v5h5M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/></svg>
                                </button>
                            </li>
                        </ul>
                        <p v-if="!lessonsLoading && !lessonsLoadFailed && !lessons.length" class="pd-lessons__empty">В этом курсе пока нет уроков.</p>
                    </aside>
                </div>

                <!-- lesson description + material -->
                <div v-if="currentLesson && (currentLesson.Descr || currentLesson.File)" class="pd-lessoninfo" data-reveal>
                    <p v-if="currentLesson.Descr" class="pd-lessoninfo__descr">{{ currentLesson.Descr }}</p>
                    <a v-if="currentLesson.File" class="pd-btn pd-btn--ghost" :href="currentLesson.File" target="_blank" rel="noopener noreferrer" download>
                        <svg viewBox="0 0 24 24" class="pd-ic" aria-hidden="true"><path d="M12 3v12m0 0l-4-4m4 4l4-4M5 21h14"/></svg>
                        Скачать материал
                    </a>
                </div>

                <!-- Конспект курса (cheatsheet) — секция рендерится ТОЛЬКО если RPC вернул данные
                     (null → ни заголовка, ни пустых табов). Табы без содержимого скрыты. -->
                <section v-if="cheatsheet" class="pd-cheat">
                    <div class="pd-cheat__head">
                        <h2 class="pd-cheat__title">Конспект курса</h2>
                        <span v-if="cheatsheet.status === 'draft'" class="pd-cheat__draft">Черновик: виден только вам</span>
                    </div>
                    <div class="pd-cheat__tabs" role="tablist">
                        <button
                            v-for="t in cheatTabs" :key="t.key" type="button" role="tab"
                            class="pd-cheat__tab" :class="{ 'is-on': activeCheatTab === t.key }"
                            :aria-selected="activeCheatTab === t.key" @click="activeCheatTab = t.key"
                        >{{ t.label }}</button>
                    </div>
                    <div class="pd-cheat__list">
                        <article v-for="(b, i) in activeCheatBlocks" :key="i" class="pd-cheat__block">
                            <h3 class="pd-cheat__bt">{{ b.title }}</h3>
                            <!-- body санитайзится (marked → DOMPurify, тег a запрещён, ALLOWED_ATTR пуст) до присвоения -->
                            <div class="pd-cheat__md" v-html="b.html"></div>
                            <p v-if="b.lesson" class="pd-cheat__lesson">Урок: {{ b.lesson }}</p>
                        </article>
                    </div>
                </section>

                <!-- reviews: write a rating + optional comment, then existing reviews -->
                <section class="pd-reviews" data-reveal>
                    <h2 class="pd-reviews__title">{{ myRating ? 'Ваш отзыв о курсе' : 'Оставьте отзыв о курсе' }}</h2>
                    <div class="pd-rform">
                        <div class="pd-stars" role="radiogroup" aria-label="Ваша оценка">
                            <button
                                v-for="n in 5" :key="n" type="button" class="pd-stars__b"
                                :class="{ on: n <= (hoverRating || formRating) }"
                                role="radio" :aria-checked="n === formRating" :aria-label="`${n} из 5`"
                                @click="formRating = n" @mouseenter="hoverRating = n" @mouseleave="hoverRating = 0">
                                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l3 6.5 7 .9-5 4.8 1.3 7L12 18l-6.6 3.2L6.7 14l-5-4.8 7-.9z"/></svg>
                            </button>
                        </div>
                        <textarea
                            v-model="formText" class="pd-rform__text" rows="3" maxlength="1500"
                            placeholder="Поделитесь впечатлением о курсе"></textarea>
                        <div class="pd-rform__foot">
                            <button type="button" class="pd-btn" :disabled="!formRating || submitting" @click="submitReview">
                                {{ submitting ? 'Сохраняем…' : (myRating ? 'Обновить отзыв' : 'Отправить отзыв') }}
                            </button>
                            <span v-if="justSaved" class="pd-rform__ok">Спасибо! Отзыв сохранён.</span>
                            <span v-if="reviewError" class="pd-rform__err">{{ reviewError }}</span>
                        </div>
                    </div>

                    <ul v-if="reviews.length" class="pd-rlist">
                        <li v-for="(r, i) in reviews" :key="i" class="pd-rev">
                            <img v-if="r.photo" :src="r.photo" :alt="r.name" class="pd-rev__ph" />
                            <span v-else class="pd-rev__ph pd-rev__ph--i">{{ initials(r.name) }}</span>
                            <div class="pd-rev__body">
                                <div class="pd-rev__top">
                                    <b class="pd-rev__name">{{ r.name || 'Новый пользователь' }}</b>
                                    <span v-if="ratingByUser[r.user_id]" class="pd-rev__stars" :aria-label="`Оценка ${ratingByUser[r.user_id]} из 5`">
                                        <svg v-for="n in 5" :key="n" viewBox="0 0 24 24" :class="{ on: n <= ratingByUser[r.user_id] }" aria-hidden="true"><path d="M12 2l3 6.5 7 .9-5 4.8 1.3 7L12 18l-6.6 3.2L6.7 14l-5-4.8 7-.9z"/></svg>
                                    </span>
                                    <time v-if="r.date" class="pd-rev__date">{{ fmtDate(r.date) }}</time>
                                </div>
                                <p class="pd-rev__text">{{ r.comment }}</p>
                            </div>
                        </li>
                    </ul>
                </section>

                <div class="pd-foot" data-reveal>
                    <a href="/" class="pd-btn pd-btn--ghost">Вернуться</a>
                    <a v-if="author && myId && author.id !== myId" class="pd-btn" :href="`/chats?user=${author.id}`">Написать куратору</a>
                    <button v-if="certReady" type="button" class="pd-btn" :disabled="certBusy" @click="downloadCertificate">
                        {{ certBusy ? 'Готовим PDF…' : 'Сертификат о прохождении' }}
                    </button>
                </div>

                <!-- Offscreen certificate node captured by html2canvas → jsPDF (client-side). -->
                <div v-if="certReady" aria-hidden="true" style="position: fixed; left: -100000px; top: 0; pointer-events: none;">
                    <CourseCertificate
                        ref="certEl"
                        :name="me.Name"
                        :course="course.Title"
                        :issuer="author.Name"
                        :issuerLogo="author.Photo || ''"
                        :date="certDate()"
                        :certNo="certNo"
                    />
                </div>
            </div>
        </section>
    </main>
</template>

<script setup>
import { tracePage } from '@/_front/chrome/sessionDiagnostic.js';

import { ref, computed, onMounted, onBeforeUnmount, nextTick } from 'vue';
import { useRoute } from 'vue-router';
import { getSupabase } from '@/_front/chrome/headerAccount.js';
import { ownsCourse } from '@/_front/course/coursesApi.js';
import { embedUrl } from '@/_front/streams/peertubeLive.js';
import { logClientEvent } from '@/_front/chrome/errorLogger.js';
import { guardedTimeout } from '@/_front/chrome/freezeGuard.js';
import CourseCertificate from '@/_front/course/CourseCertificate.vue';
import { certNumber, certDate, downloadCertificatePdf, certFilename } from '@/_front/course/certificate.js';

const PEERTUBE = 'https://video.meetgu.ru';
// Постепенное включение нативного VOD-плеера: % залогиненных (ТОЛЬКО iOS/Safari), стабильный бакет по user_id.
// 0 = выключить нативный плеер для всех (кроме явного ?vod=1); 100 = всем iOS/Safari. Общий рубильник фичи.
const VOD_ROLLOUT_PCT = 100;
const route = useRoute();
let sb = null;

const myId = ref(null);
const me = ref(null);
const loading = ref(true);
const authError = ref(false);
const ready = ref(false);
const course = ref(null);
const author = ref(null);
const userCourseId = ref(null); // seed for the certificate № (fallback: course+user for free courses)
const certEl = ref(null);       // CourseCertificate instance → .root DOM node for html2canvas
const certBusy = ref(false);
const lessons = ref([]);
const lessonsLoading = ref(false);
const lessonsLoadFailed = ref(false);
const currentLessonId = ref(null);
const videoStarted = ref(false);
const videoLoaded = ref(false);   // iframe fired @load — until then show a spinner (slow/stalled PeerTube embed on mobile)
const videoReload = ref(0);       // bumping this re-mounts the iframe (the «Обновить» retry)
const posterUrl = ref('');

// ── Конспект курса (cheatsheet) ─────────────────────────────────────────────
// cheatsheet = null (нет данных/нет доступа → секция не рендерится) ИЛИ
// { status, rendered: { algorithms:[{title,html,lesson}], faq:[...], apply:[...] } }.
const cheatsheet = ref(null);
const activeCheatTab = ref(null);
const CHEAT_TABS = [
    { key: 'algorithms', label: 'Алгоритмы' },
    { key: 'faq', label: 'Частые вопросы' },
    { key: 'apply', label: 'Как применять' },
    { key: 'glossary', label: 'Словарь' },
];
// показываем только непустые табы («Алгоритмы» скрывается, если пусто — и остальные тоже)
const cheatTabs = computed(() => {
    const r = cheatsheet.value?.rendered;
    return r ? CHEAT_TABS.filter((t) => (r[t.key] || []).length > 0) : [];
});
const activeCheatBlocks = computed(() => cheatsheet.value?.rendered?.[activeCheatTab.value] || []);

// review form
const formRating = ref(0);
const hoverRating = ref(0);
const formText = ref('');
const submitting = ref(false);
const justSaved = ref(false);
const reviewError = ref('');

const currentLesson = computed(() => lessons.value.find((l) => l.id === currentLessonId.value) || null);
const videoUrl = computed(() => (currentLesson.value?.video_id ? embedUrl(currentLesson.value.video_id, { autoplay: true }) : ''));
// Direct PeerTube watch page — fallback link when the embedded player is slow/stalled (e.g. a
// throttled mobile carrier or a cold PeerTube embed render), so the user isn't stuck on a blank box.
const watchUrl = computed(() => (currentLesson.value?.video_id ? `${PEERTUBE}/w/${encodeURIComponent(currentLesson.value.video_id)}` : ''));

// --- VOD: нативный <video> через same-origin /vod/ ---
// По умолчанию нативный плеер постепенно включается для VOD_ROLLOUT_PCT% залогиненных ТОЛЬКО на iOS/Safari
// (стабильный бакет по хэшу user_id — одинаков между заходами). Остальные и все не-iOS → iframe-embed.
// ?vod=1 / ?vod=0 и localStorage имеют приоритет над бакетом. При любом сбое нативного пути → откат на iframe.
const VOD = '/vod'; // nginx same-origin прокси на PeerTube (public media с диска, api на локальный backend)
// Стабильный бакет 0..99 по user_id (НЕ рандом на каждый визит).
function rolloutBucket(uid) {
    const s = String(uid || ''); let h = 0;
    for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) >>> 0;
    return h % 100;
}
function isIosSafari() {
    const ua = navigator.userAgent || '';
    const iOS = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && typeof document !== 'undefined' && 'ontouchend' in document); // iPadOS маскируется под Mac
    const safari = /^((?!chrome|crios|fxios|android|edg|opr).)*safari/i.test(ua);
    return iOS && safari;
}
// Явный приоритет (?vod / localStorage), затем бакет (включён рубильник, залогинен, iOS/Safari, в пределах %).
function resolveVodNative(uid) {
    try {
        const q = new URLSearchParams(window.location.search).get('vod');
        if (q === '1') { try { localStorage.setItem('mg_vod', '1'); } catch (_) { /* noop */ } return true; }
        if (q === '0') { try { localStorage.setItem('mg_vod', '0'); } catch (_) { /* noop */ } return false; }
        const ls = (() => { try { return localStorage.getItem('mg_vod'); } catch (_) { return null; } })();
        if (ls === '1') return true;
        if (ls === '0') return false;
    } catch (_) { /* noop */ }
    if (VOD_ROLLOUT_PCT <= 0) return false;      // общий рубильник выключен
    if (!uid || !isIosSafari()) return false;    // гость / не-iOS-Safari → iframe
    return rolloutBucket(uid) < VOD_ROLLOUT_PCT; // стабильный % бакет
}
const vodNativeOn = ref(resolveVodNative(null)); // override-путь сразу; бакет досчитается после получения user_id
const rolloutBucketVal = ref(null);              // 0..99 для логов (null, если uid неизвестен)
const nativeSrc = ref('');
const nativeKind = ref('');      // 'hls' | 'mp4'
const vodFailed = ref(false);    // сбой нативного плеера/источника → откат на iframe
const useNative = computed(() => vodNativeOn.value && !vodFailed.value && !!nativeSrc.value && !!currentLesson.value?.video_id);
const playerUsed = () => (useNative.value ? 'native' : 'iframe');
function toVod(url) { return typeof url === 'string' ? url.replace(/^https?:\/\/video\.meetgu\.ru/i, VOD) : ''; }
function canHlsNative() { try { return !!document.createElement('video').canPlayType('application/vnd.apple.mpegurl'); } catch (_) { return false; } }
// Берём media-URL через same-origin /vod/api/v1/videos/<id>. Safari → HLS master.m3u8; иначе → web-video mp4.
// hls.js НЕ добавляем: если только HLS и браузер его не умеет — откат на iframe (без новой зависимости).
async function resolveNativeSrc(videoId) {
    nativeSrc.value = ''; nativeKind.value = '';
    try {
        const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 8000);
        const res = await fetch(`${VOD}/api/v1/videos/${encodeURIComponent(videoId)}`, { cache: 'no-store', signal: ctrl.signal });
        clearTimeout(t);
        if (!res.ok) throw new Error('meta_' + res.status);
        const d = await res.json();
        const hls = (d.streamingPlaylists || []).map((p) => p && p.playlistUrl).find(Boolean);
        const mp4 = []
            .concat((d.files || []).map((f) => f && f.fileUrl))
            .concat((d.streamingPlaylists || []).flatMap((p) => ((p && p.files) || []).map((f) => f && f.fileUrl)))
            .find((u) => typeof u === 'string' && u.endsWith('.mp4'));
        if (videoId !== currentLesson.value?.video_id) return false; // урок переключили, пока грузили
        if (canHlsNative() && hls) { nativeSrc.value = toVod(hls); nativeKind.value = 'hls'; }
        else if (mp4) { nativeSrc.value = toVod(mp4); nativeKind.value = 'mp4'; }
        else throw new Error('no_playable_source');
        return true;
    } catch (_) {
        vodFailed.value = true; // метаданные/источник недоступны → iframe (просмотр не ломаем)
        return false;
    }
}
const ratingAvg = computed(() => {
    const r = course.value?.rating;
    if (!Array.isArray(r) || !r.length) return '';
    // rating entries are {user_id, rating} objects (same shape CoursePage reads), not bare numbers.
    const vals = r.map((it) => Number(it?.rating ?? it?.value ?? it ?? 0)).filter((n) => Number.isFinite(n) && n > 0);
    if (!vals.length) return '';
    return (Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100).toString().replace('.', ',');
});

// the current user's own rating (rating is one-per-user, upsert), 0 if not rated yet
const myRating = computed(() => {
    const r = course.value?.rating;
    if (!Array.isArray(r)) return 0;
    const mine = r.find((x) => x?.user_id === myId.value);
    return mine ? Number(mine.rating) || 0 : 0;
});
// existing comments, newest first
const reviews = computed(() => {
    const c = course.value?.comment;
    if (!Array.isArray(c)) return [];
    return c.filter((x) => x && x.comment).slice().sort((a, b) => new Date(b?.date || 0) - new Date(a?.date || 0));
});
// star grade per author (matched by user_id) so a review card can show its rating
const ratingByUser = computed(() => {
    const m = {};
    for (const r of (course.value?.rating || [])) if (r?.user_id != null) m[r.user_id] = Number(r.rating ?? 0);
    return m;
});

function initials(name) {
    const p = (name || '').split(/\s+/).filter(Boolean);
    return ((p[0]?.[0] || '') + (p[1]?.[0] || '')).toUpperCase() || '·';
}
function courseHref() { return `/course/${course.value.slug || course.value.id}`; }
function fmtDate(d) {
    try { return new Date(d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }); }
    catch (e) { return ''; }
}

// Participation certificate (Variant A: any owner with valid access — access is the page's precondition).
// Deterministic № from the user_course id (fallback: course+user for free courses). Client-side PDF.
const certSeed = computed(() => userCourseId.value || `${course.value?.id || ''}${myId.value || ''}`);
const certNo = computed(() => certNumber(certSeed.value));
// Need a real learner name + an issuer (course author) to issue a meaningful certificate.
const certReady = computed(() => !!(course.value && me.value?.Name && author.value));
async function downloadCertificate() {
    if (certBusy.value || !certReady.value) return;
    certBusy.value = true;
    try {
        await nextTick();
        await downloadCertificatePdf(certEl.value?.root, certFilename(course.value.Title));
    } finally {
        certBusy.value = false;
    }
}

// Submit a review: rating is upserted per user (one entry), a non-empty comment is appended.
// Mirrors the WeWeb original's shape; re-reads the arrays right before writing to shrink the
// read-modify-write window (RLS is off, so there's no server-side merge).
async function submitReview() {
    if (!formRating.value || submitting.value || !sb || !course.value) return;
    submitting.value = true; reviewError.value = ''; justSaved.value = false;
    try {
        const { data: fresh, error: readErr } = await sb.from('course').select('rating, comment').eq('id', course.value.id).limit(1);
        if (readErr) throw readErr;
        const cur = fresh?.[0] || {};
        const rating = Array.isArray(cur.rating) ? cur.rating.slice() : [];
        const comment = Array.isArray(cur.comment) ? cur.comment.slice() : [];
        const now = new Date().toISOString();
        const rEntry = { user_id: myId.value, rating: formRating.value, date: now };
        const ri = rating.findIndex((x) => x?.user_id === myId.value);
        if (ri >= 0) rating[ri] = rEntry; else rating.push(rEntry);
        const text = formText.value.trim();
        if (text) comment.push({ user_id: myId.value, name: me.value?.Name || 'Новый пользователь', photo: me.value?.Photo || null, comment: text, date: now });
        const { error } = await sb.from('course').update({ rating, comment }).eq('id', course.value.id);
        if (error) throw error;
        course.value = { ...course.value, rating, comment };
        formText.value = '';
        justSaved.value = true;
        setTimeout(() => { justSaved.value = false; }, 4000);
    } catch (e) {
        reviewError.value = 'Не удалось сохранить отзыв. Попробуйте ещё раз.';
    } finally {
        submitting.value = false;
    }
}

// day-granularity compare (mirrors the WeWeb gate's formatDate(...,"DD.MM.YY") equality test)
function sameDay(a, b) { const x = new Date(a), y = new Date(b); return x.toDateString() === y.toDateString(); }

// Fetch + sanitize конспекта. Чтение строго через SECURITY DEFINER RPC get_cheatsheet:
// автор/админ видят любой статус (в т.ч. draft), купившие/бесплатные — только 'reviewed'; иначе null.
// marked + DOMPurify подключаются ЛЕНИВО (только когда конспект есть). Тег a запрещён, ALLOWED_ATTR пуст.
async function loadCheatsheet(courseId) {
    try {
        const { data, error } = await sb.rpc('get_cheatsheet', { p_course_id: courseId });
        if (error || !data || !data.sections) return;                 // null → секцию не показываем
        const sec = data.sections;
        const keys = ['algorithms', 'faq', 'apply', 'glossary'];
        if (!keys.some((k) => (sec[k] || []).length)) return;         // всё пусто → не показываем
        const [markedMod, purifyMod] = await Promise.all([import('marked'), import('dompurify')]);
        const marked = markedMod.marked || markedMod.default;
        const purify = purifyMod.default || purifyMod;
        const SAN = {
            ALLOWED_TAGS: ['p', 'br', 'ul', 'ol', 'li', 'strong', 'em', 'b', 'i', 'code', 'blockquote', 'h4', 'h5'],
            ALLOWED_ATTR: [],
            FORBID_TAGS: ['a', 'img', 'script', 'style', 'iframe'],
        };
        const render = (blocks) => (blocks || []).map((b) => ({
            title: b.title || '',
            lesson: b.lesson || '',
            html: purify.sanitize(marked.parse(b.body || ''), SAN),
        }));
        const rendered = { algorithms: render(sec.algorithms), faq: render(sec.faq), apply: render(sec.apply), glossary: render(sec.glossary) };
        cheatsheet.value = { status: data.status, rendered };
        activeCheatTab.value = keys.find((k) => rendered[k].length) || null;
    } catch (e) {
        /* конспект не критичен для страницы — молча не показываем */
    }
}

async function load() {
    return tracePage('MyCoursePage', () => loading.value, async (__mgTrace) => {
    loading.value = true;
    authError.value = false;
    sb = getSupabase();
    // The profile snapshot can still be empty while the SDK restores auth-v2.
    // Confirm identity through that same SDK before deciding this visitor is a guest.
    try {
        if (!sb?.auth) throw new Error('Auth unavailable');
        const { data, error } = await __mgTrace.wait(0, () => sb.auth.getSession());
        if (error) throw error;
        const session = data?.session;
        if (!session) { window.location.href = '/login'; return; }
        if (!session.user?.id || !session.access_token || !(Number(session.expires_at) * 1000 > Date.now())) {
            throw new Error('Session not confirmed');
        }
        myId.value = session.user.id;
    } catch (_) {
        myId.value = null;
        authError.value = true;
        loading.value = false;
        return;
    }
    // Постепенное включение нативного VOD-плеера: пересчитываем после получения user_id (стабильный бакет).
    rolloutBucketVal.value = myId.value ? rolloutBucket(myId.value) : null;
    vodNativeOn.value = resolveVodNative(myId.value);
    const courseId = route.query.course || '';

    if (!sb || !courseId) { loading.value = false; __mgTrace.ready(); return; }

    const { data } = await __mgTrace.wait(1, () => (sb.from('course')
        .select('id, "Title", "Less_Id", "Free", "DurationLong", owner, slug, rating, comment, video_id')
        .eq('id', courseId).limit(1)));
    course.value = data?.[0] || null;
    if (!course.value) { loading.value = false; __mgTrace.ready(); return; }

    // ── access gate (RLS off — frontend is the only guard) ───────────────
    if (!course.value.Free) {
        const { data: uc } = await __mgTrace.wait(2, () => (sb.from('user_course').select('id, buy, end_period, created_at').eq('course', course.value.id).eq('user', myId.value).limit(1)));
        const row = uc?.[0];
        if (!row) { window.location.href = courseHref(); return; }   // paid + not owned → buy page
        userCourseId.value = row.id;
        // expired: time-limited access (DurationLong≠0), a real end_period (≠ created_at) in the past
        const dur = Number(course.value.DurationLong || 0);
        if (dur !== 0 && row.end_period && !sameDay(row.end_period, row.created_at) && new Date(row.end_period) < new Date()) {
            window.location.href = courseHref(); return;             // expired → renew page
        }
    }

    document.title = `${course.value.Title} — МитГуру`;
    // fire-and-forget, but MUST adopt the thenable so the request is actually sent — a bare supabase
    // builder is lazy and never executes without await/.then (this is why last_open never updated here).
    Promise.resolve(sb.from('users').update({ last_open: course.value.id }).eq('id', myId.value))
        .then(null, (e) => { try { console.warn('[home] last_open update failed', e); } catch (_) { /* noop */ } });

    // current user (name/photo stamped into a comment) + prefill the star input with their existing grade
    const { data: meRow } = await __mgTrace.wait(3, () => (sb.from('users').select('"Name", "Photo"').eq('id', myId.value).limit(1)));
    me.value = meRow?.[0] || null;
    if (myRating.value) formRating.value = myRating.value;

    // author + lessons (in the course's Less_Id order)
    if (course.value.owner) {
        const { data: au } = await __mgTrace.wait(4, () => (sb.from('users').select('id, "Name", "Photo"').eq('id', course.value.owner).limit(1)));
        author.value = au?.[0] || null;
    }
    await loadLessons((query) => __mgTrace.wait(5, query));

    loading.value = false; __mgTrace.ready();
    await __mgTrace.wait(6, () => (nextTick()));
    ready.value = true;

    // Конспект — фоном, не блокирует отрисовку страницы (и marked/DOMPurify грузятся лениво).
    loadCheatsheet(course.value.id);

    });
}

async function loadLessons(wait = (query) => query()) {
    const lids = course.value.Less_Id || [];
    if (!lids.length || lessonsLoading.value) return;

    lessonsLoading.value = true;
    lessonsLoadFailed.value = false;
    try {
        const { data: ls, error } = await wait(() => sb.from('lessons').select('id, "Title", "Descr", "File", video_id, ban_list').in('id', lids));
        if (error) throw error;
        const byId = Object.fromEntries((ls || []).map((l) => [l.id, l]));
        // Enforce per-lesson bans: a user in a lesson's ban_list must NOT see it (the WeWeb viewer did
        // `not(contains(ban_list, user.id))`). Skipping this was an access regression — banned users
        // regained the content they'd been removed from.
        lessons.value = lids
            .map((lid) => byId[lid])
            .filter(Boolean)
            .filter((l) => !(Array.isArray(l.ban_list) && l.ban_list.includes(myId.value)));
    } catch {
        lessonsLoadFailed.value = true;
        return;
    } finally {
        lessonsLoading.value = false;
    }
    if (!currentLesson.value && lessons.value.length) selectLesson(lessons.value[0].id);
}

// Stall watchdog: if the embed iframe hasn't fired @load within VIDEO_STALL_MS after the user hit
// play, log a `video_load_timeout` to client_error_log (video url in the message; user_agent + the
// course url + user_id are captured by the logger). Gives us real numbers on how many people the
// PeerTube embed stalls for; the carrier can be recovered afterwards by matching user_id+time to
// the nginx access log (client_error_log itself has no IP).
const VIDEO_STALL_MS = 15000;
let stallTimer = null;
// Silent one-shot auto-retry: if the embed iframe hasn't fired @load within AUTO_RETRY_MS, re-mount it
// once (new :key → fresh connection attempt) WITHOUT resetting the 15s stall clock — so the original
// video_load_timeout / spinner behaviour still fires at 15s if the retry also fails. No UI, no telemetry
// type yet (video_auto_retry is NOT in the client_error_log whitelist — see report for the proposal).
const AUTO_RETRY_MS = 7000;
let autoRetryTimer = null;
let autoRetried = false;
let videoStartTs = 0;       // performance.now() at play — to measure ms-to-retry
let autoRetryAtMs = null;   // ms from play to the auto-retry fire (carried into both telemetry events)
const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
// Network info from the Network Information API (not on Safari/iOS — then it's just absent).
function netInfo() {
    const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    return c ? { conn: c.type || null, eff: c.effectiveType || null } : {};
}
// Probe the PeerTube host directly (no-cors, 5s cap). `ok` = host reachable → the stall is inside the
// embed/iframe; `error`/`timeout` = the video host itself isn't reachable on this connection. This is
// what separates «host недоступен» from «проблема внутри iframe» in the logged event.
// Проба к ДРУГОМУ хосту (video.meetgu.ru), обычно по новому соединению. Возвращает {r, ms}.
async function probeVideoHost() {
    const t0 = performance.now();
    try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 5000);
        await fetch(`${PEERTUBE}/`, { mode: 'no-cors', cache: 'no-store', signal: ctrl.signal });
        clearTimeout(t);
        return { r: 'ok', ms: Math.round(performance.now() - t0) };
    } catch (e) {
        return { r: e && e.name === 'AbortError' ? 'timeout' : 'error', ms: Math.round(performance.now() - t0) };
    }
}
// Зеркало, но к НАШЕМУ origin (/_l → 204): запрос по УЖЕ ОТКРЫТОМУ соединению к app.meetgu.ru.
async function probeAppHost() {
    const t0 = performance.now();
    try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 5000);
        await fetch('/_l?t=app_probe&m=reused-conn', { cache: 'no-store', signal: ctrl.signal });
        clearTimeout(t);
        return { r: 'ok', ms: Math.round(performance.now() - t0) };
    } catch (e) {
        return { r: e && e.name === 'AbortError' ? 'timeout' : 'error', ms: Math.round(performance.now() - t0) };
    }
}
function armStall() {
    if (stallTimer) stallTimer.clear();
    // guardedTimeout: if the tab was frozen (iOS suspend) during the 15s window, re-arm once instead
    // of firing a false video_load_timeout on wake.
    stallTimer = guardedTimeout(async () => {
        if (videoLoaded.value) return;
        const [v, a] = await Promise.all([probeVideoHost(), probeAppHost()]);
        if (videoLoaded.value) return; // loaded during the 5s probe → not a real stall, don't log
        logClientEvent('video_load_timeout', useNative.value ? nativeSrc.value : videoUrl.value, {
            lesson: currentLesson.value?.id || null,
            player: playerUsed(), rollout_bucket: rolloutBucketVal.value, kind: nativeKind.value || 'iframe', attempt: autoRetried ? 2 : 1,
            probe: v.r, probe_ms: v.ms, probe_host: v.r,
            app_probe: a.r, app_probe_ms: a.ms, app_probe_conn: 'reused-same-origin', probe_app: a.r,
            ...netInfo(),
        });
        // Нативный плеер не поднялся за 15с → АВТООТКАТ на iframe (у него свой watchdog со свежим окном).
        if (useNative.value && !videoLoaded.value) {
            vodFailed.value = true;
            autoRetried = false; autoRetryAtMs = null; videoStartTs = nowMs();
            videoReload.value += 1;
            armStall(); armAutoRetry();
        }
    }, VIDEO_STALL_MS, { label: 'video_load_timeout', onRearm: (i) => logClientEvent('timer_rearmed', `${i.label} rearm`, i) });
}
// One silent auto-retry at AUTO_RETRY_MS: re-mount the iframe once if it hasn't loaded, leaving the
// 15s stall timer untouched (so prior behaviour still triggers at 15s). guardedTimeout → freeze-safe.
function armAutoRetry() {
    if (autoRetryTimer) autoRetryTimer.clear();
    autoRetryTimer = guardedTimeout(() => {
        if (videoLoaded.value || autoRetried) return;
        autoRetried = true;
        autoRetryAtMs = Math.round(nowMs() - videoStartTs);
        logClientEvent('video_auto_retry', useNative.value ? nativeSrc.value : videoUrl.value, {
            lesson: currentLesson.value?.id || null, embed: currentLesson.value?.video_id || null,
            player: playerUsed(), rollout_bucket: rolloutBucketVal.value, kind: nativeKind.value || 'iframe', attempt: 1, fresh_conn: true, ms: autoRetryAtMs,
        });
        videoLoaded.value = false;
        videoReload.value += 1; // bump :key → свежее соединение (iframe или <video>); armStall не трогаем → 15с-часы целы
    }, AUTO_RETRY_MS, { label: 'video_auto_retry', onRearm: (i) => logClientEvent('timer_rearmed', `${i.label} rearm`, i) });
}
function startVideo() {
    videoStarted.value = true;
    videoLoaded.value = false;
    autoRetried = false;
    autoRetryAtMs = null;
    videoStartTs = nowMs();
    vodFailed.value = false; nativeSrc.value = ''; nativeKind.value = '';
    // Нативный путь ЗА ФЛАГОМ: тянем источник через same-origin /vod/api (async). Успех → <video>; сбой → vodFailed → iframe.
    if (vodNativeOn.value && currentLesson.value?.video_id) resolveNativeSrc(currentLesson.value.video_id);
    armStall();
    armAutoRetry();
}
function onVideoLoaded() {
    videoLoaded.value = true;
    if (stallTimer) stallTimer.clear();
    if (autoRetryTimer) autoRetryTimer.clear();
    // if the player loaded only AFTER the one silent auto-retry, record that the retry rescued it
    if (autoRetried && autoRetryAtMs != null) {
        const msToOk = Math.max(0, Math.round(nowMs() - videoStartTs) - autoRetryAtMs);
        logClientEvent('video_auto_retry_ok', useNative.value ? nativeSrc.value : videoUrl.value, {
            lesson: currentLesson.value?.id || null, embed: currentLesson.value?.video_id || null,
            player: playerUsed(), rollout_bucket: rolloutBucketVal.value, kind: nativeKind.value || 'iframe', attempt: 2, fresh_conn: true,
            ms: autoRetryAtMs, ms_to_ok: msToOk,
        });
        autoRetryAtMs = null; // once
    }
}
// Нативные события <video> (loadeddata/canplay) = аналог @load у iframe.
function onNativeLoaded() { onVideoLoaded(); }
// Любой сбой нативного плеера (error) → лог video_load_timeout(player=native) + АВТООТКАТ на iframe (со своим watchdog).
function onNativeError() {
    if (stallTimer) stallTimer.clear();
    if (autoRetryTimer) autoRetryTimer.clear();
    logClientEvent('video_load_timeout', nativeSrc.value || videoUrl.value, {
        lesson: currentLesson.value?.id || null, player: 'native', rollout_bucket: rolloutBucketVal.value, kind: nativeKind.value || null,
        reason: 'native_error', attempt: autoRetried ? 2 : 1, ...netInfo(),
    });
    vodFailed.value = true;        // → монтируется iframe (useNative станет false)
    videoLoaded.value = false;
    autoRetried = false; autoRetryAtMs = null; videoStartTs = nowMs();
    videoReload.value += 1;        // свежий :key для iframe
    armStall(); armAutoRetry();    // watchdog теперь для iframe-пути (player=iframe)
}

function selectLesson(id) {
    if (stallTimer) stallTimer.clear();
    if (autoRetryTimer) autoRetryTimer.clear();
    autoRetried = false;
    currentLessonId.value = id;
    videoStarted.value = false;
    videoLoaded.value = false;
    posterUrl.value = '';
    loadPoster(currentLesson.value?.video_id);
}
// «Обновить» — re-mount the iframe (bump the :key) to retry a stalled/cold embed load.
function reloadVideo() {
    videoLoaded.value = false;
    videoReload.value += 1;
    // A manual reload is NOT the silent auto-retry — clear the markers so a load that follows it
    // isn't mis-attributed to video_auto_retry_ok.
    autoRetried = false;
    autoRetryAtMs = null;
    armStall();
}
onBeforeUnmount(() => { if (stallTimer) stallTimer.clear(); if (autoRetryTimer) autoRetryTimer.clear(); });
async function loadPoster(uuid) {
    if (!uuid) return;
    try {
        const res = await fetch(`${PEERTUBE}/api/v1/videos/${uuid}`);
        if (!res.ok) return;
        const d = await res.json();
        const p = d.thumbnailPath || d.previewPath;
        if (p && currentLesson.value?.video_id === uuid) posterUrl.value = `${PEERTUBE}${p}`;
    } catch (e) { /* no poster */ }
}

// Warm the TLS/TCP connection to the video host early (before the user clicks play) so the embed's
// first request doesn't pay DNS+TCP+TLS cold — the main cost when a mobile network stalls new
// connections. Idempotent; crossorigin because the embed is a cross-origin document.
function preconnectVideo() {
    try {
        if (typeof document === 'undefined' || document.querySelector('link[data-mg-preconnect-video]')) return;
        // NO crossorigin: the embed loads via an iframe NAVIGATION, not a CORS fetch — a crossorigin
        // preconnect warms a SEPARATE (CORS) connection pool the navigation won't reuse. Plain
        // preconnect (TCP+TLS) + dns-prefetch (DNS only, for clients that ignore preconnect).
        const pc = document.createElement('link');
        pc.rel = 'preconnect'; pc.href = PEERTUBE;
        pc.setAttribute('data-mg-preconnect-video', '1');
        const dp = document.createElement('link');
        dp.rel = 'dns-prefetch'; dp.href = PEERTUBE;
        dp.setAttribute('data-mg-preconnect-video', '1');
        document.head.appendChild(pc);
        document.head.appendChild(dp);
    } catch (e) { /* preconnect is best-effort */ }
}
onMounted(() => { ensureFonts(); preconnectVideo(); load(); });

function ensureFonts() {
    if (document.getElementById('pd-fonts')) return;
    const l = document.createElement('link');
    l.id = 'pd-fonts'; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600;700;800&display=swap';
    document.head.appendChild(l);
}
</script>

<style scoped>
.pd {
    --bg: #ffffff; --bg-tint: #f1f6fd; --surface: #ffffff;
    --ink: #091747; --ink-2: #5b6472; --ink-3: #98a0ad; --line: #e4e9f1;
    --blue: #2e70dd; --blue-soft: #5495f3; --blue-strong: #2360c6; --blue-ink: #1f5fc9; --blue-tint: #eaf1fe;
    --gold: #f0a641;
    --r-lg: 22px; --r-md: 14px; --r-pill: 999px;
    --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
    --shadow-sm: 0 4px 16px -8px rgba(9, 23, 71, 0.18); --shadow: 0 20px 50px -28px rgba(9, 23, 71, 0.32);
    --wrap: 1100px;
    background: var(--bg); color: var(--ink);
    font-family: 'Onest', system-ui, -apple-system, 'Segoe UI', sans-serif;
    font-size: 17px; line-height: 1.55; -webkit-font-smoothing: antialiased; overflow-x: hidden;
}
.pd *, .pd *::before, .pd *::after { box-sizing: border-box; }
.pd-wrap { width: 100%; max-width: var(--wrap); margin-inline: auto; padding-inline: 24px; }
.pd-ic { fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
[data-reveal] { opacity: 0; transform: translateY(16px); transition: opacity 0.5s var(--ease-out), transform 0.5s var(--ease-out); }
.pd.is-ready [data-reveal] { opacity: 1; transform: none; }
@media (prefers-reduced-motion: reduce) { [data-reveal] { opacity: 1; transform: none; transition: none; } }

.pd-section { padding: 34px 0 90px; }
.pd-load { padding: 90px 24px; text-align: center; color: var(--ink-2); }
.pd-load .pd-btn { margin-top: 14px; }

.pd-head { margin-bottom: 26px; }
.pd-back { display: inline-flex; align-items: center; gap: 4px; color: var(--ink-2); text-decoration: none; font-weight: 600; font-size: 0.92rem; }
.pd-back .pd-ic { width: 18px; height: 18px; }
.pd-back:hover { color: var(--blue-ink); }
.pd-head__title { margin: 14px 0 0; font-weight: 800; font-size: clamp(1.7rem, 3.6vw, 2.4rem); line-height: 1.1; letter-spacing: -0.025em; }
.pd-head__meta { display: flex; align-items: center; gap: 18px; margin-top: 16px; flex-wrap: wrap; }
.pd-author { display: inline-flex; align-items: center; gap: 9px; text-decoration: none; color: var(--ink); }
.pd-author img, .pd-author__i { width: 34px; height: 34px; border-radius: 50%; object-fit: cover; }
.pd-author__i { display: grid; place-items: center; background: var(--blue-tint); color: var(--blue-ink); font-weight: 700; font-size: 0.78rem; }
.pd-author b { font-weight: 600; font-size: 0.95rem; }
.pd-author:hover b { color: var(--blue-ink); }
.pd-rate { display: inline-flex; align-items: center; gap: 5px; font-weight: 700; }
.pd-rate .pd-star { width: 17px; height: 17px; fill: var(--gold); stroke: var(--gold); }

.pd-player { display: grid; grid-template-columns: 1fr 340px; gap: 22px; align-items: start; }
.pd-video { position: relative; width: 100%; aspect-ratio: 16 / 9; border-radius: var(--r-lg); overflow: hidden; background: #0b1e52; box-shadow: var(--shadow); }
.pd-video iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
.pd-video__el { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; display: block; background: #0b1e52; object-fit: contain; }
.pd-video__poster { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; padding: 0; cursor: pointer; background: #0b1e52; display: grid; place-items: center; }
.pd-video__poster img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.pd-video__play { position: relative; width: 72px; height: 72px; border-radius: 50%; background: rgba(255, 255, 255, 0.92); display: grid; place-items: center; box-shadow: 0 10px 30px -8px rgba(0, 0, 0, 0.5); transition: transform 0.16s var(--ease-out); }
.pd-video__play svg { width: 32px; height: 32px; fill: var(--blue); margin-left: 3px; }
@media (hover: hover) and (pointer: fine) { .pd-video__poster:hover .pd-video__play { transform: scale(1.08); } }
.pd-video__empty { position: absolute; inset: 0; display: grid; place-items: center; color: rgba(255, 255, 255, 0.7); font-size: 0.95rem; }
/* Loading overlay shown over the iframe until it fires @load (slow/stalled PeerTube embed on mobile). */
.pd-video__loading { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; background: #0b1e52; color: rgba(255, 255, 255, 0.85); text-align: center; padding: 20px; pointer-events: none; }
.pd-video__loading-actions { pointer-events: auto; display: flex; align-items: center; gap: 14px; margin-top: 2px; }
.pd-video__spinner { width: 38px; height: 38px; border-radius: 50%; border: 3px solid rgba(255, 255, 255, 0.25); border-top-color: #fff; animation: pd-video-spin 0.8s linear infinite; }
.pd-video__loading-txt { font-size: 0.95rem; }
.pd-video__retry { appearance: none; border: 1px solid rgba(255, 255, 255, 0.6); background: transparent; color: #fff; font: inherit; font-size: 0.9rem; font-weight: 600; padding: 7px 16px; border-radius: 999px; cursor: pointer; }
@media (hover: hover) and (pointer: fine) { .pd-video__retry:hover { background: rgba(255, 255, 255, 0.14); } }
.pd-video__fallback { color: #fff; font-size: 0.9rem; text-decoration: underline; opacity: 0.85; }
@media (hover: hover) and (pointer: fine) { .pd-video__fallback:hover { opacity: 1; } }
@keyframes pd-video-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .pd-video__spinner { animation-duration: 2s; } }

.pd-lessons { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-lg); padding: 18px; }
.pd-lessons__title { margin: 0 0 12px; font-weight: 800; font-size: 1.1rem; letter-spacing: -0.02em; }
.pd-lessons__list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.pd-lesson { display: flex; align-items: center; gap: 11px; width: 100%; text-align: left; border: 1px solid transparent; background: var(--bg-tint); border-radius: var(--r-md); padding: 11px 13px; cursor: pointer; font-family: inherit; color: var(--ink); transition: background 0.14s var(--ease-out), border-color 0.14s; }
@media (hover: hover) and (pointer: fine) { .pd-lesson:hover { background: #e7eefb; } }
.pd-lesson.is-on { background: var(--blue-tint); border-color: var(--blue-soft); }
.pd-lesson__n { flex: none; width: 24px; height: 24px; border-radius: 50%; background: var(--surface); border: 1px solid var(--line); display: grid; place-items: center; font-size: 0.78rem; font-weight: 700; color: var(--ink-2); }
.pd-lesson.is-on .pd-lesson__n { background: var(--blue); border-color: var(--blue); color: #fff; }
.pd-lesson__name { flex: 1; min-width: 0; font-size: 0.93rem; font-weight: 500; line-height: 1.3; }
.pd-lesson__file { width: 16px; height: 16px; color: var(--ink-3); flex: none; }
.pd-lessons__empty { color: var(--ink-3); font-size: 0.9rem; }

.pd-lessoninfo { margin-top: 22px; display: flex; flex-direction: column; align-items: flex-start; gap: 14px; }
.pd-lessoninfo__descr { margin: 0; color: var(--ink-2); font-size: 1rem; line-height: 1.6; max-width: 72ch; white-space: pre-wrap; }

/* reviews */
.pd-reviews { margin-top: 40px; padding-top: 30px; border-top: 1px solid var(--line); }
.pd-reviews__title { margin: 0 0 16px; font-weight: 800; font-size: 1.3rem; letter-spacing: -0.02em; }
.pd-rform { background: var(--bg-tint); border: 1px solid var(--line); border-radius: var(--r-lg); padding: 20px; }
.pd-stars { display: inline-flex; gap: 4px; }
.pd-stars__b { border: 0; background: none; padding: 2px; cursor: pointer; line-height: 0; }
.pd-stars__b svg { width: 30px; height: 30px; fill: #d7deea; transition: fill 0.12s var(--ease-out), transform 0.12s var(--ease-out); }
.pd-stars__b.on svg { fill: var(--gold); }
@media (hover: hover) and (pointer: fine) { .pd-stars__b:hover svg { transform: scale(1.12); } }
.pd-rform__text { display: block; width: 100%; margin-top: 14px; border: 1px solid var(--line); border-radius: var(--r-md); background: var(--surface); padding: 12px 14px; font-family: inherit; font-size: 0.98rem; color: var(--ink); resize: vertical; min-height: 68px; }
.pd-rform__text:focus { outline: none; border-color: var(--blue-soft); box-shadow: 0 0 0 3px var(--blue-tint); }
.pd-rform__text::placeholder { color: var(--ink-3); }
.pd-rform__foot { display: flex; align-items: center; gap: 14px; margin-top: 14px; flex-wrap: wrap; }
.pd-btn:disabled { opacity: 0.5; cursor: default; transform: none; }
.pd-rform__ok { color: var(--blue-ink); font-weight: 600; font-size: 0.92rem; }
.pd-rform__err { color: #de0030; font-weight: 600; font-size: 0.92rem; }

.pd-rlist { list-style: none; margin: 24px 0 0; padding: 0; display: flex; flex-direction: column; gap: 18px; }
.pd-rev { display: flex; gap: 13px; }
.pd-rev__ph { flex: none; width: 44px; height: 44px; border-radius: 50%; object-fit: cover; }
.pd-rev__ph--i { display: grid; place-items: center; background: var(--blue-tint); color: var(--blue-ink); font-weight: 700; font-size: 0.9rem; }
.pd-rev__body { flex: 1; min-width: 0; }
.pd-rev__top { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.pd-rev__name { font-weight: 700; font-size: 0.98rem; }
.pd-rev__stars { display: inline-flex; gap: 1px; }
.pd-rev__stars svg { width: 15px; height: 15px; fill: #d7deea; }
.pd-rev__stars svg.on { fill: var(--gold); }
.pd-rev__date { color: var(--ink-3); font-size: 0.84rem; }
.pd-rev__text { margin: 5px 0 0; color: var(--ink-2); font-size: 0.98rem; line-height: 1.55; white-space: pre-wrap; }

.pd-foot { display: flex; align-items: center; gap: 12px; margin-top: 30px; flex-wrap: wrap; }
.pd-btn { display: inline-flex; align-items: center; gap: 8px; border: none; border-radius: var(--r-pill); background: var(--blue); color: #fff; font-family: inherit; font-weight: 700; font-size: 0.96rem; padding: 12px 24px; cursor: pointer; text-decoration: none; transition: background 0.15s var(--ease-out), transform 0.15s var(--ease-out); }
.pd-btn .pd-ic { width: 18px; height: 18px; }
.pd-btn--ghost { background: var(--surface); color: var(--ink-2); border: 1px solid var(--line); }
@media (hover: hover) and (pointer: fine) {
    .pd-btn:not(.pd-btn--ghost):hover { background: var(--blue-strong); transform: translateY(-1px); }
    .pd-btn--ghost:hover { background: var(--bg-tint); color: var(--ink); }
}

@media (max-width: 860px) {
    .pd-player { grid-template-columns: 1fr; }
    .pd-lessons { order: 2; }
}

/* ── Конспект курса (cheatsheet) ───────────────────────────────────────────── */
.pd-cheat { margin-top: 40px; padding-top: 30px; border-top: 1px solid var(--line); }
.pd-cheat__head { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 14px; margin-bottom: 16px; }
.pd-cheat__title { margin: 0; font-weight: 800; font-size: 1.3rem; letter-spacing: -0.02em; }
.pd-cheat__draft {
    display: inline-flex; align-items: center; gap: 6px; padding: 4px 11px; border-radius: 999px;
    background: #fff4e5; color: #9a5b00; border: 1px solid #f3d6a8; font-size: 12px; font-weight: 700;
}
/* табы: один ряд, при нехватке ширины — горизонтальный скролл (375px), без переноса */
.pd-cheat__tabs {
    display: flex; gap: 8px; overflow-x: auto; -webkit-overflow-scrolling: touch;
    scrollbar-width: none; padding-bottom: 2px; margin-bottom: 18px;
}
.pd-cheat__tabs::-webkit-scrollbar { display: none; }
.pd-cheat__tab {
    flex: 0 0 auto; white-space: nowrap; border: 1px solid var(--line); background: #fff;
    color: var(--ink-2); font: inherit; font-weight: 600; font-size: 0.95rem;
    padding: 9px 16px; border-radius: 999px; cursor: pointer; transition: background 0.15s, color 0.15s, border-color 0.15s;
}
.pd-cheat__tab.is-on { background: #091747; color: #fff; border-color: #091747; }
.pd-cheat__list { display: flex; flex-direction: column; gap: 18px; }
.pd-cheat__block { background: #fff; border: 1px solid var(--line); border-radius: 14px; padding: 18px 20px; }
.pd-cheat__bt { margin: 0 0 10px; font-weight: 700; font-size: 1.08rem; letter-spacing: -0.01em; color: var(--ink); }
.pd-cheat__md { color: var(--ink-2); font-size: 1rem; line-height: 1.6; }
.pd-cheat__md :where(p) { margin: 0 0 10px; }
.pd-cheat__md :where(ul, ol) { margin: 0 0 10px; padding-left: 22px; }
.pd-cheat__md :where(li) { margin: 4px 0; }
.pd-cheat__md :where(code) { background: var(--bg-tint); padding: 1px 5px; border-radius: 5px; font-size: 0.92em; }
.pd-cheat__md :where(blockquote) { margin: 0 0 10px; padding-left: 12px; border-left: 3px solid var(--line); color: var(--ink-2); }
.pd-cheat__md > :last-child { margin-bottom: 0; }
.pd-cheat__lesson { margin: 12px 0 0; font-size: 0.82rem; color: #98a0ad; font-style: italic; }
@media (max-width: 420px) {
    .pd-cheat__block { padding: 15px 15px; border-radius: 12px; }
    .pd-cheat__tab { padding: 8px 13px; font-size: 0.9rem; }
}
@media (hover: hover) and (pointer: fine) {
    .pd-cheat__tab:not(.is-on):hover { border-color: #5495f3; color: #1f5fc9; }
}
</style>

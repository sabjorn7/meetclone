import fs from 'fs';
import { createClient } from '@supabase/supabase-js';
import {
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    articleSeo,
    courseSeo,
    eventSeo,
    defaultSeo,
    fillTemplate,
} from './supabase/functions/_shared/og.mjs';

const STATIC_PATHS = [
    '/',
    '/all_course',
    '/articles',
    '/clubs',
    '/chats',
    '/users',
    '/about_meet',
    '/faq',
    '/streams',
    '/events',
    '/club',
    '/contacts',
    '/oferta',
    '/politica',
];

async function buildCollectionPages() {
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

    const [{ data: articles, error: articlesError }, { data: courses, error: coursesError }] =
        await Promise.all([
            supabase
                .from('articles')
                .select('id,Title,Content,Image,slug')
                .eq('Status', 'Опубликовано')
                .not('slug', 'is', null),
            supabase
                .from('course')
                .select('id,Title,Decription,slug,video_id')
                .eq('ModStatus', 'Опубликовано')
                .not('slug', 'is', null),
        ]);

    if (articlesError) throw articlesError;
    if (coursesError) throw coursesError;

    // Events are optional for SSG — a missing table/column must not break the
    // article/course pre-render. The `og-render` edge function still covers
    // event slugs at runtime.
    let events = [];
    try {
        const { data, error } = await supabase
            .from('events')
            .select('id,title,description,cover_url,slug')
            .eq('status', 'published')
            .not('slug', 'is', null);
        if (!error) events = data || [];
    } catch (e) {
        console.warn('[postbuild] events fetch failed, skipping event SSG:', e.message);
    }

    return {
        '/article_page': (articles || []).map(a => ({ path: `articles/${a.slug}`, ...articleSeo(a) })),
        // courseSeo is async (resolves the PeerTube thumbnail per course).
        '/course_info': await Promise.all(
            (courses || []).map(async c => ({ path: `course/${c.slug}`, ...(await courseSeo(c)) }))
        ),
        '/event': (events || []).map(e => ({ path: `event/${e.slug}`, ...eventSeo(e) })),
    };
}

function escXml(s) {
    return String(s ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&apos;');
}

function writeSitemap(collectionPages) {
    const lastmod = new Date().toISOString().slice(0, 10);
    const urls = [
        ...STATIC_PATHS.map(p => ({ loc: `https://app.meetgu.ru${p}` })),
        ...(collectionPages['/article_page'] || []).map(i => ({ loc: `https://app.meetgu.ru/${i.path}` })),
        ...(collectionPages['/course_info'] || []).map(i => ({ loc: `https://app.meetgu.ru/${i.path}` })),
        ...(collectionPages['/event'] || []).map(i => ({ loc: `https://app.meetgu.ru/${i.path}` })),
    ];
    const xml =
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        urls
            .map(u => `  <url>\n    <loc>${escXml(u.loc)}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`)
            .join('\n') +
        '\n</urlset>\n';
    fs.writeFileSync('./dist/sitemap.xml', xml);
    console.log(`[postbuild] sitemap: ${urls.length} url(s)`);
}

async function run() {
    let collectionPages = {};
    try {
        collectionPages = await buildCollectionPages();
    } catch (e) {
        console.warn('[postbuild] Supabase fetch failed, skipping SEO pre-render:', e.message);
    }

    for (const collectionName of ['/article_page', '/course_info']) {
        const templatePath = `./dist${collectionName}/index.html`;
        if (!fs.existsSync(templatePath)) continue;

        // At this point the built entry still carries the __SEO_*__ placeholders.
        const template = fs.readFileSync(templatePath, 'utf8');
        const items = collectionPages[collectionName] || [];

        for (const item of items) {
            const html = fillTemplate(template, item);
            fs.mkdirSync(`./dist/${item.path}`, { recursive: true });
            fs.writeFileSync(`./dist/${item.path}/index.html`, html);
        }

        // Persist the placeholder template so the `og-render` edge function can
        // fetch it at runtime and fill OG tags for slugs published AFTER this
        // build (the nginx cache-miss path). Stays in sync with this build's
        // asset hashes because it's the very template we just used.
        fs.writeFileSync(`./dist${collectionName}/_seo.tmpl.html`, template);

        // Overwrite the entry with generic site defaults. It doubles as the
        // nginx graceful-degradation shell if the dynamic endpoint is down, and
        // as the target for UUID-based (non-slug) hits.
        const fallback = fillTemplate(template, defaultSeo());
        fs.writeFileSync(templatePath, fallback);

        console.log(
            `[postbuild] ${collectionName}: pre-rendered ${items.length} page(s) + _seo.tmpl.html`
        );
    }

    // Events reuse the course_info shell (same as og-render): there is no
    // physical dist/event/index.html entry, but /event/<slug> statics can still
    // be baked for shared links.
    const courseTmplPath = './dist/course_info/_seo.tmpl.html';
    if (fs.existsSync(courseTmplPath)) {
        const tmpl = fs.readFileSync(courseTmplPath, 'utf8');
        const events = collectionPages['/event'] || [];
        for (const item of events) {
            const html = fillTemplate(tmpl, item);
            fs.mkdirSync(`./dist/${item.path}`, { recursive: true });
            fs.writeFileSync(`./dist/${item.path}/index.html`, html);
        }
        console.log(`[postbuild] events: pre-rendered ${events.length} page(s)`);
    }

    writeSitemap(collectionPages);
}

await run();

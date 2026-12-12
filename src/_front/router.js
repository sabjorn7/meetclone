import { instrumentRouter, traceCall } from '@/_front/chrome/sessionDiagnostic.js';
import { createRouter, createWebHistory } from 'vue-router';

import wwPage from './views/wwPage.vue';
import StreamsPage from './views/StreamsPage.vue';
const StreamCallPage = () => import('./views/StreamCallPage.vue');
import EventsManagePage from './views/EventsManagePage.vue';
import EventsPage from './views/EventsPage.vue';
import ProfilePage from './views/ProfilePage.vue';
import CoursePage from './views/CoursePage.vue';
import AllCoursesPage from './views/AllCoursesPage.vue';
import HomePage from './views/HomePage.vue';
import AboutPage from './views/AboutPage.vue';
import ClubsPage from './views/ClubsPage.vue';
import ChatsPage from './views/ChatsPage.vue';
import LoginPage from './views/LoginPage.vue';
import ArticlePage from './views/ArticlePage.vue';
import ArticlesPage from './views/ArticlesPage.vue';
import UsersPage from './views/UsersPage.vue';
import ProfileEditPage from './views/ProfileEditPage.vue';
import MyCoursePage from './views/MyCoursePage.vue';
const CoursesManagePage = () => import('./views/CoursesManagePage.vue');
const ArticlesManagePage = () => import('./views/ArticlesManagePage.vue');
const FaqGuidesPage = () => import('./views/FaqGuidesPage.vue');
import NotFoundPage from './views/NotFoundPage.vue';
import RegistrationPage from './views/RegistrationPage.vue';
import WelcomePage from './views/WelcomePage.vue';
const DashboardPage = () => import('./views/DashboardPage.vue');
const SuperadminPage = () => import('./views/SuperadminPage.vue');
const MyFinancePage = () => import('./views/MyFinancePage.vue');
import PoliticaPage from './views/legal/PoliticaPage.vue';
import OfertaPage from './views/legal/OfertaPage.vue';
import SpeakerAgreementPage from './views/legal/SpeakerAgreementPage.vue';
import SpeakerAgreementAppendixPage from './views/legal/SpeakerAgreementAppendixPage.vue';
import ContactsPage from './views/ContactsPage.vue';
import SoglasiePage from './views/legal/SoglasiePage.vue';
import VozvratPage from './views/legal/VozvratPage.vue';
import SoglasheniePage from './views/legal/SoglasheniePage.vue';
import PodpiskaPage from './views/legal/PodpiskaPage.vue';
import CookiePage from './views/legal/CookiePage.vue';
import SoglasieRasprostraneniePage from './views/legal/SoglasieRasprostraneniePage.vue';
import RekvizityPage from './views/legal/RekvizityPage.vue';
import DocumentsPage from './views/legal/DocumentsPage.vue';
import FaqPage from './views/FaqPage.vue';

import {
    initializeData,
    initializePlugins,
    initializeIntegrationInstances,
    onPageUnload,
} from '@/_common/helpers/data';
import { convertPathToRouterFormat } from '@/_common/helpers/urlParametersParsing';
import { withTimeoutRetry, showLoadError, allowHardReload } from './chrome/bootResilience.js';
import { logClientEvent } from './chrome/errorLogger.js';
import { getRuntimeEnvironment } from '@/helpers/frontEnv.js';
import { useBackAuthStore } from '@/pinia/backAuth.js';

/**
 * @typedef {import('vue-router').Router} Router
 * @typedef {import('vue-router').RouteRecordRaw} RouteRecordRaw
 * @typedef {import('vue-router').RouterOptions} RouterOptions
 * @typedef {import('vue-router').RouterScrollBehavior} RouterScrollBehavior
 */

/**
 * @typedef {Object} Lang
 * @property {string} lang
 * @property {boolean} [default]
 * @property {boolean} [isDefaultPath]
 */

/**
 * @typedef {Object} PageSecurity
 * @property {'authenticated' | string} [accessRule]
 * @property {string[]} [accessRoles]
 * @property {'AND' | 'OR'} [accessRolesCondition]
 */

/**
 * @typedef {Object} Page
 * @property {string} id
 * @property {Record<string, string> & { default: string }} paths
 * @property {string[]} langs
 * @property {PageSecurity} [security]
 * @property {{ userGroup: string }[]} [pageUserGroups]
 */

/**
 * @typedef {Object} DesignInfo
 * @property {string} homePageId
 * @property {Page[]} pages
 * @property {Lang[]} langs
 * @property {unknown} [auth]
 * @property {{ href?: string }} [baseTag]
 */

/** @type {Router} */
let router;
/** @type {RouteRecordRaw[]} */
const routes = [];

/** @type {RouterScrollBehavior} */
const scrollBehavior = to => {
    // Link capabilities are not DOM anchors. Avoid Vue Router warnings containing the key.
    if (/^\/streams\/?$/.test(to.path) && /^#access-[a-f0-9]{64}$/.test(to.hash)) return { top: 0 };
    if (/^\/(chats|login)\/?$/.test(to.path) && to.hash.startsWith('#chat-invite-')) return { top: 0 };
    if (to.hash) {
        return {
            el: to.hash,
            behavior: 'smooth',
        };
    } else {
        return { top: 0 };
    }
};

 
/* wwFront:start */
import pluginsSettings from '../../plugins-settings.json';

window.wwg_designInfo = {"id":"c64190db-b628-4e09-b006-ec381176a34c","homePageId":"538a50d6-c665-4121-abd8-63ea97de2d3c","authPluginId":"1fa0dd68-5069-436c-9a7d-3b54c340f1fa","baseTag":null,"defaultTheme":"light","langs":[{"lang":"en","default":true,"isDefaultPath":false}],"background":{},"workflows":[],"back":{"isServerSetup":{"staging":true,"production":true}},"auth":null,"pages":[{"id":"cf9f551f-e733-4934-a682-535575cb7c70","linkId":"cf9f551f-e733-4934-a682-535575cb7c70","name":"promo","folder":null,"paths":{"en":"promo","default":"promo"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"4a2188f6-d98c-4150-9ba7-5918c72f3421","sectionTitle":"Section","linkId":"416695e7-e54e-4897-9f9a-befeb223f1b0"}],"pageUserGroups":[],"title":{},"meta":{"desc":{},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"e0700030-1298-41a8-92c9-42600360fda4","linkId":"e0700030-1298-41a8-92c9-42600360fda4","name":"feedback","folder":null,"paths":{"en":"feedback","default":"feedback"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"89462885-cbcf-4c85-84e7-59b845ad9a04","sectionTitle":"Section","linkId":"60fae0a6-defc-4549-bd6d-0d560954a8c9"}],"pageUserGroups":[],"title":{"en":"","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"4f77bcf6-1c20-4d39-8539-5d641c89f08a","linkId":"4f77bcf6-1c20-4d39-8539-5d641c89f08a","name":"my_courses","folder":null,"paths":{"en":"my_courses","default":"my_courses"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"59683adb-c67c-4128-b3b6-d03296bbfbf5","sectionTitle":"Section","linkId":"8879b043-89b5-45c2-9836-24341734eac8"}],"pageUserGroups":[],"title":{"en":"Мои курсы — МитГуру","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{"en":"Ваши приобретённые курсы и прогресс обучения на платформе МитГуру."},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"images/favicon.png?_wwcv=271","security":{}},{"id":"16089944-2b20-4dd4-a9a1-f5142bd80c4e","linkId":"16089944-2b20-4dd4-a9a1-f5142bd80c4e","name":"courses_manage","folder":null,"paths":{"en":"courses_manage","default":"courses_manage"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"ee03e528-b0b9-4055-8908-a29e455f2eb0","sectionTitle":"Section","linkId":"ba86a2c1-f2c0-4e0c-b9cc-59ac0d2f8a02"}],"pageUserGroups":[],"title":{"en":"","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"c5b548da-d504-4e8e-994a-1e459b6c940f","linkId":"c5b548da-d504-4e8e-994a-1e459b6c940f","name":"TestPage","folder":null,"paths":{"en":"testpage","default":"testpage"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"8117fe94-1484-48ca-be5a-8a30c6ec4a03","sectionTitle":"SignFlow","linkId":"06c1d0be-e9f8-42d0-ae49-ac6a9769e1bb"}],"pageUserGroups":[],"title":{},"meta":{"desc":{},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"90282a2b-7a1f-4eb5-b3d3-780bf4816dc3","linkId":"90282a2b-7a1f-4eb5-b3d3-780bf4816dc3","name":"login","folder":null,"paths":{"en":"login","default":"login"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"657dbf30-be29-4ddd-8b8c-13393df7d985","sectionTitle":"Section","linkId":"c12e016d-cf67-4602-af9f-1efe702b2369"}],"pageUserGroups":[],"title":{"en":"","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"5de1618c-a401-43ed-88c9-8612512e185a","linkId":"5de1618c-a401-43ed-88c9-8612512e185a","name":"components","folder":null,"paths":{"en":"components","default":"components"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"0d761948-5160-4830-8d98-c4170f6962e3","sectionTitle":"Section","linkId":"6d930af3-348c-4b68-83b5-648111206878"}],"pageUserGroups":[],"title":{},"meta":{"desc":{},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"ebfd1ed0-0a1b-4fde-a367-a13bcf082fb7","linkId":"ebfd1ed0-0a1b-4fde-a367-a13bcf082fb7","name":"FAQ","folder":null,"paths":{"en":"faq","default":"faq"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"217599f7-f282-4091-bae9-c088102a99b9","sectionTitle":"Section","linkId":"7a884ebf-f15a-4f5e-bfb1-044e20173aa6"}],"pageUserGroups":[],"title":{"en":"","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"c6c3da50-f797-4a2c-b536-fba08c7814a1","linkId":"c6c3da50-f797-4a2c-b536-fba08c7814a1","name":"about_meet","folder":null,"paths":{"en":"about_meet","default":"about_meet"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"e8dce5a3-1c80-4d5c-bebe-036fb9293bac","sectionTitle":"Section","linkId":"ee4db520-b566-49ec-a4b6-683466415085"}],"pageUserGroups":[],"title":{"en":"","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"75f669f5-a96d-454c-8965-38fcf8a6a7a2","linkId":"75f669f5-a96d-454c-8965-38fcf8a6a7a2","name":"registration","folder":null,"paths":{"en":"registration","default":"registration"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"8a11267e-7bdf-49b6-884e-7695e5995b9e","sectionTitle":"Section","linkId":"ee92c7bf-44c3-4c8c-a92b-1cf36ee101c6"}],"pageUserGroups":[],"title":{"en":"","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"23abd7aa-6e39-4e0a-90a5-11e1161e2d3c","linkId":"23abd7aa-6e39-4e0a-90a5-11e1161e2d3c","name":"Ofertauser","folder":null,"paths":{"en":"ofertauser","default":"ofertauser"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"82ee7bef-a5ce-4c0d-a2b3-a0d3e3c9a2f4","sectionTitle":"Section","linkId":"31e12162-f9ae-4968-bac4-f5a0523cd28e"}],"pageUserGroups":[],"title":{"en":"","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"6defc1c5-988d-4958-85eb-8c1ec5894fd2","linkId":"6defc1c5-988d-4958-85eb-8c1ec5894fd2","name":"osteo","folder":null,"paths":{"en":"osteo","default":"osteo"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"ab1e5487-3173-4707-a94a-c33cc1bfe5c4","sectionTitle":"Section","linkId":"7650eaf8-66f6-42c7-a490-cb79ee7745eb"}],"pageUserGroups":[],"title":{"en":"","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"daa28e21-4460-44af-88ef-c9cbdfdd3505","linkId":"daa28e21-4460-44af-88ef-c9cbdfdd3505","name":"superadmin","folder":null,"paths":{"en":"superadmin","default":"superadmin"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"40408944-710a-4e0c-ab91-95c88f08dcce","sectionTitle":"Section","linkId":"18465c4d-2185-428e-a204-0a5e860cffb1"}],"pageUserGroups":[],"title":{"en":"","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"63d172e4-bec1-4021-9b5e-0817819aad7b","linkId":"63d172e4-bec1-4021-9b5e-0817819aad7b","name":"reset_pw","folder":null,"paths":{"en":"reset_pw","default":"reset_pw"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"c0b12b7b-2f48-4ffe-a6ea-9a4adc02d134","sectionTitle":"Section","linkId":"36f256ea-1dfc-4945-98e5-04c0cac688c8"}],"pageUserGroups":[],"title":{"en":"","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"cbcc1f7b-e8a2-42f5-9b51-2b0f84cdc47f","linkId":"cbcc1f7b-e8a2-42f5-9b51-2b0f84cdc47f","name":"politica","folder":null,"paths":{"en":"politica","default":"politica"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"298fcbfc-b6c8-48cf-98fb-5ef22adce3b9","sectionTitle":"Section","linkId":"eec2d3d1-806b-4ac4-8204-eb75c58220f8"}],"pageUserGroups":[],"title":{"en":"","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"280224c6-9cbe-4a0f-ae63-a2dff69bf288","linkId":"280224c6-9cbe-4a0f-ae63-a2dff69bf288","name":"Welcome","folder":null,"paths":{"en":"welcome","default":"welcome"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"c436b554-4ca6-46d5-a03e-92a3cb24a53f","sectionTitle":"Section","linkId":"804cddc3-c394-42e7-a19c-3f4736d38494"}],"pageUserGroups":[],"title":{"en":"","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"91500af7-1e7e-44d6-8281-fa14d09331e7","linkId":"91500af7-1e7e-44d6-8281-fa14d09331e7","name":"contacts","folder":null,"paths":{"en":"contacts","default":"contacts"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"24c56ea3-3e07-46b2-b719-844a8e211608","sectionTitle":"Section","linkId":"9adc00e1-2239-4ae5-85a8-5c8acc9989bd"}],"pageUserGroups":[],"title":{"en":"","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"d54ab3f4-9d59-401e-9caf-5e04b3c81a6d","linkId":"d54ab3f4-9d59-401e-9caf-5e04b3c81a6d","name":"soglasie","folder":null,"paths":{"en":"oferta","default":"oferta"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"3a36ba65-741d-45a5-8acc-d8fa518535df","sectionTitle":"Section","linkId":"caff128c-18a0-4e09-9293-7616a4fcc948"}],"pageUserGroups":[],"title":{"en":"","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"4ecb4df0-3af2-4bab-9a7c-d042528f5f17","linkId":"4ecb4df0-3af2-4bab-9a7c-d042528f5f17","name":"article_page","folder":null,"paths":{"en":"articles/{{slug|}}","default":"articles/{{slug|}}"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"d89cc508-29fa-4a06-98a4-6a18a203eb70","sectionTitle":"Section","linkId":"efb37878-f102-466e-adf2-ed74a2b7dc83"}],"pageUserGroups":[],"title":{"en":"","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"7fd85d33-8ff9-4193-8906-544c9b968563","linkId":"7fd85d33-8ff9-4193-8906-544c9b968563","name":"ofertadogovor","folder":null,"paths":{"en":"ofertadogovor","default":"ofertadogovor"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"caafef6e-c52d-4e68-a6b6-ec926fe80624","sectionTitle":"Section","linkId":"7a446d63-f792-41c9-8d40-a651f19ea3af"}],"pageUserGroups":[],"title":{"en":"","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"c6915d2b-337f-4338-bbfe-1269afbf5494","linkId":"c6915d2b-337f-4338-bbfe-1269afbf5494","name":"kinesis","folder":null,"paths":{"en":"kinesis","default":"kinesis"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"36900755-ea5e-44d0-ad54-a4d8e4a0c0a6","sectionTitle":"Section","linkId":"4bfdd1e2-880f-48d3-9f89-25dfd40a17f2"}],"pageUserGroups":[],"title":{"en":"","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"6ff5d3f0-8211-4a41-9774-a6e6a9d8e55d","linkId":"6ff5d3f0-8211-4a41-9774-a6e6a9d8e55d","name":"profile_page","folder":null,"paths":{"en":"profile_page","default":"profile_page"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"5c744d9f-2058-42b0-abca-0b1648f8799e","sectionTitle":"Section","linkId":"82f4b014-63ef-4b56-80c0-c968fbee325e"}],"pageUserGroups":[],"title":{"en":"","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"290e681e-b2ff-42f7-bdba-3068889e6a0b","linkId":"290e681e-b2ff-42f7-bdba-3068889e6a0b","name":"course_info","folder":null,"paths":{"en":"course/{{slug|}}","default":"course/{{slug|}}"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"c84d5c18-6a1b-40b1-b8ed-f5f1569acfc1","sectionTitle":"Section","linkId":"f542d725-4c53-41bd-bd2e-1d966b9f4b86"}],"pageUserGroups":[],"title":{"en":"","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"95f5fd69-876d-4db3-96fb-f5e102d3f6b2","linkId":"95f5fd69-876d-4db3-96fb-f5e102d3f6b2","name":"dashboard","folder":null,"paths":{"en":"dashboard","default":"dashboard"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"bc496240-5ea7-461a-ad46-4e74359a40c1","sectionTitle":"Section","linkId":"8875e897-f551-48f4-bbb5-ef53ec8a88b6"},{"uid":"d06c5cdc-837a-4ff7-bfac-ebd4e5d588d5","sectionTitle":"SectionObz","linkId":"dde3f1b3-854c-4805-b278-5cdfdb36feda"},{"uid":"769d1118-82a9-4d9e-b0f0-80d042c0255f","sectionTitle":"SectionZak","linkId":"36fd5c6d-28c5-455d-a102-a331c89ca16f"},{"uid":"1481166f-1f63-49d6-b5c8-e4a4ff6f8eba","sectionTitle":"SectionPok","linkId":"4afd2fee-89ba-42c3-8bf5-4bfdd28e6605"},{"uid":"013800b2-8728-46aa-b721-7875a22ab4db","sectionTitle":"SectionProdav","linkId":"82f4d1df-c4b5-4430-b74b-33c17448dd20"}],"pageUserGroups":[],"title":{},"meta":{"desc":{},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"98342e46-3cd3-48bc-bf0a-f1b60bf63535","linkId":"98342e46-3cd3-48bc-bf0a-f1b60bf63535","name":"club","folder":null,"paths":{"en":"club","default":"club"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"30e02981-c39c-40fb-bff0-eab0313278de","sectionTitle":"Section","linkId":"53ff6933-99d4-40b7-988b-b97726e167a3"}],"pageUserGroups":[],"title":{"en":"Образовательная платформа Meetguru","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{"en":"Вы получите знания, которые помогут вам освоить профессию мечты и изменить жизнь\n"},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"","security":{}},{"id":"ebc2e39c-597c-4509-8c91-498cf2dac6dc","linkId":"ebc2e39c-597c-4509-8c91-498cf2dac6dc","name":"all_course","folder":null,"paths":{"en":"all_course","default":"all_course"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"fe0f75f6-1d29-4009-b989-5085ef32a12b","sectionTitle":"Section","linkId":"95906ea3-63fe-46bf-b409-357278cb76b9"}],"pageUserGroups":[],"title":{"en":"Курсы по кинезиологии — МитГуру","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{"en":"Каталог онлайн-курсов по прикладной кинезиологии от ведущих экспертов. Выбирайте программы и развивайтесь в профессии."},"keywords":{"en":""},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"images/favicon.png?_wwcv=271","security":{}},{"id":"7d160a8b-2036-48b5-993d-604eee6febe4","linkId":"7d160a8b-2036-48b5-993d-604eee6febe4","name":"articles","folder":null,"paths":{"en":"articles","default":"articles"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"38d0cc5a-6b6f-4326-8223-acbd22c9a128","sectionTitle":"Section","linkId":"8a741852-dde4-4bf2-835e-efc589977146"}],"pageUserGroups":[],"title":{"en":"Статьи о кинезиологии — МитГуру","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{"en":"Полезные статьи и материалы по прикладной кинезиологии от экспертов и практикующих специалистов."},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"images/favicon.png?_wwcv=271","security":{}},{"id":"538a50d6-c665-4121-abd8-63ea97de2d3c","linkId":"538a50d6-c665-4121-abd8-63ea97de2d3c","name":"Home","folder":null,"paths":{"default":"home"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"a2734adc-4c00-47d6-b8e0-24990971ad94","sectionTitle":"Section","linkId":"0c7d924f-f63d-4d5b-a809-d45d3d935b00"}],"pageUserGroups":[],"title":{"en":"МитГуру — моя страница","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{"en":"Ваши курсы, прогресс обучения и последние материалы на платформе МитГуру.\n"},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"images/favicon.png?_wwcv=271","security":{}},{"id":"a7e5fc0b-4735-4c02-b13d-d5473af39982","linkId":"a7e5fc0b-4735-4c02-b13d-d5473af39982","name":"users","folder":null,"paths":{"en":"users","default":"users"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"4b130b03-c324-4d2c-910d-683147cd3127","sectionTitle":"Section","linkId":"6dca2149-9377-4630-bb65-ba354c08005c"}],"pageUserGroups":[],"title":{"en":"Сообщество кинезиологов — МитГуру","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{"en":"Познакомьтесь с участниками профессионального сообщества кинезиологов на платформе МитГуру."},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"images/favicon.png?_wwcv=271","security":{}},{"id":"8df505c3-6c02-4a63-9666-e17c4d845756","linkId":"8df505c3-6c02-4a63-9666-e17c4d845756","name":"my_finanse","folder":null,"paths":{"en":"my_finanse","default":"my_finanse"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"f83aa17a-ada1-4483-9723-44688d0c27be","sectionTitle":"Section","linkId":"24febfc2-6623-40f7-aea0-20329fead23f"}],"pageUserGroups":[],"title":{"en":"Финансы — МитГуру","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{"en":"Управляйте доходами и выплатами от продажи курсов на платформе МитГуру."},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"images/favicon.png?_wwcv=271","security":{}},{"id":"92ec31d3-970a-4fa4-9a30-db92e6b3a03d","linkId":"92ec31d3-970a-4fa4-9a30-db92e6b3a03d","name":"profile","folder":null,"paths":{"en":"profile","default":"profile"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"f2f7bdca-2351-4680-b1b8-dab3c68c9e41","sectionTitle":"Section","linkId":"9d2c2c7c-a3e0-447d-a4b7-50bb298cc5de"}],"pageUserGroups":[],"title":{"en":"Профиль — МитГуру","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{"en":"Управляйте своим профилем участника сообщества кинезиологов МитГуру."},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"images/favicon.png?_wwcv=271","security":{}},{"id":"ebd86894-6196-4d08-9147-483f06f7bcfb","linkId":"ebd86894-6196-4d08-9147-483f06f7bcfb","name":"clubs","folder":null,"paths":{"en":"clubs","default":"clubs"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"8f74c608-04f0-4ea7-9818-d5083f74cbdd","sectionTitle":"Section","linkId":"ef04d143-e970-4d59-bf28-be788d483e34"}],"pageUserGroups":[],"title":{"en":"Клубы и подписка — МитГуру","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{"en":"Вступайте в профессиональные клубы кинезиологов, получайте доступ к эксклюзивным материалам и общайтесь с коллегами."},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"images/favicon.png?_wwcv=271","security":{}},{"id":"371cded4-cfe8-4b30-bfc0-23b87e9f6d07","linkId":"371cded4-cfe8-4b30-bfc0-23b87e9f6d07","name":"chats","folder":null,"paths":{"en":"chats","default":"chats"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"fd66ab3e-318c-4fbc-9d5e-56f9ee7947b6","sectionTitle":"Section","linkId":"32c7f064-6792-4b08-a16b-95b3eca179ed"}],"pageUserGroups":[],"title":{"en":"Чаты — МитГуру","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{"en":"Общайтесь с коллегами и экспертами в профессиональном сообществе кинезиологов."},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"images/favicon.png?_wwcv=271","security":{}},{"id":"c90db1e7-9bef-4294-a027-20e5a8c12ab1","linkId":"c90db1e7-9bef-4294-a027-20e5a8c12ab1","name":"articles_manage","folder":null,"paths":{"en":"articles_manage","default":"articles_manage"},"langs":["en"],"cmsDataSetPath":null,"sections":[{"uid":"98c793b2-bb7c-404c-b6ed-afb5e49fe9ad","sectionTitle":"Section","linkId":"6f4035f2-04b9-4b25-8ce4-254d4fbbcd40"}],"pageUserGroups":[],"title":{"en":"Управление статьями — МитГуру","fr":"Vide | Commencer à partir de zéro"},"meta":{"desc":{"en":"Создавайте и публикуйте статьи для сообщества кинезиологов на платформе МитГуру.\n"},"keywords":{},"socialDesc":{},"socialTitle":{},"structuredData":{}},"metaImage":"images/favicon.png?_wwcv=271","security":{}}],"plugins":[{"id":"f9ef41c3-1c53-4857-855b-f2f6a40b7186","name":"Supabase","namespace":"supabase"},{"id":"1fa0dd68-5069-436c-9a7d-3b54c340f1fa","name":"Supabase Auth","namespace":"supabaseAuth"},{"id":"832d6f7a-42c3-43f1-a3ce-9a678272f811","name":"Date","namespace":"dayjs"},{"id":"2bd1c688-31c5-443e-ae25-59aa5b6431fb","name":"REST API","namespace":"restApi"}]};
window.wwg_cacheVersion = 271;
window.wwg_pluginsSettings = pluginsSettings;
window.wwg_disableManifest = false;

/** @type {Lang} */
const defaultLang = window.wwg_designInfo.langs.find(({ default: isDefault }) => isDefault) || {
    lang: 'en',
    default: true,
};

/**
 * @param {Page} page
 * @param {Lang} lang
 * @param {string} [forcedPath]
 */
const registerRoute = (page, lang, forcedPath) => {
    const langSlug = !lang.default || lang.isDefaultPath ? `/${lang.lang}` : '';
    let path =
        forcedPath ||
        (page.id === window.wwg_designInfo.homePageId ? '/' : `/${page.paths[lang.lang] || page.paths.default}`);

    path = convertPathToRouterFormat(path);

    routes.push({
        path: langSlug + path,
        component: wwPage,
        name: `page-${page.id}-${lang.lang}`,
        meta: {
            pageId: page.id,
            lang,
            isPrivate: !!page.pageUserGroups?.length,
        },
        async beforeEnter(to, from) {
            if (to.name === from.name) return;
            //Set page lang
            wwLib.wwLang.defaultLang = defaultLang.lang;
            wwLib.$store.dispatch('front/setLang', lang.lang);

            const backAuthStore = useBackAuthStore(wwLib.$pinia);
            if (!wwLib.wwAuth.plugin) {
                if (!backAuthStore.projectAuth && window.wwg_designInfo.auth) {
                    backAuthStore.setProjectAuth(window.wwg_designInfo.auth);
                }
            }

            //Init plugins
            await initializePlugins();

            //Init integration instances
            await initializeIntegrationInstances();

            if (!wwLib.wwAuth.plugin) {
                await backAuthStore.refresh();
                const projectAuth = backAuthStore.projectAuth || {};

                //Check if private page
                if (page.security?.accessRule === 'authenticated') {
                    if (!backAuthStore.isAuthenticated) {
                        window.location.href = `${wwLib.wwPageHelper.getPagePath(
                            projectAuth.unauthenticatedPageId
                        )}?_source=${to.path}`;
                        return null;
                    } else if (page.security?.accessRoles?.length) {
                        const hasAccess =
                            page.security.accessRolesCondition === 'AND'
                                ? backAuthStore.matchAllRoles(page.security.accessRoles)
                                : backAuthStore.matchAnyRoles(page.security.accessRoles);
                        if (!hasAccess) {
                            window.location.href = `${wwLib.wwPageHelper.getPagePath(
                                projectAuth.unauthorizedPageId
                            )}?_source=${to.path}`;
                            return null;
                        }
                    }
                }
            } else {
                // Deprecated legacy auth plugins, to remove in the future
                if (page.pageUserGroups?.length) {
                    await wwLib.wwAuth.init();

                    // Redirect to not sign in page if not logged
                    if (!wwLib.wwAuth.getIsAuthenticated()) {
                        window.location.href = `${wwLib.wwPageHelper.getPagePath(
                            wwLib.wwAuth.getUnauthenticatedPageId()
                        )}?_source=${to.path}`;

                        return null;
                    }

                    //Check roles are required
                    if (
                        page.pageUserGroups.length > 1 &&
                        !wwLib.wwAuth.matchUserGroups(page.pageUserGroups.map(({ userGroup }) => userGroup))
                    ) {
                        window.location.href = `${wwLib.wwPageHelper.getPagePath(
                            wwLib.wwAuth.getUnauthorizedPageId()
                        )}?_source=${to.path}`;

                        return null;
                    }
                }
            }

            try {
                // import(chunk) and page-data fetch are independent network ops → run them in
                // PARALLEL (saves one RTT on the critical boot path). The component only executes
                // after initFront (awaited in main.js before router.isReady), so loading its chunk
                // early is safe. Each step is timed out + retried once (bootResilience); data.json
                // fails first (8s+8s) before the chunk (10s+10s), so a double-hang lands on the
                // error screen rather than the chunk's hard-reload path.
                const chunkId = page.id.split('_')[0];
                await Promise.all([
                    withTimeoutRetry(() => import(`@/pages/${chunkId}.js`), {
                        timeout: 10000,
                        type: 'chunk',
                        path: to.path,
                    }).catch(err => {
                        err.chunkLoadFailed = true;
                        throw err;
                    }),
                    wwLib.wwWebsiteData.fetchPage(page.id),
                ]);

                //Scroll to section or on top after page change
                if (to.hash) {
                    const targetElement = document.getElementById(to.hash.replace('#', ''));
                    if (targetElement) targetElement.scrollIntoView();
                } else {
                    document.body.scrollTop = document.documentElement.scrollTop = 0;
                }

                return;
            } catch (err) {
                wwLib.$store.dispatch('front/showPageLoadProgress', false);

                // fetchData already navigated away for a fresh bundle (cacheVersion mismatch).
                if (err && err.reloadUrl) return;
                if (err && err.redirectUrl) {
                    return { path: err.redirectUrl || '404' };
                }
                if (err && err.chunkLoadFailed) {
                    // Chunk still missing after the retry: a stale cached index.html can reference a
                    // hash no longer on the server (deploy churn). ONE guarded hard reload pulls a
                    // fresh index.html with current hashes; if this path was already reloaded in the
                    // last minute, stop looping and show the error screen instead.
                    if (allowHardReload(to.path)) {
                        try { logClientEvent('nav_hard_reload', 'chunk load failed → hard reload', { path: to.path, attempt: 1, reason: 'chunk_load_failed' }); } catch (e) { /* ignore */ }
                        window.location.assign(to.fullPath);
                        return;
                    }
                    showLoadError();
                    return;
                }
                // Page-data fetch failed after its retry (timeout/network): show the error screen,
                // NO auto-reload (a reload wouldn't fix a dead connection and risks a loop).
                showLoadError();
                return;
            }
        },
    });
};

// Hand-written pages that override their WeWeb equivalents (full text + tables + tabs; see
// views/). Registered BEFORE the WeWeb loop so they win route matching, and the matching WeWeb
// page (wwPath) is skipped so there's no duplicate path.
const PAGE_OVERRIDES = [
    { path: '/speaker-agreement', name: 'legal-speaker-agreement', component: SpeakerAgreementPage },
    { path: '/speaker-agreement-appendix', name: 'legal-speaker-agreement-appendix', component: SpeakerAgreementAppendixPage },
    { path: '/contacts', name: 'contacts', component: ContactsPage, wwPath: 'contacts' },
    { path: '/politica', name: 'legal-politica', component: PoliticaPage, wwPath: 'politica' },
    { path: '/oferta', name: 'legal-oferta', component: OfertaPage, wwPath: 'oferta' },
    // /soglasie is brand-new (no WeWeb page at that path), so no wwPath to skip.
    { path: '/soglasie', name: 'legal-soglasie', component: SoglasiePage },
    { path: '/vozvrat', name: 'legal-vozvrat', component: VozvratPage },
    // Brand-new legal pages (no WeWeb page at these paths, so no wwPath to skip).
    { path: '/soglashenie', name: 'legal-soglashenie', component: SoglasheniePage },
    { path: '/podpiska', name: 'legal-podpiska', component: PodpiskaPage },
    { path: '/cookie', name: 'legal-cookie', component: CookiePage },
    { path: '/soglasie-rasprostranenie', name: 'legal-soglasie-rasprostranenie', component: SoglasieRasprostraneniePage },
    { path: '/rekvizity', name: 'legal-rekvizity', component: RekvizityPage },
    { path: '/documents', name: 'legal-documents', component: DocumentsPage },
    { path: '/faq', name: 'faq', component: FaqPage, wwPath: 'faq' },
    // Guides (2026-10-30, PENDING): brand-new path, no WeWeb page at /faq/guides, no wwPath to
    // skip. Static guide content (RU only for now), anchors #course/#stream/#event/#club/#money.
    { path: '/faq/guides', name: 'faq-guides', component: FaqGuidesPage },
    // Public profile: promo-styled ProfilePage replaces the WeWeb /profile_page (reads ?user=<uuid>).
    { path: '/profile_page', name: 'profile-page', component: ProfilePage, wwPath: 'profile_page' },
    // Course landing: promo-styled CoursePage replaces the WeWeb `course_info` (paths course/{{slug|}}).
    // This is the sales landing only; buyers watch the lessons on /my_courses (the override just below).
    { path: '/course/:slug', name: 'course', component: CoursePage, wwPath: 'course/{{slug|}}' },
    // Purchased-course viewer: promo-styled MyCoursePage replaces the WeWeb `my_courses` page. Adds the
    // missing ownership access gate (guest→login, paid-not-owned/expired→/course), lesson player, materials,
    // and the review form (rating+comment). Also removed from App.vue CHROME_EXCLUDE (gets shared chrome).
    // /my-course-demo is the rollback.
    { path: '/my_courses', name: 'my_courses', component: MyCoursePage, wwPath: 'my_courses' },
    // Course catalog: promo-styled AllCoursesPage replaces the WeWeb `all_course` page.
    { path: '/all_course', name: 'all-course', component: AllCoursesPage, wwPath: 'all_course' },
    // Logged-in home ("/"): promo-styled HomePage replaces the WeWeb Home (paths.default 'home').
    // Guests are redirected to /all_course by App.vue (the public marketing landing lives on the
    // separate meetgu.ru build, not on app.meetgu.ru).
    { path: '/', name: 'home', component: HomePage, wwPath: 'home' },
    // About: promo-styled AboutPage replaces the WeWeb `about_meet` page.
    { path: '/about_meet', name: 'about-meet', component: AboutPage, wwPath: 'about_meet' },
    // Clubs (MeetClub): promo-styled ClubsPage replaces the WeWeb `clubs` catalog (read-only; the
    // recurring subscribe/pay/cancel flow stays on /club).
    { path: '/clubs', name: 'clubs', component: ClubsPage, wwPath: 'clubs' },
    // Chats: promo-styled ChatsPage (1-on-1 + groups) replaces the WeWeb `chats` page. Same data model
    // (chats.users[]/read[]/title, messages; groups derive is_group from users length). /chats-demo below
    // stays as the rollback/preview of the same component.
    { path: '/chats', name: 'chats', component: ChatsPage, wwPath: 'chats' },
    // Login: promo-styled full-screen LoginPage replaces the WeWeb `login` page. Reproduces the auth
    // flow 1:1 (email/password → role redirect, VK ID one-tap, n8n password reset). Already in App.vue's
    // CHROME_EXCLUDE, so it renders as a dedicated page. /login-demo stays as the rollback/preview.
    { path: '/login', name: 'login', component: LoginPage, wwPath: 'login' },
    // Article detail: promo-styled ArticlePage replaces the WeWeb `article_page` (paths articles/{{slug|}}).
    // Reproduces the marked body, PeerTube video, rating + threaded comments; adds per-article SEO + rating
    // dedupe. Reads slug from route.params. /article-demo stays as the rollback/preview.
    { path: '/articles/:slug', name: 'article', component: ArticlePage, wwPath: 'articles/{{slug|}}' },
    // Article list: promo-styled ArticlesPage replaces the WeWeb `articles` list. /articles-demo stays
    // as the rollback/preview. (The detail /articles/:slug is the entry above.)
    { path: '/articles', name: 'articles', component: ArticlesPage, wwPath: 'articles' },
    // Users: promo-styled specialist directory (name/city search, role chips, city on cards) replaces
    // the WeWeb `users` list. /users-demo stays as the rollback.
    { path: '/users', name: 'users', component: UsersPage, wwPath: 'users' },
    // Account settings: promo-styled ProfileEditPage replaces the WeWeb `profile` edit page. Also removed
    // from App.vue CHROME_EXCLUDE so it gets the shared AppHeader/AppFooter. /profile-edit-demo is the rollback.
    { path: '/profile', name: 'profile', component: ProfileEditPage, wwPath: 'profile' },
    // Creator course management: hand-written CoursesManagePage replaces the WeWeb `courses_manage` page.
    // Full rebuild — list/metadata/pricing+moderation/lessons/materials/PeerTube video/cover/grants+bans.
    // Also removed from App.vue CHROME_EXCLUDE (gets shared chrome); coursesManageStyle.js goes inert here
    // (it keys on the WeWeb `page-16089944…` route, which this override skips). /courses-manage-demo is the rollback.
    { path: '/courses_manage', name: 'courses_manage', component: CoursesManagePage, wwPath: 'courses_manage' },
    // Creator article management: hand-written ArticlesManagePage replaces the WeWeb `articles_manage` page.
    // Phase 1 — list + create/edit/submit-for-moderation/soft-delete, TipTap body editor, hand-written cover
    // upload (fixes the WeWeb file-upload crash). Article video is Phase 2. /articles-manage-demo is the rollback.
    { path: '/articles_manage', name: 'articles_manage', component: ArticlesManagePage, wwPath: 'articles_manage' },
    { path: '/dashboard', name: 'dashboard', component: DashboardPage, wwPath: 'dashboard' },
    // Hand-written admin panel owns /superadmin (wwPath 'superadmin' → the WeWeb page is skipped in
    // the loop below and re-registered at /superadmin-legacy for the rare infra actions).
    { path: '/superadmin', name: 'superadmin', component: SuperadminPage, wwPath: 'superadmin' },
    // Sign-up: hand-written RegistrationPage replaces the WeWeb `registration` page (verified live E2E —
    // signUp metadata.nickname → users.role via the on_auth_user_created trigger → /welcome). Full-screen
    // auth page (stays in App.vue CHROME_EXCLUDE). /registration-demo is the hand-written rollback.
    { path: '/registration', name: 'registration', component: RegistrationPage, wwPath: 'registration' },
    // Post-registration welcome (RegistrationPage → /welcome). Hand-written pd-* page keeping the four
    // WeWeb «Minime» illustrations as value-prop cards. /welcome-demo is the rollback.
    { path: '/welcome', name: 'welcome', component: WelcomePage, wwPath: 'welcome' },
    // === Полная замена /my_finanse (вариант 1, MyFinancePage) ===
    // Проверка — на /my-finanse-demo (ниже, всегда активно, с общим chrome). Чтобы ВКЛЮЧИТЬ подмену:
    //   1) раскомментировать строку ниже (WeWeb-страница my_finanse будет пропущена в цикле);
    //   2) убрать '/my_finanse' из CHROME_EXCLUDE в App.vue (иначе страница без шапки/футера).
    // Откат = вернуть оба изменения. (После включения старый initMyFinanseSales становится инертным —
    // его гейт роута page-8df505c3… больше не совпадает.)
    { path: '/my_finanse', name: 'my_finanse', component: MyFinancePage, wwPath: 'my_finanse' },
];
const OVERRIDE_WW_PATHS = new Set(PAGE_OVERRIDES.map((o) => o.wwPath).filter(Boolean));
for (const o of PAGE_OVERRIDES) {
    routes.push({ path: o.path, name: o.name, component: o.component });
}

for (const page of window.wwg_designInfo.pages) {
    if (OVERRIDE_WW_PATHS.has(page.paths?.default)) continue; // overridden by a hand-written page
    for (const lang of window.wwg_designInfo.langs) {
        if (!page.langs.includes(lang.lang)) continue;
        registerRoute(page, lang);
    }
}

// Soft swap (Variant A): the WeWeb /superadmin (overridden above by the hand-written panel) stays
// reachable at /superadmin-legacy for the 3 rare infra actions that were NOT rebuilt — PeerTube
// token refresh, clear-video, lesson field edit. Same route mechanism as the 404 forcedPath.
{
    const wwSa = window.wwg_designInfo.pages.find((p) => p.paths?.default === 'superadmin');
    if (wwSa) for (const lang of window.wwg_designInfo.langs) {
        if (wwSa.langs.includes(lang.lang)) registerRoute(wwSa, lang, '/superadmin-legacy');
    }
}

// Hand-added standalone route (NOT a WeWeb page): the "Трансляции" live-streams page.
// Uses its own component (no wwPage / fetchPage / wwg_designInfo entry). Registered after the
// WeWeb pages and before the catch-all 404 so it wins. A physical dist/streams/index.html is
// produced via a matching entry in vite.config.js (no SPA fallback → direct hits would 404).
routes.push({
    path: '/streams',
    name: 'streams',
    component: StreamsPage,
});

// Multi-host broadcaster room (owner + co-hosts LiveKit call). Standalone route; a physical
// dist/streams/call/index.html is produced via vite.config.js. Full-screen (in CHROME_EXCLUDE).
routes.push({
    path: '/streams/call',
    name: 'streams-call',
    component: StreamCallPage,
});

// Offline-events management (organizer-only, gated in-component to adv@meetgu.ru). Standalone
// route; a physical dist/events_manage/index.html is produced via vite.config.js. Shared chrome.
routes.push({
    path: '/events_manage',
    name: 'events-manage',
    component: EventsManagePage,
});

// Public events calendar + detail (query-based ?event=<id>, mirrors /streams). Standalone route;
// a physical dist/events/index.html is produced via vite.config.js. Shared chrome.
routes.push({
    path: '/events',
    name: 'events',
    component: EventsPage,
});
// Canonical path-based event detail (/event/:slug) — same EventsPage in detail mode.
routes.push({
    path: '/event/:slug',
    name: 'event-detail',
    component: EventsPage,
});

// Standalone alias for the public profile (same ProfilePage component as the /profile_page override
// above). Kept so older /profile-demo?user=<uuid> links still resolve; a physical
// dist/profile-demo/index.html is produced via a matching entry in vite.config.js.
routes.push({
    path: '/profile-demo',
    name: 'profile-demo',
    component: ProfilePage,
});

// Standalone alias for the course landing (same CoursePage as the /course/:slug override above).
// Kept so older /course-demo?slug=<slug>|?id=<uuid> links still resolve; a physical
// dist/course-demo/index.html is produced via a matching entry in vite.config.js.
routes.push({
    path: '/course-demo',
    name: 'course-demo',
    component: CoursePage,
});

// Standalone демо полной замены /my_finanse (тот же MyFinancePage, что и в закомментированном override выше).
// Для проверки до включения подмены; физический dist/my-finanse-demo/index.html — через vite.config.js.
routes.push({
    path: '/my-finanse-demo',
    name: 'my-finanse-demo',
    component: MyFinancePage,
});

const page404 = window.wwg_designInfo.pages.find(page => page.paths.default === '404');
if (page404) {
    for (const lang of window.wwg_designInfo.langs) {
        // Create routes /:lang/:pathMatch(.*)* etc for all langs of the 404 page
        if (!page404.langs.includes(lang.lang)) continue;
        registerRoute(
            page404,
            {
                default: false,
                lang: lang.lang,
            },
            '/:pathMatch(.*)*'
        );
    }
    // Create route /:pathMatch(.*)* using default project lang
    registerRoute(page404, { default: true, isDefaultPath: false, lang: defaultLang.lang }, '/:pathMatch(.*)*');
} else {
    routes.push({
        path: '/:pathMatch(.*)*',
        // Vue Router 4 silently drops nameless wildcard routes when registering
        // (they never show up in getRoutes()/resolve()) unless given a name.
        name: 'catch-all-404',
        // Render the branded client-side 404 for in-app navigation to an unknown route. Direct
        // hits / refresh never boot the SPA (no server SPA-fallback by design) — those are served
        // the static public/404.html via nginx `error_page 404 /404.html;` (kept visually in sync).
        component: NotFoundPage,
        async beforeEnter(to) {
            // Legacy query-string links (?article=<uuid> / ?course=<uuid>) predate the
            // /articles/:slug and /course/:slug path-based routes. Old shared links
            // (e.g. from Send_Later_Mess mailings) would otherwise 404 here.
            const legacyArticleId = to.query?.article;
            if (/^\/article_page\/?$/.test(to.path) && legacyArticleId) {
                window.location.href = `/articles/${encodeURIComponent(legacyArticleId)}`;
                return false;
            }
            const legacyCourseId = to.query?.course;
            if (/^\/course_info\/?$/.test(to.path) && legacyCourseId) {
                window.location.href = `/course/${encodeURIComponent(legacyCourseId)}`;
                return false;
            }
            // otherwise fall through → NotFoundPage renders.
        },
    });
}

/** @type {RouterOptions} */
let routerOptions;

const isProd = getRuntimeEnvironment() === 'production';

if (isProd && window.wwg_designInfo.baseTag?.href) {
    let baseTag = window.wwg_designInfo.baseTag.href;
    if (!baseTag.startsWith('/')) {
        baseTag = '/' + baseTag;
    }
    if (!baseTag.endsWith('/')) {
        baseTag += '/';
    }

    routerOptions = {
        history: createWebHistory(baseTag),
        routes,
    };
} else {
    routerOptions = {
        history: createWebHistory(),
        routes,
    };
}

router = createRouter({
    ...routerOptions,
    scrollBehavior,
});

instrumentRouter(router);

//Trigger on page unload
let isFirstNavigation = true;
router.beforeEach(async (to, from) => {
    if (to.name === from.name) return;
    if (!isFirstNavigation) await traceCall('page-unload', '', () => onPageUnload());
    isFirstNavigation = false;
    wwLib.globalVariables._navigationId++;
    return;
});

//Init page
router.afterEach((to, from, failure) => {
    wwLib.$store.dispatch('front/showPageLoadProgress', false);
    let fromPath = from.path;
    let toPath = to.path;
    if (!fromPath.endsWith('/')) fromPath = fromPath + '/';
    if (!toPath.endsWith('/')) toPath = toPath + '/';
    if (failure || (from.name && toPath === fromPath)) return;
    initializeData(to);
});
/* wwFront:end */

// Hand-added (outside the WeWeb-managed wwFront block): keep the tab title in
// sync with the active route. WeWeb pages set their own title via wwPage.vue;
// the custom Vue overrides below mostly don't, so SPA navigation (e.g. Курсы →
// Мероприятия → Трансляции) left the tab on the previous page's title.
// Dynamic pages (course/article/profile/my_courses) get a sensible default here
// and overwrite it from real data once loaded.
const ROUTE_TITLES = {
    home: 'МитГуру — моя страница',
    'all-course': 'Курсы по кинезиологии — МитГуру',
    course: 'Курс — МитГуру',
    'course-demo': 'Курс — МитГуру',
    article: 'Статья — МитГуру',
    articles: 'Статьи о кинезиологии — МитГуру',
    users: 'Сообщество кинезиологов — МитГуру',
    clubs: 'Клубы и подписка — МитГуру',
    chats: 'Чаты — МитГуру',
    faq: 'FAQ — МитГуру',
    'about-meet': 'О платформе — МитГуру',
    'profile-page': 'Профиль — МитГуру',
    'profile-demo': 'Профиль — МитГуру',
    profile: 'Профиль — МитГуру',
    login: 'Вход — МитГуру',
    registration: 'Регистрация — МитГуру',
    welcome: 'Добро пожаловать — МитГуру',
    my_courses: 'Мои курсы — МитГуру',
    my_finanse: 'Финансы — МитГуру',
    'my-finanse-demo': 'Финансы — МитГуру',
    courses_manage: 'Управление курсами — МитГуру',
    articles_manage: 'Управление статьями — МитГуру',
    dashboard: 'Дашборд — МитГуру',
    streams: 'Трансляции — МитГуру',
    'streams-call': 'Эфир — МитГуру',
    events: 'Мероприятия — МитГуру',
    'event-detail': 'Мероприятие — МитГуру',
    'events-manage': 'Управление мероприятиями — МитГуру',
};

router.beforeEach((to) => {
    const title = ROUTE_TITLES[to.name];
    if (title) document.title = title;
});

export default router;

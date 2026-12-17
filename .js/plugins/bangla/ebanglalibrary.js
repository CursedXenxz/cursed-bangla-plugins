"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const fetch_1 = require("@libs/fetch");
const cheerio_1 = require("cheerio");
// eBangla Library — a large WordPress library of Bangla books.
// How the site is organised (all verified live):
//   * A "book" is a LearnDash course:  /books/<slug>/
//     Its chapters are the course's lessons: /lessons/<slug>/
//     The book page lists them, in order, as <a class="ld-item-name">
//     links, and each lesson page carries the full readable text in
//     its .entry-content — no PDF/download is involved.
//   * Listings are plain WordPress archives of article cards
//     (<h2 class="entry-title"><a class="entry-title-link"> + a cover
//     <img data-src="...">), 60 per page, paginated /page/<N>/:
//       authors:  /authors/<slug>/page/<N>/   (custom taxonomy, 881 authors)
//       series:   /series/<slug>/page/<N>/    (45 series — Feluda, Himu, ...)
//       category: /category/<path>/page/<N>/  (120 categories, hierarchical)
//     Category archives also list the site's regular posts (poems,
//     essays, jokes, recipes...); those are single-post works, so
//     parseNovel gives them one chapter — the post itself.
//   * The /books/ bookshelf itself is a FacetWP page: it server-renders
//     only the newest 60 books and paginates by AJAX, so popularNovels
//     uses it for page 1 only; deeper browsing goes through the
//     filters and search, which paginate properly.
//   * Search is the WordPress search: /page/<N>/?s=<term> — results mix
//     books, lessons and posts, so searchNovels keeps only /books/.
// Chapter text is taken from .entry-content only, with ad / script /
// navigation markup stripped — never the sidebar or page chrome.
const BOOK_PATH = /^\/books\/[^/]+\/$/;
const enc = (path) => path.split('/').map(encodeURIComponent).join('/');
// Every category on the site (from its category sitemap), hierarchical
// paths included. The value is the exact /category/<path>/ path.
const CATEGORIES = [
    { label: 'সব / সর্বশেষ বই', value: '' },
    { label: 'খবরাখবর', value: 'খবরাখবর' },
    { label: 'বাংলা-কৌতুক', value: 'বাংলা-কৌতুক' },
    { label: 'বাংলা-কৌতুক › প্রেম-ভালোবাসা-বিয়ে', value: 'বাংলা-কৌতুক/প্রেম-ভালোবাসা-বিয়ে' },
    { label: 'বাংলা-কৌতুক › বিখ্যাতদের-রম্যকথা', value: 'বাংলা-কৌতুক/বিখ্যাতদের-রম্যকথা' },
    { label: 'বাংলা-কৌতুক › বিদেশী-জোকস', value: 'বাংলা-কৌতুক/বিদেশী-জোকস' },
    { label: 'বাংলা-কৌতুক › বিবিধ-জোকস', value: 'বাংলা-কৌতুক/বিবিধ-জোকস' },
    { label: 'বাংলা-কৌতুক › ব্যক্তিত্ব', value: 'বাংলা-কৌতুক/ব্যক্তিত্ব' },
    { label: 'বাংলা-কৌতুক › ব্যক্তিত্ব › গোপাল-ভাঁড়', value: 'বাংলা-কৌতুক/ব্যক্তিত্ব/গোপাল-ভাঁড়' },
    { label: 'বাংলা-কৌতুক › ব্যক্তিত্ব › নাসিরুদ্দিন-হোজ্জা', value: 'বাংলা-কৌতুক/ব্যক্তিত্ব/নাসিরুদ্দিন-হোজ্জা' },
    { label: 'বাংলা-কৌতুক › ব্যক্তিত্ব › বীরবল', value: 'বাংলা-কৌতুক/ব্যক্তিত্ব/বীরবল' },
    { label: 'বাংলা-কৌতুক › ব্যক্তিত্ব › ভোলানাথের-ঝোলা', value: 'বাংলা-কৌতুক/ব্যক্তিত্ব/ভোলানাথের-ঝোলা' },
    { label: 'বাংলা-কৌতুক › ব্যক্তিত্ব › সর্দারজি', value: 'বাংলা-কৌতুক/ব্যক্তিত্ব/সর্দারজি' },
    { label: 'বাংলা-কৌতুক › ব্যক্তিত্ব › সান্তা-সিং-বান্তা-সিং', value: 'বাংলা-কৌতুক/ব্যক্তিত্ব/সান্তা-সিং-বান্তা-সিং' },
    { label: 'বাংলা-কৌতুক › রম্য-রচনা', value: 'বাংলা-কৌতুক/রম্য-রচনা' },
    { label: 'বাংলা-কৌতুক › রসবার্তা', value: 'বাংলা-কৌতুক/রসবার্তা' },
    { label: 'বাংলা-কৌতুক › শুধু-১৮', value: 'বাংলা-কৌতুক/শুধু-১৮' },
    { label: 'বাংলা-ডিকশনারি › আরবি-বাংলা-অভিধান', value: 'বাংলা-ডিকশনারি/আরবি-বাংলা-অভিধান' },
    { label: 'বাংলা-ডিকশনারি › ইংরেজি-বাংলা-অভিধান', value: 'বাংলা-ডিকশনারি/ইংরেজি-বাংলা-অভিধান' },
    { label: 'বাংলা-ডিকশনারি › ইংরেজি-বাংলা-অভিধান › a', value: 'বাংলা-ডিকশনারি/ইংরেজি-বাংলা-অভিধান/a' },
    { label: 'বাংলা-ডিকশনারি › উর্দু-বাংলা-অভিধান', value: 'বাংলা-ডিকশনারি/উর্দু-বাংলা-অভিধান' },
    { label: 'বাংলা-ডিকশনারি › গালি-অভিধান', value: 'বাংলা-ডিকশনারি/গালি-অভিধান' },
    { label: 'বাংলা-ডিকশনারি › চরিতাভিধান', value: 'বাংলা-ডিকশনারি/চরিতাভিধান' },
    { label: 'বাংলা-ডিকশনারি › চাকমা-ভাষার-শব্দকোষ', value: 'বাংলা-ডিকশনারি/চাকমা-ভাষার-শব্দকোষ' },
    { label: 'বাংলা-ডিকশনারি › পৌরাণিক-অভিধান', value: 'বাংলা-ডিকশনারি/পৌরাণিক-অভিধান' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › অ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/অ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › আ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/আ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ই', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ই' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ঈ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ঈ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › উ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/উ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ঊ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ঊ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ঋ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ঋ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › এ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/এ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ঐ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ঐ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ও', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ও' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ঔ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ঔ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ক', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ক' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ক্ষ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ক্ষ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › খ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/খ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › গ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/গ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ঘ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ঘ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ঙ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ঙ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › চ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/চ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ছ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ছ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › জ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/জ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ঝ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ঝ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ঞ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ঞ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ট', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ট' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ঠ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ঠ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ড', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ড' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ঢ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ঢ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ণ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ণ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ত', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ত' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › থ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/থ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › দ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/দ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ধ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ধ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ন', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ন' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › প', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/প' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ফ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ফ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ব', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ব' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ভ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ভ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ম', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ম' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › য', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/য' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › র', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/র' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ল', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ল' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › শ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/শ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › ষ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/ষ' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › স', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/স' },
    { label: 'বাংলা-ডিকশনারি › বাংলা-অভিধান › হ', value: 'বাংলা-ডিকশনারি/বাংলা-অভিধান/হ' },
    { label: 'বাংলা-রেসিপি', value: 'বাংলা-রেসিপি' },
    { label: 'বাংলা-রেসিপি › bengali-recipe', value: 'বাংলা-রেসিপি/bengali-recipe' },
    { label: 'বাংলা-রেসিপি › glossary', value: 'বাংলা-রেসিপি/glossary' },
    { label: 'বাংলা-রেসিপি › tips-techniques', value: 'বাংলা-রেসিপি/tips-techniques' },
    { label: 'বাংলা-রেসিপি › জলখাবার', value: 'বাংলা-রেসিপি/জলখাবার' },
    { label: 'বাংলা-রেসিপি › টক-ঝাল-মিষ্টি', value: 'বাংলা-রেসিপি/টক-ঝাল-মিষ্টি' },
    { label: 'বাংলা-রেসিপি › পানীয়', value: 'বাংলা-রেসিপি/পানীয়' },
    { label: 'বাংলা-রেসিপি › বিদেশী', value: 'বাংলা-রেসিপি/বিদেশী' },
    { label: 'বাংলা-রেসিপি › ভাত-পোলাউ-বিরিয়ানি-খিচু', value: 'বাংলা-রেসিপি/ভাত-পোলাউ-বিরিয়ানি-খিচু' },
    { label: 'বাংলা-রেসিপি › মাংস', value: 'বাংলা-রেসিপি/মাংস' },
    { label: 'বাংলা-রেসিপি › মাছ', value: 'বাংলা-রেসিপি/মাছ' },
    { label: 'বাংলা-রেসিপি › শাক-সবজি-ফল', value: 'বাংলা-রেসিপি/শাক-সবজি-ফল' },
    { label: 'বাংলা-রেসিপি › স্পেশাল', value: 'বাংলা-রেসিপি/স্পেশাল' },
    { label: 'বাংলা-রেসিপি › স্পেশাল › ইফতার', value: 'বাংলা-রেসিপি/স্পেশাল/ইফতার' },
    { label: 'বাংলা-রেসিপি › স্পেশাল › ঈদ-উল-আযহা', value: 'বাংলা-রেসিপি/স্পেশাল/ঈদ-উল-আযহা' },
    { label: 'বাংলা-রেসিপি › স্পেশাল › ঈদ-উল-ফিতর', value: 'বাংলা-রেসিপি/স্পেশাল/ঈদ-উল-ফিতর' },
    { label: 'বাংলা-রেসিপি › স্পেশাল › পহেলা-বৈশাখ', value: 'বাংলা-রেসিপি/স্পেশাল/পহেলা-বৈশাখ' },
    { label: 'বাংলা-রেসিপি › স্পেশাল › পূজা', value: 'বাংলা-রেসিপি/স্পেশাল/পূজা' },
    { label: 'বাংলা-রেসিপি › স্পেশাল › বড়দিন', value: 'বাংলা-রেসিপি/স্পেশাল/বড়দিন' },
    { label: 'বাংলা-রেসিপি › স্পেশাল › শবে-বরাত', value: 'বাংলা-রেসিপি/স্পেশাল/শবে-বরাত' },
    { label: 'বাংলা-লিরিক', value: 'বাংলা-লিরিক' },
    { label: 'বাংলা-লিরিক › অসম্পূর্ণ-গানের-লিরিক', value: 'বাংলা-লিরিক/অসম্পূর্ণ-গানের-লিরিক' },
    { label: 'বাংলা-লিরিক › আধুনিক-বাংলা-গান', value: 'বাংলা-লিরিক/আধুনিক-বাংলা-গান' },
    { label: 'বাংলা-লিরিক › দেশাত্মবোধক-গান', value: 'বাংলা-লিরিক/দেশাত্মবোধক-গান' },
    { label: 'বাংলা-লিরিক › নজরুল-গীতি', value: 'বাংলা-লিরিক/নজরুল-গীতি' },
    { label: 'বাংলা-লিরিক › পদাবলী-কীর্তন', value: 'বাংলা-লিরিক/পদাবলী-কীর্তন' },
    { label: 'বাংলা-লিরিক › ফোক-গান', value: 'বাংলা-লিরিক/ফোক-গান' },
    { label: 'বাংলা-লিরিক › বাউল-গান', value: 'বাংলা-লিরিক/বাউল-গান' },
    { label: 'বাংলা-লিরিক › বিবিধ-বাংলা-গান', value: 'বাংলা-লিরিক/বিবিধ-বাংলা-গান' },
    { label: 'বাংলা-লিরিক › ব্যান্ড-ও-পপ-গানের-লিরিক', value: 'বাংলা-লিরিক/ব্যান্ড-ও-পপ-গানের-লিরিক' },
    { label: 'বাংলা-লিরিক › ভক্তিগীতি-গানের-লিরিক', value: 'বাংলা-লিরিক/ভক্তিগীতি-গানের-লিরিক' },
    { label: 'বাংলা-লিরিক › রবীন্দ্রসঙ্গীত', value: 'বাংলা-লিরিক/রবীন্দ্রসঙ্গীত' },
    { label: 'বাংলা-লিরিক › লালনগীতি', value: 'বাংলা-লিরিক/লালনগীতি' },
    { label: 'বাংলা-লিরিক › সিনেমার-গান', value: 'বাংলা-লিরিক/সিনেমার-গান' },
    { label: 'বিবিধ', value: 'বিবিধ' },
    { label: 'বিবিধ › অনুবাদ', value: 'বিবিধ/অনুবাদ' },
    { label: 'বিবিধ › কবিতা', value: 'বিবিধ/কবিতা' },
    { label: 'বিবিধ › গল্প-বিবিধ', value: 'বিবিধ/গল্প-বিবিধ' },
    { label: 'বিবিধ › চিঠি-পত্র', value: 'বিবিধ/চিঠি-পত্র' },
    { label: 'বিবিধ › ছড়া-বিবিধ', value: 'বিবিধ/ছড়া-বিবিধ' },
    { label: 'বিবিধ › জানা-অজানা › বাংলা-সাহিত্য', value: 'বিবিধ/জানা-অজানা/বাংলা-সাহিত্য' },
    { label: 'বিবিধ › জানা-অজানা › বাংলাদেশ-বিষয়ক', value: 'বিবিধ/জানা-অজানা/বাংলাদেশ-বিষয়ক' },
    { label: 'বিবিধ › জানা-অজানা › সাধারণ-জ্ঞান', value: 'বিবিধ/জানা-অজানা/সাধারণ-জ্ঞান' },
    { label: 'বিবিধ › ডায়েরি', value: 'বিবিধ/ডায়েরি' },
    { label: 'বিবিধ › প্রতিক্রিয়া', value: 'বিবিধ/প্রতিক্রিয়া' },
    { label: 'বিবিধ › প্রবন্ধ', value: 'বিবিধ/প্রবন্ধ' },
    { label: 'বিবিধ › বই-পরিচিতি', value: 'বিবিধ/বই-পরিচিতি' },
    { label: 'বিবিধ › বিশেষ-রচনা', value: 'বিবিধ/বিশেষ-রচনা' },
    { label: 'বিবিধ › সমালোচনা', value: 'বিবিধ/সমালোচনা' },
    { label: 'বিবিধ › সাক্ষাৎকার', value: 'বিবিধ/সাক্ষাৎকার' },
    { label: 'বিবিধ › স্মৃতিচারণ', value: 'বিবিধ/স্মৃতিচারণ' },
];
// Every book series on the site (from its series sitemap).
const SERIES = [
    { label: 'কোনো সিরিজ নয়', value: '' },
    { label: 'অয়ন জিমি সিরিজ', value: 'অয়ন-জিমি-সিরিজ' },
    { label: 'অর্জুন সিরিজ', value: 'অর্জুন-সিরিজ' },
    { label: 'অ্যাকশন সিরিজ', value: 'অ্যাকশন-সিরিজ' },
    { label: 'আর্সেন লুপাঁ সিরিজ', value: 'আর্সেন-লুপাঁ-সিরিজ' },
    { label: 'ঋজুদা সিরিজ', value: 'ঋজুদা-সিরিজ' },
    { label: 'একেনবাবু সিরিজ', value: 'একেনবাবু-সিরিজ' },
    { label: 'কর্নেল সিরিজ', value: 'কর্নেল-সিরিজ' },
    { label: 'কাকাবাবু সিরিজ', value: 'কাকাবাবু-সিরিজ' },
    { label: 'কালকূট সিরিজ', value: 'কালকূট-সিরিজ' },
    { label: 'কিরীটী অমনিবাস', value: 'কিরীটী-অমনিবাস' },
    { label: 'ক্রুসেড সিরিজ', value: 'ক্রুসেড-সিরিজ' },
    { label: 'গীতা সিরিজ', value: 'গীতা-সিরিজ' },
    { label: 'গোয়েন্দা ইন্দ্রনাথ রুদ্', value: 'গোয়েন্দা-ইন্দ্রনাথ-রুদ্' },
    { label: 'জেফরি ডিভার', value: 'জেফরি-ডিভার' },
    { label: 'টুনটুনি ও ছোটাচ্চু সিরিজ', value: 'টুনটুনি-ও-ছোটাচ্চু-সিরিজ' },
    { label: 'তিন গোয়েন্দা সিরিজ', value: 'তিন-গোয়েন্দা-সিরিজ' },
    { label: 'দস্যু বনহুর সিরিজ', value: 'দস্যু-বনহুর-সিরিজ' },
    { label: 'নীললোহিত সিরিজ', value: 'নীললোহিত-সিরিজ' },
    { label: 'পি কে বাসু কাঁটা সিরিজ', value: 'পি-কে-বাসু-কাঁটা-সিরিজ' },
    { label: 'প্রোফেসর শঙ্কু সিরিজ', value: 'প্রোফেসর-শঙ্কু-সিরিজ' },
    { label: 'ফাউন্ডেশন সিরিজ', value: 'ফাউন্ডেশন-সিরিজ' },
    { label: 'ফেলুদা সিরিজ', value: 'ফেলুদা-সিরিজ' },
    { label: 'ফ্রান্সিস সিরিজ', value: 'ফ্রান্সিস-সিরিজ' },
    { label: 'বাংলা পুরাণ', value: 'বাংলা-পুরাণ' },
    { label: 'বাংলা বেদ', value: 'বাংলা-বেদ' },
    { label: 'বাংলা মহাভারত', value: 'বাংলা-মহাভারত' },
    { label: 'বাংলা রামায়ণ', value: 'বাংলা-রামায়ণ' },
    { label: 'বাংলা হাদিস', value: 'বাংলা-হাদিস' },
    { label: 'ব্যোমকেশ বক্সী সিরিজ', value: 'ব্যোমকেশ-বক্সী-সিরিজ' },
    { label: 'মাসুদ রানা সিরিজ', value: 'মাসুদ-রানা-সিরিজ' },
    { label: 'মিসির আলি সিরিজ', value: 'মিসির-আলি-সিরিজ' },
    { label: 'রুদ্র প্রিয়ম সিরিজ', value: 'রুদ্র-প্রিয়ম-সিরিজ' },
    { label: 'শার্লক হোমস সিরিজ', value: 'শার্লক-হোমস-সিরিজ' },
    { label: 'সমরেশ মজুমদার', value: 'সমরেশ-মজুমদার' },
    { label: 'সাইমুম সিরিজ', value: 'সাইমুম-সিরিজ' },
    { label: 'সিগমা ফোর্স সিরিজ', value: 'সিগমা-ফোর্স-সিরিজ' },
    { label: 'সেবা অনুবাদ সিরিজ', value: 'সেবা-অনুবাদ-সিরিজ' },
    { label: 'সেবা ওয়েস্টার্ন সিরিজ', value: 'সেবা-ওয়েস্টার্ন-সিরিজ' },
    { label: 'সেবা কিশোর ক্লাসিক সিরিজ', value: 'সেবা-কিশোর-ক্লাসিক-সিরিজ' },
    { label: 'সেবা কুয়াশা সিরিজ', value: 'সেবা-কুয়াশা-সিরিজ' },
    { label: 'সেবা রোমান্টিক সিরিজ', value: 'সেবা-রোমান্টিক-সিরিজ' },
    { label: 'সেবা হরর সিরিজ', value: 'সেবা-হরর-সিরিজ' },
    { label: 'হিমু সিরিজ', value: 'হিমু-সিরিজ' },
    { label: 'হেনরি বিনস সিরিজ', value: 'হেনরি-বিনস-সিরিজ' },
    { label: 'হ্যারি পটার সিরিজ', value: 'হ্যারি-পটার-সিরিজ' },
];
/** "হুমায়ূন আহমেদ" -> "হুমায়ূন-আহমেদ" (the site's author slug style). */
const authorSlug = (name) => name
    .trim()
    .replace(/[.'’'"]/g, '')
    .replace(/\s+/g, '-');
class EBanglaLibrary {
    constructor() {
        this.id = 'ebanglalibrary';
        this.name = 'eBangla Library';
        this.icon = 'src/bn/ebanglalibrary/icon.png';
        this.site = 'https://www.ebanglalibrary.com';
        this.version = '1.0.1';
        // Filter `type` values are the serialized FilterTypes strings the app
        // expects ('Picker' = FilterTypes.Picker, 'Text' = FilterTypes.TextInput).
        this.filters = {
            category: {
                label: 'বিভাগ / Category',
                value: '',
                options: CATEGORIES,
                type: 'Picker',
            },
            series: {
                label: 'সিরিজ / Series',
                value: '',
                options: SERIES,
                type: 'Picker',
            },
            author: {
                label: 'লেখক / Author (নাম লিখুন)',
                value: '',
                type: 'Text',
            },
        };
    }
    async request(url) {
        const response = await (0, fetch_1.fetchApi)(url);
        if (!response.ok) {
            throw Object.assign(new Error(`eBangla Library: HTTP ${response.status}.`), { status: response.status });
        }
        return response;
    }
    async getHtml(url) {
        return (0, cheerio_1.load)(await (await this.request(url)).text());
    }
    /** Parse the WordPress archive article cards used by author, series,
     * category and search listings. */
    parseArchive($) {
        const novels = [];
        const seen = new Set();
        $('article').each((_, el) => {
            const link = $(el).find('a.entry-title-link').first();
            const href = link.attr('href');
            const name = link.text().replace(/\s+/g, ' ').trim();
            if (!href || !name)
                return;
            const path = new URL(href, this.site).pathname;
            if (seen.has(path))
                return;
            seen.add(path);
            const img = $(el).find('img').first();
            const cover = img.attr('data-src') || img.attr('src');
            novels.push({
                name,
                path,
                cover: cover && !cover.startsWith('data:')
                    ? new URL(cover, this.site).href
                    : undefined,
            });
        });
        return novels;
    }
    /** Parse the FacetWP result grid on the /books/ bookshelf (page 1). */
    parseBookshelf($) {
        const novels = [];
        const seen = new Set();
        $('.fwpl-result').each((_, el) => {
            const link = $(el).find("a[href*='/books/']").last();
            const href = link.attr('href');
            const name = link.text().replace(/\s+/g, ' ').trim();
            if (!href || !name)
                return;
            const path = new URL(href, this.site).pathname;
            if (!BOOK_PATH.test(path) || seen.has(path))
                return;
            seen.add(path);
            const img = $(el).find('img').first();
            const cover = img.attr('data-src') || img.attr('src');
            novels.push({
                name,
                path,
                cover: cover && !cover.startsWith('data:')
                    ? new URL(cover, this.site).href
                    : undefined,
            });
        });
        return novels;
    }
    async archivePage(basePath, pageNo) {
        const base = `${this.site}/${basePath}/`;
        const url = pageNo > 1 ? `${base}page/${pageNo}/` : base;
        return this.parseArchive(await this.getHtml(url));
    }
    async popularNovels(pageNo, options) {
        const filters = options?.filters;
        // Author filter wins (same precedence as the Parabaas plugin).
        const author = filters?.author?.value?.trim();
        if (author) {
            return this.archivePage(`authors/${enc(authorSlug(author))}`, pageNo);
        }
        const series = filters?.series?.value || '';
        if (series)
            return this.archivePage(`series/${enc(series)}`, pageNo);
        const category = filters?.category?.value || '';
        if (category) {
            return this.archivePage(`category/${enc(category)}`, pageNo);
        }
        // Default: the bookshelf's newest books. It server-renders a single
        // page of 60 and paginates by AJAX only, so there is no page 2 —
        // deeper browsing goes through the filters / search above.
        if (pageNo > 1)
            return [];
        return this.parseBookshelf(await this.getHtml(`${this.site}/books/`));
    }
    async parseNovel(novelPath) {
        const url = this.resolveUrl(novelPath);
        const $ = await this.getHtml(url);
        const isBook = BOOK_PATH.test(new URL(url).pathname);
        const ogTitle = $('meta[property="og:title"]').attr('content')?.trim() || '';
        const docTitle = $('title').first().text().trim();
        let title = (ogTitle || docTitle).replace(/\s+/g, ' ');
        const author = $("a[href*='/authors/']").first().text().trim();
        if (author && title.endsWith(`– ${author}`)) {
            title = title.slice(0, title.length - author.length - 2).trim();
        }
        else if (author && title.endsWith(`- ${author}`)) {
            title = title.slice(0, title.length - author.length - 2).trim();
        }
        if (!title)
            throw new Error('eBangla Library: no title was found.');
        const cover = $('meta[property="og:image"]').attr('content');
        const genres = [
            ...new Set($("a[href*='/category/'], a[href*='/series/']")
                .map((_, a) => $(a).text().trim())
                .get()
                .filter(Boolean)),
        ].join(',');
        // A book's chapters are its LearnDash lessons, in page order.
        let chapters = [];
        if (isBook) {
            const seen = new Set();
            $('a.ld-item-name').each((_, a) => {
                const href = $(a).attr('href');
                if (!href)
                    return;
                const path = new URL(href, this.site).pathname;
                if (seen.has(path))
                    return;
                seen.add(path);
                const name = $(a).find('.ld-item-title, .ld-lesson-title').first().text().trim() ||
                    $(a).text().replace(/\s+/g, ' ').trim();
                if (!name)
                    return;
                chapters.push({
                    name,
                    path,
                    chapterNumber: chapters.length + 1,
                });
            });
        }
        // Not a book (a regular post from a category listing), or a book
        // whose lesson list did not render: the page itself is the chapter.
        if (!chapters.length) {
            chapters = [{ name: title, path: novelPath, chapterNumber: 1 }];
        }
        // Summary: the book page's own intro — its .entry-content text up to
        // the lesson list ("Book Content"), minus the repeated title.
        let summary;
        if (isBook) {
            const text = $('.entry-content').first().text().replace(/\s+/g, ' ').trim();
            const cut = text.indexOf('Book Content');
            const intro = (cut > 0 ? text.slice(0, cut) : text)
                .replace(`${title} – ${author}`, '')
                .replace(`${title} - ${author}`, '')
                .replace(title, '')
                .replace(author, '')
                .replace(/^[–—\-\s]+/, '')
                .trim();
            if (intro.length > 40)
                summary = intro.slice(0, 500);
        }
        return {
            name: title,
            path: novelPath,
            cover: cover ? new URL(cover, this.site).href : undefined,
            summary,
            author: author || undefined,
            genres: genres || undefined,
            chapters,
        };
    }
    async parseChapter(chapterPath) {
        const url = this.resolveUrl(chapterPath);
        const $ = await this.getHtml(url);
        const body = $('.entry-content').first().clone();
        if (!body.length)
            return '';
        // Strip everything that is not the work itself: ads, scripts,
        // LearnDash navigation/progress widgets and the lesson's own
        // table-of-contents link list (সূচিপত্র).
        body
            .find('script, style, iframe, noscript, form, button, ins, ' +
            '.adsbygoogle, .ld-content-actions, .ld-progress, ' +
            '.ld-breadcrumbs, .ld-tabs-navigation, .wpProQuiz_content')
            .remove();
        body.children().each((_, el) => {
            const t = $(el).text().trim();
            if (t.startsWith('সূচিপত্র') && t.length < 120)
                $(el).remove();
        });
        return (body.html() || '').trim();
    }
    async searchNovels(searchTerm, pageNo) {
        const term = searchTerm.trim();
        if (!term)
            return [];
        const base = `${this.site}/`;
        const query = `?s=${encodeURIComponent(term)}`;
        const url = pageNo > 1 ? `${base}page/${pageNo}/${query}` : base + query;
        const results = this.parseArchive(await this.getHtml(url));
        // Search results mix books with lessons and posts — only books are
        // novels in this plugin's model.
        return results.filter(item => BOOK_PATH.test(item.path));
    }
    resolveUrl(path) {
        const url = new URL(path, this.site);
        if (url.origin !== this.site)
            throw new Error('eBangla Library: invalid page address.');
        return url.href;
    }
}
exports.default = new EBanglaLibrary();

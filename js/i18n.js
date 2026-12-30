const STR = {
  fa: {
    title: 'رنگ‌باز', tagline: 'رنگ را بریز، هم بزن، دقیق بساز',
    daily: 'رنگ‌های امروز', practice: 'تمرین آزاد', arena: 'میدان زنده', room: 'اتاق خصوصی',
    colorN: 'رنگ {n} از {t}', fresh: 'قوطی تازه', undo: 'برگرد', mix: 'هم بزن!', mixing: 'در حال هم زدن…',
    hintPour: 'یک قوطی رنگ را نگه دار تا بریزد • یک ضربه = یک قطره', hintMix: 'آماده‌ای؟ «هم بزن!» فقط یک بار است',
    full: 'قوطی پر شد!', ml: 'میلی‌لیتر', target: 'هدف', yours: 'رنگ تو', points: 'امتیاز', next: 'رنگ بعدی', finish: 'پایان امروز',
    share: 'اشتراک‌گذاری', copied: 'کپی شد!', recipe: 'دستور اصلی', hintMore: 'دفعه‌ی بعد کمی {p} بیشتر', hintLess: 'دفعه‌ی بعد کمی {p} کمتر',
    perfect: 'بی‌نقص!', great: 'عالی!', good: 'خوب', meh: 'نزدیک بود', bad: 'ای وای',
    dailyDone: 'رنگ‌های امروز تمام شد', totalToday: 'امتیاز امروز', streak: 'روزهای پیاپی', best: 'بهترین', played: 'روزهای بازی', nextIn: 'رنگ‌های بعدی تا',
    online: 'آنلاین', you: 'تو', roundIn: 'دور بعد تا', roundResults: 'گالری این دور', session: 'جدول کل', noOne: 'هنوز کسی هم نزده', waitReveal: 'منتظر بقیه…', live: 'زنده',
    arenaInfo: 'همه‌ی کسانی که الان در سایت هستند هم‌زمان یک رنگ را می‌سازند. هر دور ۴۰ ثانیه.', roomInfo: 'یک کد بساز و لینک را برای دوستانت بفرست.',
    createRoom: 'ساخت اتاق', joinRoom: 'ورود', roomCode: 'کد اتاق', copyLink: 'کپی لینک دعوت', nickname: 'اسم تو', lang: 'English',
    howTo: 'چطور بازی کنم؟', howToBody: '۱. به کارت بالا نگاه کن: باید همین رنگ را بسازی.\n۲. قوطی‌های رنگ (قرمز، زرد، آبی، سفید، سیاه) را نگه دار تا بریزند؛ هرچه بیشتر نگه داری جریان تندتر می‌شود. یک ضربه یعنی یک قطره.\n۳. رنگ‌ها مثل رنگ واقعی قاطی می‌شوند: زرد و آبی سبز می‌شوند و کمی سیاه خیلی اثر دارد.\n۴. «هم بزن!» را بزن. فقط یک بار می‌توانی هم بزنی و امتیازت از ۱۰۰ حساب می‌شود.\nدر «میدان زنده» با همه‌ی کسانی که همین الان در سایت هستند، بدون سرور و مستقیم مرورگر به مرورگر، رقابت می‌کنی و رنگ زنده‌ی رقیب‌ها را هم می‌بینی.',
    close: 'بستن', p2pOff: 'اتصال هم‌تابه‌هم برقرار نشد؛ تنها بازی می‌کنی', worldToday: 'امروز بین آنلاین‌ها',
    sound: 'صدا', hardMode: 'حالت سخت (بدون کد رنگ)', settings: 'تنظیمات', rivals: 'رقبا',
    shareText: 'رنگ‌باز {d} — {s} از ۳۰۰', timeUp: 'وقت تمام شد', perDrop: 'هر قطره {v} میلی‌لیتر',
  },
  en: {
    title: 'Rangbaz', tagline: 'Pour it, swirl it, nail the colour',
    daily: "Today's colours", practice: 'Practice', arena: 'Live arena', room: 'Private room',
    colorN: 'Colour {n} of {t}', fresh: 'Fresh tin', undo: 'Undo', mix: 'Mix!', mixing: 'Mixing…',
    hintPour: 'Hold a paint to pour • tap for one drop', hintMix: 'Ready? You only get one Mix',
    full: 'The tin is full!', ml: 'ml', target: 'Target', yours: 'Yours', points: 'points', next: 'Next colour', finish: "Finish today",
    share: 'Share', copied: 'Copied!', recipe: 'Original recipe', hintMore: 'Next time: a little more {p}', hintLess: 'Next time: a little less {p}',
    perfect: 'Perfect!', great: 'Great!', good: 'Good', meh: 'Close', bad: 'Oops',
    dailyDone: "Today's colours are done", totalToday: "Today's score", streak: 'Streak', best: 'Best', played: 'Days played', nextIn: 'Next colours in',
    online: 'online', you: 'you', roundIn: 'Next round in', roundResults: 'Round gallery', session: 'Leaderboard', noOne: 'Nobody has mixed yet', waitReveal: 'Waiting for others…', live: 'live',
    arenaInfo: 'Everyone on the site right now mixes the same colour at the same time. 40-second rounds.', roomInfo: 'Make a code and send the link to your friends.',
    createRoom: 'Create room', joinRoom: 'Join', roomCode: 'Room code', copyLink: 'Copy invite link', nickname: 'Your name', lang: 'فارسی',
    howTo: 'How to play', howToBody: '1. Look at the chip at the top: that is the colour to match.\n2. Hold a paint (red, yellow, blue, white, black) to pour; the longer you hold, the heavier the stream. Tap for a single drop.\n3. Paint mixes like real pigment: blue and yellow make green, and a little black goes a long way.\n4. Hit “Mix!”. You only get one mix per colour, scored out of 100.\nIn the Live arena you play against everyone on the site right now, browser to browser with no server, and you can watch your rivals’ colours live.',
    close: 'Close', p2pOff: 'Peer-to-peer unavailable; playing solo', worldToday: 'Today among online players',
    sound: 'Sound', hardMode: 'Hard mode (no hex code)', settings: 'Settings', rivals: 'Rivals',
    shareText: 'Rangbaz {d} — {s}/300', timeUp: "Time's up", perDrop: 'one drop = {v} ml',
  },
};
let lang = localStorage.getItem('rangbaz.lang') || 'en';
export const getLang = () => lang;
export function setLang(l) { lang = l; localStorage.setItem('rangbaz.lang', l); applyDir(); }
export function applyDir() { document.documentElement.lang = lang; document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr'; }
export function t(key, vars) { let s = STR[lang][key] ?? STR.en[key] ?? key; if (vars) for (const k in vars) s = s.replace('{' + k + '}', vars[k]); return s; }
export function num(n, d = 0) { const o = { minimumFractionDigits: d, maximumFractionDigits: d }; return Number(Number(n).toFixed(d)).toLocaleString(lang === 'fa' ? 'fa-IR' : 'en-US', o); }
export function translatePage() {
  document.querySelectorAll('[data-t]').forEach(el => { el.textContent = t(el.dataset.t); });
  document.querySelectorAll('[data-ta]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.ta)); el.title = t(el.dataset.ta); });
}

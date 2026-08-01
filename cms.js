// ============================================================
// cms.js — Website Content management for the public index.html
//
// All the editable text/lists on the home page live in a single
// Firestore document:  siteContent/index
//
// • index.html  calls applySiteContent()  → paints saved values onto
//   the page. Anything NOT saved keeps the built-in text that is
//   already in index.html, so the site never looks empty.
// • site-content.html (admin) uses SITE_CONTENT_DEFAULTS +
//   getSiteContent()/saveSiteContent() to load and save every field.
//
// Plain classic script (no modules) — same style as the rest of the site.
// ============================================================

const SITE_CONTENT_DOC = { col: 'siteContent', id: 'index' };

/* -------------------- Default content (mirrors index.html) -------------------- */
const SITE_CONTENT_DEFAULTS = {
  // Top bar + brand
  phone: '0312-3456789',
  email: 'info@haseebschool.edu.pk',
  hours: 'Mon–Sat · 8:00 AM – 2:00 PM',
  schoolName: 'Al-Haseeb Model Sec. School',
  brandTagline: 'Since day one · اقرأ',

  // Hero
  heroEyebrow: 'Al-Haseeb Model Sec. School',
  heroHeading: 'Where learning begins with',
  heroWord: 'اقرأ',
  heroLead: 'A caring school offering quality education from primary through secondary — building strong foundations, good character, and confident young learners.',
  heroBtn1: 'View Classes & Fees',
  heroBtn2: 'Why Choose Us',
  heroTrust1: 'Classes 1–10',
  heroTrust2: 'Experienced faculty',
  heroTrust3: 'Transparent fees',
  chip1Title: 'Primary–Secondary', chip1Sub: 'Classes 1 to 10',
  chip2Title: 'Rooted in اقرأ',    chip2Sub: 'Read. Learn. Rise.',
  chip3Title: 'Caring campus',      chip3Sub: 'Safe & disciplined',

  // Subjects marquee
  subjects: ['English','Urdu','Mathematics','Science','Islamiyat','Computer','Social Studies','Pakistan Studies','Arabic','General Knowledge'],

  // About
  aboutBrandName: 'Al-Haseeb Model Sec. School',
  aboutBrandSub: 'AHMSS · Read. Learn. Rise.',
  aboutEyebrow: 'About the School',
  aboutHeading: 'A caring place to learn, grounded in values',
  aboutP1: 'Al-Haseeb Model Sec. School offers a structured education from primary through secondary, built on the spirit of اقرأ — "Read." Our focus is simple: real understanding, good character, and steady progress for every child.',
  aboutP2: 'With experienced teachers, a disciplined environment, and a clear, transparent fee structure, we give families the confidence that their child is in good hands.',
  aboutPoint1: 'Structured Classes 1–10',
  aboutPoint2: 'Experienced, caring faculty',
  aboutPoint3: 'Safe, disciplined campus',
  aboutPoint4: 'Regular exams & assessment',

  // Why choose us
  whyEyebrow: 'Why Choose Us',
  whyHeading: 'Why families choose Al-Haseeb',
  whySub: 'Everything we do is built around one goal — helping every child learn well and grow with confidence.',
  whyCards: [
    { tone:'green', icon:'🎓', title:'Quality Education',       text:'A structured curriculum from primary through secondary, focused on real understanding — not rote learning.' },
    { tone:'blue',  icon:'👩‍🏫', title:'Caring, Skilled Faculty', text:'Experienced teachers who know each student by name and track their progress closely.' },
    { tone:'gold',  icon:'📝', title:'Regular Assessment',      text:'Transparent, term-wise exams so parents always know exactly how their child is doing.' },
    { tone:'green', icon:'📖', title:'Reading Culture',         text:'Rooted in "اقرأ", we make reading and curiosity a daily habit from the earliest classes.' },
    { tone:'blue',  icon:'🧪', title:'Science & Computer',      text:'Hands-on learning in science and computer basics alongside core subjects.' },
    { tone:'gold',  icon:'🕌', title:'Values & Discipline',     text:'A respectful, safe campus that balances academics with good conduct and character.' },
    { tone:'green', icon:'💰', title:'Transparent Fees',        text:'Clear, published fees for every class and session — no surprises, easy to plan for.' },
    { tone:'blue',  icon:'🤝', title:'Parent Partnership',      text:'We keep families closely involved in every step of their child\'s education.' }
  ],

  // Stats band (the middle two numbers are pulled live from the fee data)
  stat1Num: '1–10',   stat1Label: 'Classes offered',
  stat2Label: 'Classes with published fees',
  stat3Label: 'Academic sessions on record',
  stat4Num: 'اقرأ',   stat4Label: 'The spirit we teach by',

  // Fees section
  feesEyebrow: 'Fee Structure',
  feesHeading: 'Classes & Fees',
  feesSub: 'The official monthly and annual fees for each class, by academic session. Pick a year to filter.',
  feesNote: 'For admissions or fee payment, please contact the school office — details below.',

  // FAQ
  faqEyebrow: 'Good to Know',
  faqHeading: 'Frequently Asked Questions',
  faqItems: [
    { q:'Which classes does the school offer?', a:'Al-Haseeb Model Sec. School offers classes from primary through secondary (Classes 1–10), with sections tagged to each academic session.' },
    { q:'How are the fees structured?',         a:'Each class has an official monthly fee and an annual fee, listed above by academic session so you can plan ahead with no surprises.' },
    { q:'How do I get admission?',              a:'Admissions are handled at the school office. Please visit us during office hours — see the contact details below — and our team will guide you through the process.' },
    { q:'Are there any concessions?',           a:'For any concession or special case, please speak with the office directly — they\'ll be happy to help.' }
  ],

  // Contact CTA
  contactEyebrow: 'Get in Touch',
  contactHeading: 'Visit us for admissions & fees',
  contactText: 'Our team is happy to help with enrollment, fee details, and any questions about your child\'s education.',
  address: 'School address here',
  contactPhoneSub: 'Call the school office',
  contactEmailSub: 'Email us anytime',
  contactAddressSub: 'Mon–Sat, 8:00 AM – 2:00 PM',

  // Footer
  footerTagline: 'Quality education rooted in اقرأ — read, learn, and rise.'
};

const CMS_TONE = {
  green: 'background:var(--green-soft);color:var(--green)',
  blue:  'background:var(--blue-soft);color:var(--blue)',
  gold:  'background:var(--gold-soft);color:var(--gold-deep)'
};

function cmsEsc(str){
  return String(str == null ? '' : str)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

/* -------------------- Read / Write -------------------- */
async function getSiteContentRaw(){
  try {
    const snap = await getDoc(doc(db, SITE_CONTENT_DOC.col, SITE_CONTENT_DOC.id));
    return snap.exists() ? (snap.data() || {}) : {};
  } catch(e){
    console.error('Could not load site content:', e);
    return {};
  }
}

/** Defaults merged with whatever is saved — used to prefill the editor form. */
async function getSiteContent(){
  const saved = await getSiteContentRaw();
  return { ...structuredCloneSafe(SITE_CONTENT_DEFAULTS), ...saved };
}

async function saveSiteContent(data){
  await setDoc(doc(db, SITE_CONTENT_DOC.col, SITE_CONTENT_DOC.id), {
    ...data,
    updatedAt: serverTimestamp()
  });
}

function structuredCloneSafe(obj){
  return JSON.parse(JSON.stringify(obj));
}

/* -------------------- Paint saved content onto index.html -------------------- */
async function applySiteContent(){
  const data = await getSiteContentRaw(); // raw: only override what admin actually saved
  if (!data || !Object.keys(data).length) return;

  // 1) Simple text nodes
  Object.keys(data).forEach(key => {
    const val = data[key];
    if (val == null || typeof val !== 'string' || val === '') return;
    document.querySelectorAll('[data-cms="' + key + '"]').forEach(el => {
      el.textContent = val;
      if (el.tagName === 'A'){
        if (key === 'phone') el.setAttribute('href', 'tel:' + val.replace(/[^\d+]/g, ''));
        if (key === 'email') el.setAttribute('href', 'mailto:' + val);
      }
    });
  });

  // 2) Subjects marquee (doubled for a seamless scroll)
  if (Array.isArray(data.subjects) && data.subjects.length){
    const track = document.getElementById('marqueeTrack');
    if (track){
      const one = data.subjects.map(s => '<span>' + cmsEsc(s) + '</span>').join('');
      track.innerHTML = one + one;
    }
  }

  // 3) Why-choose-us cards
  if (Array.isArray(data.whyCards) && data.whyCards.length){
    const grid = document.getElementById('valueGrid');
    if (grid){
      grid.innerHTML = data.whyCards.map(c => `
        <div class="value reveal in">
          <div class="vi" style="${CMS_TONE[c.tone] || CMS_TONE.green}">${cmsEsc(c.icon)}</div>
          <h4>${cmsEsc(c.title)}</h4>
          <p>${cmsEsc(c.text)}</p>
        </div>`).join('');
    }
  }

  // 4) FAQ items
  if (Array.isArray(data.faqItems) && data.faqItems.length){
    const list = document.getElementById('faqList');
    if (list){
      list.innerHTML = data.faqItems.map(f => `
        <details class="q"><summary>${cmsEsc(f.q)}</summary>
          <p>${cmsEsc(f.a)}</p></details>`).join('');
    }
  }
}

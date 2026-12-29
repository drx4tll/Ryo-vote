/* المشترك بين الصفحتين: الاتصال بقاعدة البيانات والأدوات */
const C = window.VOTE_CONFIG || {}, LIVE = !!C.firebase?.apiKey;
const $ = id => document.getElementById(id);
// كل النصوص تدخل كنص عادي وليس HTML
function h(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.flat().filter(k => k != null && k !== false && k !== ''));
  return e;
}
const newId = () => 'c' + Math.random().toString(36).slice(2, 9);
const mem = {};
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('sv2-' + k)) ?? mem[k] ?? d } catch { return mem[k] ?? d } },
  set(k, v) { mem[k] = v; try { localStorage.setItem('sv2-' + k, JSON.stringify(v)) } catch {} }
};
const DEF = { name: 'ليلة الجوائز', title: 'من يستحق الجائزة؟', text: 'صوّت لنجومك في كل فئة', endsAt: 0, live: false, paused: false, door: true, check: true, chan: 'ryo19', minLevel: 10, minDays: 30, needFollow: true, url: '', say: 'صوّتت لـ «{المرشح}» في فئة «{الفئة}» 🏆\nدورك الحين، صوّت من هنا:', sayAll: 'هذي اختياراتي في {الموقع} 🏆\nدورك الحين، صوّت من هنا:', discord: '', x: '', kick: '', tiktok: '', youtube: '', instagram: '' };
const LINKS = { kick: 'كيك', x: 'X', discord: 'ديسكورد', tiktok: 'تيك توك', youtube: 'يوتيوب', instagram: 'انستقرام' };
// ألوان هادئة توزّع على الفئات بالترتيب، ويمكن اختيارها من لوحة التحكم
const TINTS = ['#a9c8ff', '#cbbcff', '#a6e4cd', '#ffd0b3', '#ffbccf', '#f0e0ad', '#a4e2ee', '#e6bff2', '#cfe6a8', '#ffc3b8'];
const tintOf = p => { const i = polls ? polls.findIndex(x => x.id === p?.id) : -1; return /^#[0-9a-f]{6}$/i.test(p?.color || '') ? p.color : TINTS[Math.max(0, i) % TINTS.length] };
const nominees = n => n === 0 ? 'لا يوجد مرشحون' : n === 1 ? 'مرشح واحد' : n === 2 ? 'مرشحان' : n + (n < 11 ? ' مرشحين' : ' مرشحًا');

/* ---------- المعاينة: كل شيء في هذا الجهاز ---------- */
function demoApi() {
  const seed = () => {
    const polls = {};
    ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة'].forEach((n, i) => polls['cat' + (i + 1)] = { title: 'الفئة ' + n, desc: '', order: i + 1, open: true, options: [1, 2, 3, 4].map(k => ({ id: 'n' + k, name: 'المرشح ' + k })) });
    return { settings: { ...DEF, endsAt: Date.now() + 7 * 864e5 }, polls };
  };
  // طلبات مثال للمعاينة فقط
  const voters = () => store.get('voters') || { a: { user: 'example_1', level: 31, born: '2023-05-02', at: Date.now() - 24e4, status: 'ok' }, b: { user: 'example_2', level: 12, born: '2024-11-20', at: Date.now() - 9e4, status: 'ok' } };
  let main = store.get('main') || seed(), cb, owner = null;
  const emit = () => { store.set('main', main); cb(structuredClone(main), store.get('winners', [])) };
  return {
    watch(f) {
      cb = f; emit();
      // أي تعديل من لوحة التحكم يصل للموقع المفتوح مباشرة
      addEventListener('storage', e => { if (/^sv2-(main|winners)$/.test(e.key)) { main = store.get('main') || main; cb(structuredClone(main), store.get('winners', [])) } });
    },
    // نتيجة فحص وهمية للمعاينة: اكتب new لتشاهد حسابًا مرفوضًا
    async check(user) {
      await new Promise(r => setTimeout(r, 500));
      if (user === 'none') return { error: 'none' };
      const bad = user === 'new', level = bad ? 1 : 24, days = bad ? 4 : 690, t = { level: level >= S.minLevel, days: days >= S.minDays, follow: !S.needFollow || !bad, banned: true };
      return { ok: Object.values(t).every(Boolean), user, name: user, level, days, born: new Date(Date.now() - days * 864e5).toISOString().slice(0, 10), tests: t };
    },
    async enter(user, proof) {
      const all = voters();
      if (Object.values(all).some(v => v.user === user && v.status === 'ok')) throw Error('taken');
      all.me = { user, at: Date.now(), status: 'ok', ...proof }; store.set('voters', all);
    },
    me(f) { const g = () => f(voters().me || null); g(); addEventListener('storage', e => e.key === 'sv2-voters' && g()) },
    async vote() { if (voters().me?.status !== 'ok') throw 0 }, async mine() { return null },
    async votes(p) {
      const all = voters(), mine = { me: store.get('voted', {}), a: { cat1: 'n1', cat2: 'n3', cat3: 'n2' }, b: { cat1: 'n1', cat2: 'n4' } };
      return Object.keys(all).filter(i => all[i].status === 'ok' && mine[i]?.[p.id]).map(i => ({ id: i, user: all[i].user, choice: mine[i][p.id], at: all[i].at }));
    },
    async counts(p) { const v = await this.votes(p); return p.options.map(o => v.filter(x => x.choice === o.id).length) },
    async votesOf(id) { const o = {}; for (const p of polls) { const v = (await this.votes(p)).find(x => x.id === id); if (v) o[p.id] = v.choice } return o },
    async photos(id) { return store.get('photos', {})[id] || {} },
    isAdmin: () => owner === true, checking: () => owner === null,
    async onAdmin(f) {
      try { if (parent !== self && parent.voteOwner === true) owner = true } catch {}
      if (!owner) try { owner = window.claude?.use ? !!(await (await window.claude.use('user'))?.isOwner()) : false } catch { owner = false }
      f();
    },
    async login() {}, async logout() {},
    watchVoters(f) { const g = () => f(Object.entries(voters()).map(([id, v]) => ({ ...v, id }))); this.poke = g; g(); addEventListener('storage', e => e.key === 'sv2-voters' && g()) },
    async kickOut(v) { const all = voters(); all[v.id].status = 'ban'; store.set('voters', all); if (v.id === 'me') store.set('voted', {}); this.poke() },
    async saveSettings(s) { main.settings = s; emit() },
    async savePoll(p, ph) { const { id, ...r } = p; if (ph) store.set('photos', { ...store.get('photos', {}), [id]: ph }); main.polls[id] = r; emit() },
    async removePoll(id) { delete main.polls[id]; emit() },
    async announce(list) { store.set('winners', list); emit() }
  };
}

/* ---------- الموقع الفعلي: Firebase ---------- */
async function liveApi() {
  const base = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-';
  const [A, U, F] = await Promise.all(['app', 'auth', 'firestore'].map(x => import(base + x + '.js')));
  const app = A.initializeApp(C.firebase), K = C.appCheckKey && await import(base + 'app-check.js');
  const lock = a => { if (K) K.initializeAppCheck(a, { provider: new K.ReCaptchaEnterpriseProvider(C.appCheckKey), isTokenAutoRefreshEnabled: true }) };
  lock(app);
  const auth = U.getAuth(app), db = F.getFirestore(app);
  let signing;
  const uid = async () => {
    await auth.authStateReady();
    if (!auth.currentUser) await (signing ??= U.signInAnonymously(auth).finally(() => signing = null));
    return auth.currentUser.uid;
  };
  const voter = {
    watch(f, bad) {
      let m, w = [];
      F.onSnapshot(F.doc(db, 'site', 'main'), s => { m = s.data() || {}; f(m, w) }, bad);
      F.onSnapshot(F.doc(db, 'site', 'winners'), s => { w = s.data()?.list || []; if (m) f(m, w) }, () => {});
    },
    // الاسم يُحجز مع الدخول في نفس اللحظة، فلا يدخل به شخصان
    async check(user) {
      if (!C.kickCheck) throw Error('setup');
      const r = await fetch(C.kickCheck.replace(/\/$/, '') + '/?' + new URLSearchParams({ user, uid: await uid() }));
      return r.json();
    },
    async enter(user, proof) {
      const id = await uid(), r = F.doc(db, 'voters', id), n = F.doc(db, 'names', user), b = F.writeBatch(db);
      b.set(n, { by: id }); b.set(r, { user, at: F.serverTimestamp(), status: 'ok', ...proof });
      try { await b.commit() }
      catch (e) {
        if ((await F.getDoc(r)).exists()) return;
        if ((await F.getDoc(n)).exists()) throw Error('taken');
        throw e;
      }
    },
    async me(f) { await auth.authStateReady(); if (!auth.currentUser) return f(null); F.onSnapshot(F.doc(db, 'voters', auth.currentUser.uid), s => f(s.data() || null), () => {}) },
    // رقم المستند هو هوية الجهاز، وقواعد الخادم تمنع إنشاءه مرتين أو تعديله
    async vote(p, choice) { await F.setDoc(F.doc(db, 'polls', p, 'votes', await uid()), { choice, at: F.serverTimestamp() }) },
    async mine(p) { const s = await F.getDoc(F.doc(db, 'polls', p, 'votes', await uid())); return s.exists() ? s.data().choice : null },
    async counts(p) {
      await uid();
      const col = F.collection(db, 'polls', p.id, 'votes');
      return Promise.all(p.options.map(async o => (await F.getCountFromServer(F.query(col, F.where('choice', '==', o.id)))).data().count));
    },
    async photos(id) { return (await F.getDoc(F.doc(db, 'media', id))).data()?.photos || {} }
  };
  return window.adminApi ? { ...voter, ...adminApi({ A, U, F, db, lock }) } : voter;
}

/* ---------- الحالة ---------- */
let api, S = { ...DEF }, polls = null, winners = [], run = 0;
const cache = {};
const photos = id => cache[id] ??= api.photos(id).catch(() => { delete cache[id]; return {} });
const closed = () => S.endsAt > 0 && Date.now() >= S.endsAt;
const entered = () => store.get('name') && (store.get('status') === 'ok' || closed()) ? store.get('name') : null;
const stopped = () => closed() || S.paused;
const voted = () => store.get('voted', {});
const setVoted = (id, c) => store.set('voted', { ...voted(), [id]: c });
const pic = (name, src) => {
  const e = h('div', { className: 'pic' }, src ? '' : name.trim().replace(/^ال(?=..)/, '')[0] || '؟');
  if (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(src || '')) e.style.backgroundImage = `url(${src})`;
  return e;
};
const BODY = 'M40 32H296L387 157 303 237 386 371H279L211 256H150L37 371V253L119 173H293L254 117H125Z', TRI = 'M38 73 110 140 38 212Z';
const MARK = `<svg viewBox="20 16 384 372" aria-hidden="true"><path d="${BODY}" fill="#e3e9f5"/><path d="${TRI}" style="fill:var(--tint)"/></svg>`;
const STAR = '<svg viewBox="0 0 96 96" aria-hidden="true" style="color:var(--tint)"><path d="M30 18 78 48 30 78Z" fill="currentColor"/><path d="M30 18 78 48 44 48Z" fill="#fff" opacity=".55"/><path d="M30 18V78L44 48Z" fill="#17203a" opacity=".28"/></svg>';
const SEAL = '<svg viewBox="0 0 96 96" aria-hidden="true" style="color:var(--tint)"><path d="M20 8H76L88 20V76L76 88H20L8 76V20Z" fill="currentColor"/><path d="M20 8H76L88 20 8 76V20Z" fill="#fff" opacity=".4"/><path d="m28 49 14 14 27-31" fill="none" stroke="#17203a" stroke-width="8"/></svg>';
const icon = s => { const t = document.createElement('template'); t.innerHTML = s; return t.content };

// يشغّل الاتصال ويستدعي onData مع كل تغيير
async function connect(onData, fail) {
  try {
    api = LIVE ? await liveApi() : demoApi();
    api.watch((m, w) => {
      S = { ...DEF, ...m.settings }; winners = w;
      polls = Object.entries(m.polls || {}).map(([id, p]) => ({ ...p, id })).sort((a, b) => a.order - b.order);
      onData();
    }, fail);
  } catch { api = null; fail() }
}

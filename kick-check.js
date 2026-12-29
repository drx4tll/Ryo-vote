// فاحص حسابات كيك - يعمل على Cloudflare Workers
// المتغيرات (Settings ثم Variables and Secrets):
//   SECRET  = نفس الجملة السرية التي وضعتها في قواعد Firebase
//   PROJECT = رقم مشروع Firebase (projectId)
const DEFAULTS = { chan: 'ryo19', minLevel: 10, minDays: 30, needFollow: true };

const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': 'no-store' } });

// الشروط تأتي من لوحة التحكم، وإذا لم تصل نستخدم الشروط المكتوبة فوق
async function conditions(env) {
  if (!env.PROJECT) return DEFAULTS;
  try {
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${env.PROJECT}/databases/(default)/documents/site/main?mask.fieldPaths=settings`, { cf: { cacheTtl: 20, cacheEverything: true } });
    const f = (await r.json()).fields.settings.mapValue.fields;
    const num = (k, d) => f[k] ? Number(f[k].integerValue ?? f[k].doubleValue ?? d) : d;
    return { chan: f.chan?.stringValue || DEFAULTS.chan, minLevel: num('minLevel', DEFAULTS.minLevel), minDays: num('minDays', DEFAULTS.minDays), needFollow: f.needFollow?.booleanValue ?? DEFAULTS.needFollow };
  } catch { return DEFAULTS }
}

async function lookup(chan, user) {
  const r = await fetch(`https://kick.com/api/v2/channels/${chan}/users/${user}`, { headers: { accept: 'application/json', 'user-agent': 'RyoVote/1.0 (+https://kick.com/ryo19)' } });
  if (r.status === 404) return null;
  if (!r.ok) throw Error('kick ' + r.status);
  return r.json();
}

export default {
  async fetch(req, env) {
    const q = new URL(req.url).searchParams, uid = q.get('uid') || '';
    let user = (q.get('user') || '').trim().toLowerCase();
    if (!user) return reply({ ready: true, secret: !!env.SECRET, project: !!env.PROJECT });
    if (!/^[a-z0-9_-]{2,30}$/.test(user) || !/^[A-Za-z0-9]{0,128}$/.test(uid)) return reply({ error: 'bad' }, 400);
    const c = await conditions(env);
    let v;
    try {
      v = await lookup(c.chan, user);
      // عنوان الحساب في كيك يستبدل _ بـ -
      if (!v && user.includes('_')) v = await lookup(c.chan, user.replaceAll('_', '-'));
    } catch (e) { return reply({ error: 'kick', detail: String(e.message) }, 502) }
    if (!v) return reply({ error: 'none' });

    user = String(v.slug || '').toLowerCase();
    const level = Number((v.badges_v2 || []).find(b => b.name === 'level')?.metadata?.level) || 0;
    const made = Date.parse(v.created_at), days = made ? Math.floor((Date.now() - made) / 864e5) : 0, born = made ? new Date(made).toISOString().slice(0, 10) : '';
    const follows = !!v.following_since || !!v.is_channel_owner;
    const tests = { level: level >= c.minLevel, days: days >= c.minDays, follow: !c.needFollow || follows, banned: !v.banned };
    const ok = Object.values(tests).every(Boolean);
    const out = { ok, user, name: v.username, pic: v.profile_pic, level, days, born, follows, tests, need: c };
    if (ok && uid && env.SECRET) {
      // توقيع تتحقق منه قواعد Firebase، فلا يدخل أحد بدون فحص
      const text = [env.SECRET, uid, user, level, born, env.SECRET].join('|');
      const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      out.sig = [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
    }
    return reply(out);
  }
};

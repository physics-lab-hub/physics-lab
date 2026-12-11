'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const views = require('./views');

const ROOT = __dirname;
const CONTENT_PATH = path.join(ROOT, 'content', 'course.json');
const DB_PATH = path.join(ROOT, 'data', 'db.json');
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 3000);

/* ---------------- content ---------------- */
function loadContent() {
  return JSON.parse(fs.readFileSync(CONTENT_PATH, 'utf8'));
}
function saveContent(c) {
  fs.writeFileSync(CONTENT_PATH, JSON.stringify(c, null, 2));
}
function findCourse(content, cid) {
  return content.courses.find(c => c.id === cid) || null;
}
function findExperiment(course, eid) {
  return course ? course.experiments.find(e => e.id === eid) || null : null;
}

/* ---------------- store ---------------- */
// Local runs use data/db.json. When DATABASE_URL is set (hosted deploy), the same document
// lives in one Postgres row, so sign-ups and progress survive restarts.
const USE_PG = !!process.env.DATABASE_URL;
let pool = null;
if (USE_PG) {
  const { Pool } = require('pg');
  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) ? false : { rejectUnauthorized: false },
    max: 3,
  });
}
const EMPTY_DB = () => ({ users: [], progress: {}, ownerAssigned: false });

function loadDbFile() {
  try {
    const d = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    d.users = d.users || []; d.progress = d.progress || {};
    return d;
  } catch (e) {
    return EMPTY_DB();
  }
}
async function loadDbFromPg() {
  await pool.query('CREATE TABLE IF NOT EXISTS app_state (id text PRIMARY KEY, doc jsonb NOT NULL)');
  const r = await pool.query('SELECT doc FROM app_state WHERE id = $1', ['main']);
  if (!r.rows.length) return EMPTY_DB();
  const d = r.rows[0].doc;
  d.users = d.users || []; d.progress = d.progress || {};
  return d;
}
let db = USE_PG ? EMPTY_DB() : loadDbFile();
let dbLoaded = !USE_PG;

let saveTimer = null;
let saving = Promise.resolve();
function saveDb() {
  if (!USE_PG) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
    return;
  }
  // coalesce bursts of writes into one upsert
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    const snapshot = JSON.stringify(db);
    saving = saving
      .then(() => pool.query(
        'INSERT INTO app_state (id, doc) VALUES ($1, $2) ON CONFLICT (id) DO UPDATE SET doc = EXCLUDED.doc',
        ['main', snapshot],
      ))
      .catch(e => console.error('db save failed', e.message));
  }, 50);
}
async function flushDb() {
  if (!USE_PG) return;
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  await pool.query(
    'INSERT INTO app_state (id, doc) VALUES ($1, $2) ON CONFLICT (id) DO UPDATE SET doc = EXCLUDED.doc',
    ['main', JSON.stringify(db)],
  );
}
function hashPassword(pw, salt) {
  salt = salt || crypto.randomBytes(16).toString('hex');
  return { salt, hash: crypto.scryptSync(pw, salt, 64).toString('hex') };
}
function verifyPassword(user, pw) {
  const h = crypto.scryptSync(pw, user.salt, 64).toString('hex');
  const a = Buffer.from(h, 'hex'), b = Buffer.from(user.passHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function createUser(name, email, password) {
  const { salt, hash } = hashPassword(password);
  const isOwner = !db.users.some(u => u.role === 'owner');
  const user = {
    id: 'u-' + crypto.randomBytes(6).toString('hex'),
    name: name.trim(),
    email: email.trim().toLowerCase(),
    salt, passHash: hash,
    role: isOwner ? 'owner' : 'student',
    createdAt: new Date().toISOString(),
  };
  db.users.push(user);
  if (isOwner) db.ownerAssigned = true;
  saveDb();
  return user;
}
function findUserByEmail(email) {
  const e = String(email || '').trim().toLowerCase();
  return db.users.find(u => u.email === e) || null;
}
function getProgress(userId, expId) {
  return (db.progress[userId] || {})[expId] || null;
}
function saveAttempt(userId, expId, score, total, passed) {
  db.progress[userId] = db.progress[userId] || {};
  const prev = db.progress[userId][expId];
  const pct = total ? Math.round((score / total) * 100) : 0;
  const next = {
    bestPct: Math.max(pct, prev ? prev.bestPct : 0),
    lastPct: pct,
    attempts: (prev ? prev.attempts : 0) + 1,
    completedAt: (prev && prev.completedAt) || (passed ? new Date().toISOString() : null),
    lastAt: new Date().toISOString(),
  };
  db.progress[userId][expId] = next;
  saveDb();
  return next;
}

/* ---------------- sessions ---------------- */
const sessions = new Map();
function newSession(userId) {
  const sid = crypto.randomBytes(24).toString('hex');
  sessions.set(sid, { userId, createdAt: Date.now() });
  return sid;
}
function sessionUser(req) {
  const cookie = req.headers.cookie || '';
  const m = cookie.match(/(?:^|;\s*)sid=([a-f0-9]{48})/);
  if (!m) return null;
  const s = sessions.get(m[1]);
  if (!s) return null;
  return db.users.find(u => u.id === s.userId) || null;
}

/* ---------------- http helpers ---------------- */
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', c => { data += c; if (data.length > 1e6) req.destroy(); });
    req.on('end', () => {
      try { resolve(Object.fromEntries(new URLSearchParams(data))); }
      catch (e) { resolve({}); }
    });
    req.on('error', reject);
  });
}
function send(res, status, body, headers) {
  res.writeHead(status, Object.assign({
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  }, headers || {}));
  res.end(body);
}
function redirect(res, location, headers) {
  res.writeHead(302, Object.assign({ Location: location }, headers || {}));
  res.end();
}
const MIME = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.mp4': 'video/mp4', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
function serveStatic(req, res, pathname) {
  const rel = decodeURIComponent(pathname.replace(/^\/static\//, ''));
  const file = path.join(PUBLIC, rel);
  if (!file.startsWith(PUBLIC)) return send(res, 403, 'forbidden');
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'not found');
    const ext = path.extname(file);
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Length': st.size };
    if (ext === '.mp4') {
      const range = req.headers.range;
      if (range) {
        const m = /bytes=(\d*)-(\d*)/.exec(range);
        const start = m && m[1] ? parseInt(m[1], 10) : 0;
        const end = m && m[2] ? parseInt(m[2], 10) : st.size - 1;
        res.writeHead(206, Object.assign(headers, {
          'Content-Range': `bytes ${start}-${end}/${st.size}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': end - start + 1,
        }));
        return fs.createReadStream(file, { start, end }).pipe(res);
      }
      headers['Accept-Ranges'] = 'bytes';
    }
    res.writeHead(200, headers);
    fs.createReadStream(file).pipe(res);
  });
}
function videoExists(exp) {
  if (!exp.video) return false;
  try { return fs.statSync(path.join(PUBLIC, 'media', exp.video)).isFile(); } catch (e) { return false; }
}

/* ---------------- routing ---------------- */
const requestHandler = async (req, res) => {
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  const p = url.pathname;
  const user = sessionUser(req);
  const content = loadContent();

  try {
    if (p.startsWith('/static/')) return serveStatic(req, res, p);

    if (p === '/' && req.method === 'GET') {
      const course = content.courses[0];
      return send(res, 200, views.landing({ content, course, user }));
    }

    if (p === '/signup' && req.method === 'GET')
      return send(res, 200, views.auth({ mode: 'signup', user, error: url.searchParams.get('error') }));

    if (p === '/signup' && req.method === 'POST') {
      const b = await readBody(req);
      const name = (b.name || '').trim();
      const email = (b.email || '').trim();
      const pw = b.password || '';
      if (name.length < 2) return redirect(res, '/signup?error=' + encodeURIComponent('اكتب اسمك'));
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return redirect(res, '/signup?error=' + encodeURIComponent('الإيميل مش صح'));
      if (pw.length < 6) return redirect(res, '/signup?error=' + encodeURIComponent('الباسورد لازم ٦ حروف على الأقل'));
      if (findUserByEmail(email)) return redirect(res, '/signup?error=' + encodeURIComponent('الإيميل ده متسجل قبل كده'));
      const u = createUser(name, email, pw);
      const sid = newSession(u.id);
      return redirect(res, '/courses', { 'Set-Cookie': `sid=${sid}; Path=/; HttpOnly; SameSite=Lax` });
    }

    if (p === '/login' && req.method === 'GET')
      return send(res, 200, views.auth({ mode: 'login', user, error: url.searchParams.get('error') }));

    if (p === '/login' && req.method === 'POST') {
      const b = await readBody(req);
      const u = findUserByEmail(b.email);
      if (!u || !verifyPassword(u, b.password || ''))
        return redirect(res, '/login?error=' + encodeURIComponent('الإيميل أو الباسورد غلط'));
      const sid = newSession(u.id);
      return redirect(res, '/courses', { 'Set-Cookie': `sid=${sid}; Path=/; HttpOnly; SameSite=Lax` });
    }

    if (p === '/logout' && req.method === 'POST') {
      const cookie = req.headers.cookie || '';
      const m = cookie.match(/sid=([a-f0-9]{48})/);
      if (m) sessions.delete(m[1]);
      return redirect(res, '/', { 'Set-Cookie': 'sid=; Path=/; Max-Age=0' });
    }

    if (p === '/courses' && req.method === 'GET') {
      if (!user) return redirect(res, '/login');
      return send(res, 200, views.courses({ content, user, progress: db.progress[user.id] || {}, videoExists }));
    }

    const mCourse = /^\/courses\/([\w-]+)$/.exec(p);
    if (mCourse && req.method === 'GET') {
      if (!user) return redirect(res, '/login');
      const course = findCourse(content, mCourse[1]);
      if (!course) return send(res, 404, views.notFound({ user }));
      return send(res, 200, views.course({ content, course, user, progress: db.progress[user.id] || {}, videoExists }));
    }

    const mExp = /^\/courses\/([\w-]+)\/([\w-]+)$/.exec(p);
    if (mExp && req.method === 'GET') {
      if (!user) return redirect(res, '/login');
      const course = findCourse(content, mExp[1]);
      const exp = findExperiment(course, mExp[2]);
      if (!course || !exp) return send(res, 404, views.notFound({ user }));
      return send(res, 200, views.experiment({
        content, course, exp, user,
        progress: getProgress(user.id, exp.id),
        result: null, hasVideo: videoExists(exp),
        justSubmitted: url.searchParams.get('saved') === '1',
      }));
    }

    if (mExp && req.method === 'POST') {
      if (!user) return redirect(res, '/login');
      const course = findCourse(content, mExp[1]);
      const exp = findExperiment(course, mExp[2]);
      if (!course || !exp) return send(res, 404, views.notFound({ user }));
      const b = await readBody(req);
      const quiz = exp.quiz;
      const answers = quiz.mcq.map((item, i) => {
        const v = b['q_' + item.id];
        return v === undefined || v === '' ? null : Number(v);
      });
      const correct = quiz.mcq.map((item, i) => answers[i] === item.answer);
      const score = correct.filter(Boolean).length;
      const total = quiz.mcq.length;
      const passed = total > 0 && score / total >= 0.7;
      const progress = saveAttempt(user.id, exp.id, score, total, passed);
      return send(res, 200, views.experiment({
        content, course, exp, user, progress, hasVideo: videoExists(exp),
        result: { answers, correct, score, total, pct: Math.round((score / total) * 100), passed },
        justSubmitted: false,
      }));
    }

    /* ---- owner/admin ---- */
    if (p === '/admin' && req.method === 'GET') {
      if (!user) return redirect(res, '/login');
      if (user.role !== 'owner') return send(res, 403, views.notOwner({ user }));
      return send(res, 200, views.admin({ content, user, msg: url.searchParams.get('msg'), err: url.searchParams.get('err') }));
    }
    if (p === '/admin/courses' && req.method === 'POST') {
      if (!user || user.role !== 'owner') return redirect(res, '/login');
      const b = await readBody(req);
      const id = (b.id || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || ('course-' + Date.now());
      if (content.courses.some(c => c.id === id)) return redirect(res, '/admin?err=' + encodeURIComponent('الـ id مستخدم'));
      content.courses.push({
        id, title: (b.title || '').trim(), subtitle: (b.subtitle || '').trim(),
        description: (b.description || '').trim(), experiments: [],
      });
      saveContent(content);
      return redirect(res, '/admin?msg=' + encodeURIComponent('تم إنشاء الكورس'));
    }
    const mAdminCourse = /^\/admin\/courses\/([\w-]+)$/.exec(p);
    if (mAdminCourse && req.method === 'GET') {
      if (!user) return redirect(res, '/login');
      if (user.role !== 'owner') return send(res, 403, views.notOwner({ user }));
      const course = findCourse(content, mAdminCourse[1]);
      if (!course) return send(res, 404, views.notFound({ user }));
      return send(res, 200, views.adminCourse({ content, course, user, msg: url.searchParams.get('msg'), err: url.searchParams.get('err') }));
    }
    if (mAdminCourse && req.method === 'POST') {
      if (!user || user.role !== 'owner') return redirect(res, '/login');
      const course = findCourse(content, mAdminCourse[1]);
      if (!course) return send(res, 404, views.notFound({ user }));
      const b = await readBody(req);
      const title = (b.title || '').trim();
      const num = Number(b.num || course.experiments.length + 1);
      let quiz = { title: '', fact: '', intro: '', closing: '', mcq: [], problems: [] };
      if ((b.quiz || '').trim()) {
        try {
          const parsed = JSON.parse(b.quiz);
          quiz = Object.assign(quiz, parsed);
          quiz.mcq = (quiz.mcq || []).map((x, i) => ({ id: 'q' + (i + 1), q: x.q, options: x.options, answer: Number(x.answer), why: x.why || '' }));
          quiz.problems = quiz.problems || [];
        } catch (e) {
          return redirect(res, `/admin/courses/${course.id}?err=` + encodeURIComponent('كود الكويز مش JSON صح'));
        }
      }
      const key = (b.key || title).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x' + Date.now();
      course.experiments.push({
        id: `exp-${num}-${key}`, num, title, short: (b.short || '').trim(),
        video: (b.video || '').trim(), theory: (b.theory || '').trim(), quiz,
      });
      course.experiments.sort((a, b2) => a.num - b2.num);
      saveContent(content);
      return redirect(res, `/admin/courses/${course.id}?msg=` + encodeURIComponent('تمت إضافة التجربة'));
    }
    const mAdminDel = /^\/admin\/courses\/([\w-]+)\/experiments\/([\w-]+)\/delete$/.exec(p);
    if (mAdminDel && req.method === 'POST') {
      if (!user || user.role !== 'owner') return redirect(res, '/login');
      const course = findCourse(content, mAdminDel[1]);
      if (course) {
        course.experiments = course.experiments.filter(e => e.id !== mAdminDel[2]);
        saveContent(content);
      }
      return redirect(res, `/admin/courses/${mAdminDel[1]}?msg=` + encodeURIComponent('اتمسحت'));
    }

    return send(res, 404, views.notFound({ user }));
  } catch (err) {
    console.error(err);
    return send(res, 500, views.errorPage({ user, err }));
  }
};

const server = http.createServer(requestHandler);

async function boot() {
  if (USE_PG) {
    db = await loadDbFromPg();
    console.log('storage: postgres, users:', db.users.length);
  } else {
    console.log('storage: local file');
  }
  if (process.env.VERCEL) return; // serverless: the platform provides the socket
  server.listen(PORT, process.env.HOST || '0.0.0.0', () => {
    console.log('study platform on port ' + PORT);
  });
}
if (process.env.VERCEL) {
  module.exports = async (req, res) => {
    try { if (!dbLoaded) { db = USE_PG ? await loadDbFromPg() : db; dbLoaded = true; } } catch (e) { console.error('db load', e.message); }
    await requestHandler(req, res);
    try { await flushDb(); } catch (e) { console.error('flush', e.message); }
  };
  module.exports.requestHandler = requestHandler;
  return;
}
process.on('SIGTERM', async () => { try { await flushDb(); } catch (e) {} process.exit(0); });
process.on('SIGINT', async () => { try { await flushDb(); } catch (e) {} process.exit(0); });
boot().catch(e => { console.error('boot failed', e); process.exit(1); });

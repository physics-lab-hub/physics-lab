'use strict';

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function counts(course) {
  let mcq = 0, prob = 0;
  course.experiments.forEach(e => { mcq += (e.quiz.mcq || []).length; prob += (e.quiz.problems || []).length; });
  return { mcq, prob, exps: course.experiments.length };
}

function layout({ title, body, user, active, site }) {
  const name = site && site.name ? site.name : 'معمل الفيزياء';
  const nav = user
    ? `<a class="nav-link ${active === 'courses' ? 'is-active' : ''}" href="/courses">كورساتي</a>
       ${user.role === 'owner' ? `<a class="nav-link ${active === 'admin' ? 'is-active' : ''}" href="/admin">إدارة المحتوى</a>` : ''}
       <form method="post" action="/logout" class="inline"><button class="nav-btn" type="submit">خروج</button></form>`
    : `<a class="nav-link" href="/login">دخول</a>
       <a class="nav-cta" href="/signup">سجل مجاناً</a>`;
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)} — ${esc(name)}</title>
<link rel="stylesheet" href="/static/style.css" />
</head>
<body>
<header class="site-head">
  <div class="wrap head-inner">
    <a class="brand" href="/">
      <span class="brand-mark" aria-hidden="true">∑</span>
      <span class="brand-text"><strong>${esc(name)}</strong><small>${esc((site && site.tagline) || '')}</small></span>
    </a>
    <nav class="nav">${nav}</nav>
  </div>
</header>
<main class="wrap page">
${body}
</main>
<footer class="site-foot">
  <div class="wrap foot-inner">
    <span>${esc(name)} · منصة تعليمية مجانية</span>
    <span>${user ? esc(user.name) + (user.role === 'owner' ? ' · المالك' : '') : 'سجل دخولك عشان تتابع تقدمك'}</span>
  </div>
</footer>
</body>
</html>`;
}

function expRow(e, prog, cid) {
  const pct = prog ? (prog.completedAt ? 100 : prog.bestPct) : 0;
  const state = !prog ? 'لسه مبدأتش' : (prog.completedAt ? 'خلصتها' : `أفضل نتيجة ${prog.bestPct}%`);
  return `<a class="exp-row" href="/courses/${esc(cid)}/${esc(e.id)}">
    <span class="exp-num">${e.num}</span>
    <span class="exp-main">
      <span class="exp-title">${esc(e.title)}</span>
      <span class="exp-sub">${esc(e.short || '')}</span>
    </span>
    <span class="exp-side">
      <span class="pill ${prog && prog.completedAt ? 'pill-done' : ''}">${esc(state)}</span>
      <span class="bar bar-sm"><i style="width:${pct}%"></i></span>
    </span>
  </a>`;
}

/* ---------------- landing ---------------- */
function landing({ content, course, user }) {
  const c = counts(course);
  const body = `
<section class="hero">
  <div class="hero-copy">
    <p class="eyebrow">كورس جاهز · والباقي تقدر تضيفه بنفسك</p>
    <h1>${esc(course.title)}</h1>
    <p class="lede">${esc(course.description)}</p>
    <div class="hero-actions">
      ${user
        ? `<a class="btn btn-primary" href="/courses">روح لكورساتك</a>`
        : `<a class="btn btn-primary" href="/signup">اعمل حساب مجاني</a>
           <a class="btn btn-ghost" href="/login">عندي حساب</a>`}
    </div>
    <ul class="stats">
      <li><strong>${c.exps}</strong><span>تجارب</span></li>
      <li><strong>${c.mcq}</strong><span>سؤال اختر</span></li>
      <li><strong>${c.prob}</strong><span>مسألة بالحل</span></li>
    </ul>
  </div>
  <div class="hero-card">
    <p class="card-kicker">الكورس المتاح</p>
    <h2>${esc(course.title)}</h2>
    <p class="muted">${esc(course.subtitle)}</p>
    <ol class="mini-list">
      ${course.experiments.slice(0, 4).map(e => `<li><span class="exp-num sm">${e.num}</span> ${esc(e.title)}</li>`).join('')}
      <li class="muted">و${course.experiments.length - 4} تجارب كمان…</li>
    </ol>
    <p class="note">التسجيل مجاني، وتقدمك بيتسجل على حسابك.</p>
  </div>
</section>
<section class="how">
  <h2>المنصة بتشتغل إزاي</h2>
  <div class="cards3">
    <article class="card"><h3>١. سجل حساب</h3><p>إيميل وباسورد وبس. مفيش رسوم ولا كروت.</p></article>
    <article class="card"><h3>٢. ذاكر تجربة تجربة</h3><p>كل تجربة صفحة لوحدها فيها الشرح والكويز بتاعها.</p></article>
    <article class="card"><h3>٣. تابع تقدمك</h3><p>نتيجة كل كويز بتتحفظ، والكورس بيوريك خلصت كام تجربة.</p></article>
  </div>
</section>`;
  return layout({ title: 'الرئيسية', body, user, active: 'home', site: content.site });
}

/* ---------------- auth ---------------- */
function auth({ mode, user, error }) {
  const isSignup = mode === 'signup';
  const body = `
<section class="auth-wrap">
  <div class="auth-card">
    <h1>${isSignup ? 'اعمل حسابك المجاني' : 'ادخل على حسابك'}</h1>
    <p class="muted">${isSignup ? 'التسجيل مجاني تماماً. بياناتك بتتحفظ على المنصة دي بس.' : 'اكتب إيميلك والباسورد اللي سجلت بيهم.'}</p>
    ${error ? `<div class="alert">${esc(error)}</div>` : ''}
    <form method="post" action="${isSignup ? '/signup' : '/login'}" class="form">
      ${isSignup ? `<label>الاسم<input name="name" required minlength="2" autocomplete="name" placeholder="اسمك"/></label>` : ''}
      <label>الإيميل<input name="email" type="email" required autocomplete="email" placeholder="you@example.com" dir="ltr"/></label>
      <label>الباسورد<input name="password" type="password" required minlength="6" autocomplete="${isSignup ? 'new-password' : 'current-password'}" placeholder="٦ حروف على الأقل" dir="ltr"/></label>
      <button class="btn btn-primary btn-block" type="submit">${isSignup ? 'سجل' : 'دخول'}</button>
    </form>
    <p class="switch">${isSignup ? 'عندك حساب؟ <a href="/login">دخول</a>' : 'معندكش حساب؟ <a href="/signup">سجل مجاناً</a>'}</p>
  </div>
</section>`;
  return layout({ title: isSignup ? 'تسجيل حساب' : 'دخول', body, user: null, active: 'auth' });
}

/* ---------------- courses list ---------------- */
function courses({ content, user, progress }) {
  const body = `
<div class="page-head">
  <div><h1>كورساتي</h1><p class="muted">أهلاً ${esc(user.name)}${user.role === 'owner' ? ' · انت مالك المنصة' : ''}</p></div>
  ${user.role === 'owner' ? `<a class="btn btn-ghost" href="/admin">إدارة المحتوى</a>` : ''}
</div>
<div class="course-grid">
  ${content.courses.map(course => {
    const c = counts(course);
    const done = course.experiments.filter(e => progress[e.id] && progress[e.id].completedAt).length;
    const pct = c.exps ? Math.round((done / c.exps) * 100) : 0;
    return `<a class="course-card" href="/courses/${esc(course.id)}">
      <div class="course-top">
        <h2>${esc(course.title)}</h2>
        <p class="muted">${esc(course.subtitle)}</p>
      </div>
      <div class="course-meta">
        <span>${c.exps} تجارب</span><span>${c.mcq} سؤال</span><span>${c.prob} مسألة</span>
      </div>
      <div class="course-progress">
        <div class="bar"><i style="width:${pct}%"></i></div>
        <span class="muted">${done} من ${c.exps} تجارب خلصتها · ${pct}%</span>
      </div>
    </a>`;
  }).join('')}
</div>`;
  return layout({ title: 'كورساتي', body, user, active: 'courses', site: content.site });
}

/* ---------------- course page ---------------- */
function course({ content, course, user, progress }) {
  const c = counts(course);
  const done = course.experiments.filter(e => progress[e.id] && progress[e.id].completedAt).length;
  const pct = c.exps ? Math.round((done / c.exps) * 100) : 0;
  const rows = course.experiments.map(e => expRow(e, progress[e.id], course.id)).join('');
  const body = `
<nav class="crumbs"><a href="/courses">كورساتي</a> <span>/</span> <span>${esc(course.title)}</span></nav>
<div class="course-head">
  <div>
    <h1>${esc(course.title)}</h1>
    <p class="muted">${esc(course.subtitle)}</p>
  </div>
  <div class="course-stat">
    <span class="stat-big">${pct}%</span>
    <span class="muted">${done} من ${c.exps} تجارب خلصتها</span>
    <div class="bar"><i style="width:${pct}%"></i></div>
  </div>
</div>
<section class="panel">
  <div class="panel-head"><h2>التجارب</h2><span class="muted">${c.mcq} سؤال اختر · ${c.prob} مسألة</span></div>
  <div class="exp-list">${rows}</div>
</section>
<p class="hint">لو جبت ٧٠٪ أو أكتر في كويز التجربة، بتتحسب إنها خلصت.</p>`;
  return layout({ title: course.title, body, user, active: 'courses', site: content.site });
}

/* ---------------- experiment page ---------------- */
function quizBlock(exp, result) {
  const quiz = exp.quiz || { mcq: [], problems: [] };
  if (!quiz.mcq || !quiz.mcq.length) return `<p class="muted">الكويز لسه مضافش للتجربة دي.</p>`;
  const items = quiz.mcq.map((item, i) => {
    const chosen = result ? result.answers[i] : null;
    const opts = item.options.map((opt, oi) => {
      let cls = 'opt';
      if (result) {
        if (oi === item.answer) cls += ' is-correct';
        else if (oi === chosen) cls += ' is-wrong';
      }
      return `<label class="${cls}">
        <input type="radio" name="q_${esc(item.id)}" value="${oi}" ${chosen === oi ? 'checked' : ''} data-correct="${oi === item.answer ? '1' : '0'}" />
        <span class="opt-txt">${esc(opt)}</span>
      </label>`;
    }).join('');
    const state = result ? (result.correct[i] ? 'صح ✓' : 'غلط ✗') : '';
    return `<div class="q ${result ? (result.correct[i] ? 'q-ok' : 'q-bad') : ''}">
      <p class="q-title"><span class="q-num">${i + 1}</span> ${esc(item.q)}</p>
      <div class="opts">${opts}</div>
      <p class="why ${result ? '' : 'is-hidden'}" data-why="${esc(item.id)}">
        ${result ? `<strong>${state}</strong> — ` : ''}${esc(item.why || '')}
      </p>
    </div>`;
  }).join('');
  const probs = (quiz.problems || []).map(p => `
    <details class="prob">
      <summary><span class="prob-title">${esc(p.title)}</span></summary>
      <p class="prob-given">${esc(p.given)}</p>
      <ol class="prob-sol">${(p.solution || []).map(s => `<li>${esc(s)}</li>`).join('')}</ol>
    </details>`).join('');
  return `
  <form method="post" class="quiz-form" id="quizForm">
    <div class="quiz-head">
      <h2>${esc(quiz.title || 'الكويز')}</h2>
      <p class="muted">${esc(quiz.intro || '')}</p>
    </div>
    <div class="q-list">${items}</div>
    ${probs ? `<h3 class="sec-title">مسائل حسابية بالحل النموذجي</h3><p class="muted small">حلهم بورقة وقلم الأول، وبعدين افتح الحل وقارن خطواتك.</p><div class="probs">${probs}</div>` : ''}
    <div class="quiz-submit">
      <button class="btn btn-primary" type="submit">${result ? 'جرب الكويز تاني' : 'صحح الكويز'}</button>
      ${result ? '' : '<span class="muted small" id="answeredCount">لسه مأجبتش على كل الأسئلة</span>'}
    </div>
  </form>`;
}

function experiment({ content, course, exp, user, progress, result, hasVideo }) {
  const idx = course.experiments.findIndex(e => e.id === exp.id);
  const prev = idx > 0 ? course.experiments[idx - 1] : null;
  const next = idx < course.experiments.length - 1 ? course.experiments[idx + 1] : null;
  const pct = progress ? (progress.completedAt ? 100 : progress.bestPct) : 0;
  const banner = result
    ? `<div class="result ${result.passed ? 'result-ok' : 'result-bad'}">
        <strong>نتيجتك: ${result.score} من ${result.total} (${result.pct}%)</strong>
        <span>${result.passed ? 'مبروك، التجربة اتسجلت إنها خلصت ✓' : 'محتاج ٧٠٪ عشان التجربة تتحسب خلصت. بص على الإجابات تحت وجرب تاني.'}</span>
      </div>`
    : '';
  const video = hasVideo
    ? `<video class="video" controls preload="metadata" src="/static/media/${esc(exp.video)}"></video>`
    : `<div class="video-missing">
        <p class="vm-title">فيديو الشرح لسه مش مرفوع على المنصة</p>
        <p class="muted small">${user.role === 'owner'
          ? `ارفع الملف باسم <code dir="ltr">${esc(exp.video || '—')}</code> في مجلد <code dir="ltr">public/media/</code> وهيظهر هنا أوتوماتيك.`
          : 'الكويز شغال تحت عادي، والفيديو هيتضاف قريب.'}</p>
      </div>`;
  const theory = exp.theory ? `<section class="panel"><h2>الشرح المكتوب</h2><p class="theory">${esc(exp.theory)}</p></section>` : '';
  const body = `
<nav class="crumbs"><a href="/courses">كورساتي</a> <span>/</span> <a href="/courses/${esc(course.id)}">${esc(course.title)}</a> <span>/</span> <span>تجربة ${exp.num}</span></nav>
<div class="exp-head">
  <span class="exp-num lg">${exp.num}</span>
  <div>
    <h1>${esc(exp.title)}</h1>
    <p class="muted">${esc(exp.short || '')}</p>
  </div>
  <span class="pill ${progress && progress.completedAt ? 'pill-done' : ''}">${progress ? (progress.completedAt ? 'خلصتها' : `أفضل نتيجة ${progress.bestPct}%`) : 'لسه مبدأتش'}</span>
</div>
${banner}
<div class="exp-grid">
  <div class="exp-main">
    <section class="panel">
      <div class="panel-head"><h2>فيديو الشرح</h2><span class="muted small">النظري بالعربي</span></div>
      ${video}
    </section>
    ${theory}
    <section class="panel" id="quiz">
      ${quizBlock(exp, result)}
    </section>
  </div>
  <aside class="exp-side">
    <div class="panel side-panel">
      <p class="card-kicker">تقدمك في الكورس</p>
      <div class="bar"><i style="width:${pct}%"></i></div>
      <p class="muted small">${progress ? `جربت ${progress.attempts} مرة · أفضل نتيجة ${progress.bestPct}%` : 'لسه مجربتش الكويز'}</p>
      <div class="side-nav">
        ${prev ? `<a class="btn btn-ghost btn-sm" href="/courses/${esc(course.id)}/${esc(prev.id)}">← تجربة ${prev.num}</a>` : ''}
        ${next ? `<a class="btn btn-ghost btn-sm" href="/courses/${esc(course.id)}/${esc(next.id)}">تجربة ${next.num} →</a>` : ''}
      </div>
    </div>
  </aside>
</div>
<script src="/static/quiz.js"></script>`;
  return layout({ title: `تجربة ${exp.num}: ${exp.title}`, body, user, active: 'courses', site: content.site });
}

/* ---------------- admin ---------------- */
function admin({ content, user, msg, err }) {
  const body = `
<div class="page-head"><div><h1>إدارة المحتوى</h1><p class="muted">انت مالك المنصة، من هنا تضيف كورسات وتجارب.</p></div></div>
${msg ? `<div class="alert ok">${esc(msg)}</div>` : ''}
${err ? `<div class="alert">${esc(err)}</div>` : ''}
<section class="panel">
  <div class="panel-head"><h2>الكورسات</h2></div>
  <div class="exp-list">
    ${content.courses.map(c => `<a class="exp-row" href="/admin/courses/${esc(c.id)}">
      <span class="exp-main"><span class="exp-title">${esc(c.title)}</span><span class="exp-sub">${esc(c.subtitle || '')}</span></span>
      <span class="exp-side"><span class="pill">${c.experiments.length} تجارب</span></span>
    </a>`).join('')}
  </div>
</section>
<section class="panel">
  <div class="panel-head"><h2>كورس جديد</h2></div>
  <form method="post" action="/admin/courses" class="form grid2">
    <label>العنوان<input name="title" required placeholder="مثال: فيزياء تطبيقية ٢ — ترم تاني"/></label>
    <label>الـ id بالإنجليزي<input name="id" required placeholder="physics-2-term2" dir="ltr"/></label>
    <label>سطر تعريفي<input name="subtitle" placeholder="شرح قصير"/></label>
    <label class="span2">الوصف<textarea name="description" rows="3"></textarea></label>
    <div class="span2"><button class="btn btn-primary" type="submit">إنشاء الكورس</button></div>
  </form>
</section>`;
  return layout({ title: 'إدارة المحتوى', body, user, active: 'admin', site: content.site });
}

function adminCourse({ content, course, user, msg, err }) {
  const body = `
<nav class="crumbs"><a href="/admin">إدارة المحتوى</a> <span>/</span> <span>${esc(course.title)}</span></nav>
<div class="page-head"><div><h1>${esc(course.title)}</h1><p class="muted">${esc(course.subtitle || '')}</p></div></div>
${msg ? `<div class="alert ok">${esc(msg)}</div>` : ''}
${err ? `<div class="alert">${esc(err)}</div>` : ''}
<section class="panel">
  <div class="panel-head"><h2>التجارب</h2></div>
  <div class="exp-list">
    ${course.experiments.map(e => `<div class="exp-row static">
      <span class="exp-num">${e.num}</span>
      <span class="exp-main"><span class="exp-title">${esc(e.title)}</span><span class="exp-sub">${(e.quiz.mcq || []).length} سؤال · ${(e.quiz.problems || []).length} مسألة · ${e.video ? 'فيديو: ' + esc(e.video) : 'من غير فيديو'}</span></span>
      <span class="exp-side">
        <a class="btn btn-ghost btn-sm" href="/courses/${esc(course.id)}/${esc(e.id)}">شوفها</a>
        <form method="post" action="/admin/courses/${esc(course.id)}/experiments/${esc(e.id)}/delete" class="inline"><button class="btn btn-danger btn-sm" type="submit">مسح</button></form>
      </span>
    </div>`).join('')}
  </div>
</section>
<section class="panel">
  <div class="panel-head"><h2>تجربة جديدة</h2></div>
  <form method="post" action="/admin/courses/${esc(course.id)}" class="form grid2">
    <label>رقم التجربة<input name="num" type="number" required value="${course.experiments.length ? course.experiments[course.experiments.length - 1].num + 1 : 1}"/></label>
    <label>العنوان<input name="title" required placeholder="مثال: تجربة الانعكاس"/></label>
    <label>سطر تعريفي<input name="short" placeholder="فكرة التجربة في سطر"/></label>
    <label>اسم ملف الفيديو<input name="video" placeholder="exp12-video.mp4" dir="ltr"/></label>
    <label class="span2">شرح مكتوب (اختياري)<textarea name="theory" rows="3"></textarea></label>
    <label class="span2">كود الكويز (JSON، اختياري)
      <textarea name="quiz" rows="6" dir="ltr" placeholder='{"title":"كويز ...","intro":"...","mcq":[{"q":"...","options":["أ","ب"],"answer":0,"why":"..."}],"problems":[]}'></textarea>
    </label>
    <div class="span2"><button class="btn btn-primary" type="submit">إضافة التجربة</button></div>
  </form>
</section>`;
  return layout({ title: 'إدارة ' + course.title, body, user, active: 'admin', site: content.site });
}

function notFound({ user }) {
  return layout({ title: 'مش موجود', user, body: `<section class="panel center"><h1>الصفحة مش موجودة</h1><p class="muted">يمكن اللينك قديم أو اتغير.</p><a class="btn btn-primary" href="/">الرئيسية</a></section>` });
}
function notOwner({ user }) {
  return layout({ title: 'مش مسموح', user, body: `<section class="panel center"><h1>الصفحة دي للمالك بس</h1><a class="btn btn-primary" href="/courses">كورساتي</a></section>` });
}
function errorPage({ user, err }) {
  return layout({ title: 'خطأ', user, body: `<section class="panel center"><h1>حصلت مشكلة</h1><p class="muted">${esc(err && err.message ? err.message : '')}</p><a class="btn btn-primary" href="/">الرئيسية</a></section>` });
}

module.exports = { landing, auth, courses, course, experiment, admin, adminCourse, notFound, notOwner, errorPage };

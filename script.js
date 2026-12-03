'use strict';
/* ============ НАСТРОЙКИ (меняйте здесь) ============ */
const ADMIN_LOGIN = 'admin';
const ADMIN_PASSWORD = 'change-me-2026'; // ← ЗАМЕНИТЕ ПАРОЛЬ. Это не настоящая защита: код виден в браузере.
const MAX_IMAGE_BYTES = 1.5 * 1024 * 1024;
const TELEGRAM_URL = 'https://t.me/laxydcorp';
/* ================================================== */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
function h(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  kids.flat().forEach(c => c != null && n.append(c.nodeType ? c : document.createTextNode(c)));
  return n;
}
function toast(msg, bad) {
  const t = h('div', { class: 'toast' + (bad ? ' bad' : ''), role: 'status' }, msg);
  $('#toasts').append(t);
  setTimeout(() => t.remove(), 3500);
}
function safeUrl(u) {
  try { const x = new URL(u); return ['http:', 'https:'].includes(x.protocol) ? x.href : ''; } catch { return ''; }
}
function safeImg(u) {
  return /^data:image\/(png|jpe?g|webp);base64,/.test(u) ? u : safeUrl(u);
}

/* ============ Хранилище (IndexedDB) ============ */
const DB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error('IndexedDB недоступна в этом браузере'));
      const r = indexedDB.open('laxyd-portfolio', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('projects', { keyPath: 'id' });
      r.onsuccess = () => { this.db = r.result; res(); };
      r.onerror = () => rej(r.error || new Error('Не удалось открыть хранилище'));
    });
  },
  tx(mode, fn) {
    return new Promise((res, rej) => {
      const t = this.db.transaction('projects', mode);
      const out = fn(t.objectStore('projects'));
      t.oncomplete = () => res(out && out.result);
      t.onerror = t.onabort = () => rej(t.error || new Error('Ошибка записи'));
    });
  },
  all: async function () { return (await this.tx('readonly', s => s.getAll())) || []; },
  put(p) { return this.tx('readwrite', s => s.put(p)); },
  del(id) { return this.tx('readwrite', s => s.delete(id)); },
  replaceAll(list) { return this.tx('readwrite', s => { s.clear(); list.forEach(p => s.put(p)); }); }
};

let projects = [];
let storageOk = true;
const sorted = list => [...list].sort((a, b) => a.order - b.order || a.created - b.created);
async function reload() {
  projects = storageOk ? sorted(await DB.all()) : [];
  renderPublic();
  renderAdmin();
}

/* ============ Публичный сайт ============ */
let activeCat = 'Все';
function renderPublic() {
  const pub = projects.filter(p => p.status === 'published');
  const grid = $('#grid'), filters = $('#filters');
  grid.replaceChildren(); filters.replaceChildren();
  if (!pub.length) {
    grid.append(h('div', { class: 'empty' }, 'Скоро здесь появятся мои новые проекты'));
    return;
  }
  const cats = ['Все', ...new Set(pub.map(p => p.category).filter(Boolean))];
  if (!cats.includes(activeCat)) activeCat = 'Все';
  if (cats.length > 2) cats.forEach(c => filters.append(h('button', {
    type: 'button', class: c === activeCat ? 'on' : '',
    onclick: () => { activeCat = c; renderPublic(); }
  }, c)));
  pub.filter(p => activeCat === 'Все' || p.category === activeCat).forEach((p, i) => {
    const img = safeImg(p.image);
    const url = safeUrl(p.url), gh = safeUrl(p.github);
    const card = h('article', { class: 'card', style: `animation-delay:${Math.min(i, 8) * 60}ms` },
      h('div', { class: 'thumb' }, img ? h('img', { src: img, alt: p.title, loading: 'lazy' }) : 'LAXYD'),
      h('div', { class: 'card-b' },
        p.category ? h('span', { class: 'cat' }, p.category) : null,
        h('h3', {}, p.title),
        h('p', {}, p.short),
        p.tech.length ? h('ul', { class: 'tags' }, p.tech.map(t => h('li', {}, t))) : null,
        h('div', { class: 'card-f' },
          h('button', { type: 'button', onclick: () => openView(p) }, 'Подробнее'),
          url ? h('a', { href: url, target: '_blank', rel: 'noopener' }, 'Открыть сайт') : null,
          gh ? h('a', { href: gh, target: '_blank', rel: 'noopener' }, 'GitHub') : null)));
    grid.append(card);
  });
}
function openView(p) {
  const img = safeImg(p.image), url = safeUrl(p.url), gh = safeUrl(p.github);
  $('#viewBody').replaceChildren(
    h('span', { class: 'cat' }, p.category || ''),
    h('h2', {}, p.title),
    img ? h('div', { class: 'thumb' }, h('img', { src: img, alt: p.title })) : '',
    h('p', {}, p.full || p.short),
    p.tech.length ? h('ul', { class: 'tags' }, p.tech.map(t => h('li', {}, t))) : '',
    h('div', { class: 'card-f' },
      url ? h('a', { href: url, target: '_blank', rel: 'noopener' }, 'Открыть сайт') : null,
      gh ? h('a', { href: gh, target: '_blank', rel: 'noopener' }, 'GitHub') : null));
  $('#viewDlg').showModal();
}

/* Меню, появление секций, наверх */
const burger = $('#burger'), nav = $('#nav');
function setMenu(open) { nav.classList.toggle('open', open); burger.setAttribute('aria-expanded', open); burger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню'); }
burger.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
nav.addEventListener('click', e => e.target.closest('a') && setMenu(false));
document.addEventListener('keydown', e => e.key === 'Escape' && setMenu(false));
$('#toTop').addEventListener('click', () => window.scrollTo({ top: 0 }));
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 });
  $$('.reveal').forEach(n => io.observe(n));
} else $$('.reveal').forEach(n => n.classList.add('in'));

/* Форма заявки */
$('#contactForm').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, name = f.name.value.trim(), type = f.type.value, msg = f.msg.value.trim();
  let ok = true;
  [[f.name, name, 'Укажите имя'], [f.type, type, 'Выберите тип проекта'], [f.msg, msg, 'Опишите задачу']].forEach(([el, v, m]) => {
    const bad = !v; el.classList.toggle('bad', bad);
    el.parentElement.querySelector('.err').textContent = bad ? m : '';
    if (bad) ok = false;
  });
  if (!ok) return;
  const text = `Здравствуйте! Меня зовут ${name}.\nТип проекта: ${type}\n\n${msg}`;
  try { await navigator.clipboard.writeText(text); } catch { /* буфер недоступен — текст всё равно передаётся в ссылке */ }
  toast('Telegram откроется с готовым текстом. Нажмите «Отправить» в Telegram — заявка не уходит сама.');
  window.open(`${TELEGRAM_URL}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
});

/* ============ Админ-панель ============ */
const isAuth = () => sessionStorage.getItem('laxyd-admin') === '1';
function route() {
  const admin = location.hash === '#admin';
  $('#site').hidden = admin; $('#admin').hidden = !admin;
  $('#login').hidden = !(admin && !isAuth());
  $('#panel').hidden = !(admin && isAuth());
  document.title = admin ? 'Панель управления — LAXYD' : 'LAXYD — веб-разработчик Илья Лаксайд';
  if (admin) window.scrollTo({ top: 0 });
}
window.addEventListener('hashchange', route);

$('#loginForm').addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  if (f.login.value.trim() === ADMIN_LOGIN && f.pass.value === ADMIN_PASSWORD) {
    sessionStorage.setItem('laxyd-admin', '1'); f.reset(); $('#loginErr').textContent = ''; route(); renderAdmin();
  } else $('#loginErr').textContent = 'Неверный логин или пароль';
});
$('#logoutBtn').addEventListener('click', () => { sessionStorage.removeItem('laxyd-admin'); route(); toast('Вы вышли из панели'); });

function renderAdmin() {
  $('#stAll').textContent = projects.length;
  $('#stPub').textContent = projects.filter(p => p.status === 'published').length;
  const list = $('#aList'); list.replaceChildren();
  if (!storageOk) { list.append(h('div', { class: 'empty' }, 'Хранилище браузера недоступно. Проверьте, что не включён приватный режим.')); return; }
  if (!projects.length) { list.append(h('div', { class: 'empty' }, 'Проектов пока нет. Нажмите «Добавить проект».')); return; }
  projects.forEach((p, i) => {
    const img = safeImg(p.image), pub = p.status === 'published';
    list.append(h('div', { class: 'a-row' },
      h('div', { class: 'thumb' }, img ? h('img', { src: img, alt: '' }) : 'LAXYD'),
      h('div', {}, h('h3', {}, p.title, h('span', { class: 'badge' + (pub ? ' on' : '') }, pub ? 'Опубликован' : 'Черновик')),
        h('span', { class: 'cat' }, p.short)),
      h('div', { class: 'a-btns' },
        h('button', { title: 'Выше', 'aria-label': 'Поднять выше', disabled: i === 0 ? '' : null, onclick: () => move(i, -1) }, '↑'),
        h('button', { title: 'Ниже', 'aria-label': 'Опустить ниже', disabled: i === projects.length - 1 ? '' : null, onclick: () => move(i, 1) }, '↓'),
        h('button', { onclick: () => openView(p) }, 'Просмотр'),
        h('button', { onclick: () => togglePub(p) }, pub ? 'Снять' : 'Опубликовать'),
        h('button', { onclick: () => openForm(p) }, 'Изменить'),
        h('button', { onclick: () => askDelete(p) }, 'Удалить'))));
  });
  $$('button[disabled]', list).forEach(b => { if (b.getAttribute('disabled') === null) b.removeAttribute('disabled'); });
}
async function safely(fn, okMsg) {
  try { await fn(); await reload(); if (okMsg) toast(okMsg); }
  catch (err) { toast(err.name === 'QuotaExceededError' ? 'Не хватает места в хранилище браузера' : 'Ошибка: ' + err.message, true); }
}
const togglePub = p => safely(() => DB.put({ ...p, status: p.status === 'published' ? 'draft' : 'published' }), p.status === 'published' ? 'Снят с публикации' : 'Опубликован');
function move(i, d) {
  const a = projects[i], b = projects[i + d]; if (!b) return;
  const list = [...projects]; [list[i], list[i + d]] = [list[i + d], list[i]];
  safely(() => Promise.all(list.map((p, idx) => DB.put({ ...p, order: idx }))), 'Порядок изменён');
}
function askDelete(p) {
  $('#confirmText').textContent = `Удалить проект «${p.title}»? Это действие нельзя отменить.`;
  $('#confirmOk').onclick = () => { $('#confirmDlg').close(); safely(() => DB.del(p.id), 'Проект удалён'); };
  $('#confirmDlg').showModal();
}
$$('[data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
$$('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

/* Форма проекта */
let editing = null, imgData = '';
const pf = $('#projForm');
function showPreview(src) {
  const pv = $('#preview'); pv.replaceChildren();
  const s = safeImg(src);
  if (s) { const im = h('img', { src: s, alt: 'Предпросмотр' }); im.onerror = () => { pv.textContent = 'Не удалось загрузить изображение'; }; pv.append(im); }
  else pv.textContent = 'Предпросмотр изображения';
}
function openForm(p) {
  editing = p || null; imgData = p && p.image.startsWith('data:') ? p.image : '';
  pf.reset(); $('#projErr').textContent = '';
  $('#dlgTitle').textContent = p ? 'Редактирование проекта' : 'Новый проект';
  if (p) {
    pf.title.value = p.title; pf.short.value = p.short; pf.full.value = p.full; pf.category.value = p.category;
    pf.tech.value = p.tech.join(', '); pf.url.value = p.url; pf.github.value = p.github;
    pf.imgUrl.value = imgData ? '' : p.image; pf.status.value = p.status; pf.order.value = p.order;
  } else pf.order.value = projects.length;
  showPreview(p ? p.image : '');
  $('#editDlg').showModal();
}
$('#addBtn').addEventListener('click', () => openForm());
pf.imgUrl.addEventListener('input', () => { imgData = ''; pf.imgFile.value = ''; showPreview(pf.imgUrl.value.trim()); });
pf.imgFile.addEventListener('change', () => {
  const f = pf.imgFile.files[0]; if (!f) return;
  if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { $('#projErr').textContent = 'Подходят только PNG, JPG и WebP'; pf.imgFile.value = ''; return; }
  if (f.size > MAX_IMAGE_BYTES) { $('#projErr').textContent = `Файл слишком большой (${(f.size / 1048576).toFixed(1)} МБ). Максимум — 1,5 МБ. Сожмите изображение или вставьте ссылку.`; pf.imgFile.value = ''; return; }
  $('#projErr').textContent = '';
  const r = new FileReader();
  r.onload = () => { imgData = r.result; pf.imgUrl.value = ''; showPreview(imgData); };
  r.onerror = () => { $('#projErr').textContent = 'Не удалось прочитать файл'; };
  r.readAsDataURL(f);
});
pf.addEventListener('submit', e => {
  e.preventDefault();
  const v = n => pf[n].value.trim(), err = $('#projErr');
  if (!v('title')) return void (err.textContent = 'Укажите название проекта');
  if (!v('short')) return void (err.textContent = 'Добавьте краткое описание');
  for (const n of ['url', 'github', 'imgUrl']) if (v(n) && !safeUrl(v(n))) return void (err.textContent = 'Ссылки должны начинаться с http:// или https://');
  const p = {
    id: editing ? editing.id : (crypto.randomUUID ? crypto.randomUUID() : 'p' + Date.now() + Math.random().toString(36).slice(2)),
    created: editing ? editing.created : Date.now(),
    title: v('title'), short: v('short'), full: v('full'), category: v('category'),
    tech: v('tech').split(',').map(t => t.trim()).filter(Boolean).slice(0, 12),
    url: v('url'), github: v('github'), image: imgData || v('imgUrl'),
    status: pf.status.value === 'published' ? 'published' : 'draft',
    order: Math.max(0, parseInt(pf.order.value, 10) || 0)
  };
  $('#editDlg').close();
  safely(() => DB.put(p), editing ? 'Изменения сохранены' : 'Проект добавлен');
});

/* Экспорт / импорт */
$('#exportBtn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ app: 'laxyd-portfolio', version: 1, exported: new Date().toISOString(), projects }, null, 2)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `laxyd-backup-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Резервная копия скачана');
});
$('#importFile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (data.app !== 'laxyd-portfolio' || !Array.isArray(data.projects)) throw new Error('Это не резервная копия LAXYD');
    const list = data.projects.filter(p => p && typeof p.title === 'string' && p.title.trim()).map((p, i) => ({
      id: String(p.id || 'i' + Date.now() + i), created: Number(p.created) || Date.now(),
      title: String(p.title).slice(0, 80), short: String(p.short || '').slice(0, 160), full: String(p.full || '').slice(0, 2000),
      category: String(p.category || '').slice(0, 40), tech: Array.isArray(p.tech) ? p.tech.map(String).slice(0, 12) : [],
      url: safeUrl(p.url) , github: safeUrl(p.github), image: safeImg(String(p.image || '')),
      status: p.status === 'published' ? 'published' : 'draft', order: Number(p.order) || i
    }));
    if (!confirm(`Импортировать проектов: ${list.length}? Текущие проекты будут заменены.`)) return;
    await safely(() => DB.replaceAll(list), 'Резервная копия загружена');
  } catch (err) { toast('Импорт не удался: ' + err.message, true); }
});

/* ============ Запуск ============ */
(async () => {
  try { await DB.open(); } catch (err) { storageOk = false; toast(err.message, true); }
  route();
  try { await reload(); } catch (err) { storageOk = false; toast('Ошибка чтения проектов: ' + err.message, true); renderPublic(); renderAdmin(); }
})();

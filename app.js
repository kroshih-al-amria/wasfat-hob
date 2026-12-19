/* وصفة حب — تطبيق وصفات البيت */
(function () {
  'use strict';

  var USER_KEY = 'wasfat-hob.recipes.v1';
  var STORY_KEY = 'wasfat-hob.stories.v1';

  var root = document.getElementById('root');
  var tabbar = document.getElementById('tabbar');

  var storyEditing = null; // id of the recipe whose story is being edited
  var searchQuery = ''; // نص البحث في قايمة الوصفات

  /* ---------------- data ---------------- */

  function readJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var value = JSON.parse(raw);
      return value === null || value === undefined ? fallback : value;
    } catch (e) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  function userRecipes() {
    var list = readJSON(USER_KEY, []);
    return Array.isArray(list) ? list : [];
  }

  function saveUserRecipes(list) { writeJSON(USER_KEY, list); }

  function stories() {
    var map = readJSON(STORY_KEY, {});
    return map && typeof map === 'object' ? map : {};
  }

  function getStory(id) {
    var map = stories();
    return typeof map[id] === 'string' ? map[id] : '';
  }

  function setStory(id, text) {
    var map = stories();
    if (text && text.trim()) { map[id] = text.trim(); } else { delete map[id]; }
    writeJSON(STORY_KEY, map);
  }

  function builtin() {
    return (window.RECIPES || []).map(function (r) {
      var copy = JSON.parse(JSON.stringify(r));
      copy.section = 'mine';
      copy.builtin = true;
      return copy;
    });
  }

  function recipesFor(section) {
    return builtin().concat(userRecipes()).filter(function (r) {
      return (r.section || 'mine') === section;
    });
  }

  function findRecipe(id) {
    var all = builtin().concat(userRecipes());
    for (var i = 0; i < all.length; i++) {
      if (all[i].id === id) return all[i];
    }
    return null;
  }

  /* ---------------- helpers ---------------- */

  function esc(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function nl2br(value) {
    return esc(value).replace(/\n/g, '<br>');
  }

  function route() {
    var hash = location.hash.replace(/^#/, '');
    if (!hash || hash === '/') return { name: 'home' };
    if (hash === '/jam3') return { name: 'jam3' };
    if (hash === '/add') return { name: 'add' };
    var m = hash.match(/^\/r\/(.+)$/);
    if (m) return { name: 'recipe', id: decodeURIComponent(m[1]) };
    var e = hash.match(/^\/edit\/(.+)$/);
    if (e) return { name: 'edit', id: decodeURIComponent(e[1]) };
    return { name: 'home' };
  }

  function metaChips(r) {
    var out = '';
    if (r.prep) out += '<span class="chip">وقت التحضير <b>' + esc(r.prep) + '</b></span>';
    if (r.cook) out += '<span class="chip">وقت الطهي <b>' + esc(r.cook) + '</b></span>';
    if (r.servings) out += '<span class="chip chip-servings"><b>' + esc(r.servings) + '</b></span>';
    if (getStory(r.id)) out += '<span class="chip chip-story">فيها حكاية</span>';
    return out ? '<div class="meta">' + out + '</div>' : '';
  }

  function recipeCard(r) {
    return '<a class="rcard" href="#/r/' + encodeURIComponent(r.id) + '">' +
      (r.image ? '<img class="rcard-img" src="' + esc(r.image) + '" alt="" loading="lazy">' : '') +
      '<div class="rcard-top"><h2 class="rcard-name">' + esc(r.name) + '</h2><span class="rcard-arrow">‹</span></div>' +
      (r.tag ? '<p class="rcard-tag">' + esc(r.tag) + '</p>' : '') +
      metaChips(r) +
      '</a>';
  }

  /* ---------------- search ---------------- */

  function normSearch(text) {
    return String(text === undefined || text === null ? '' : text)
      .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
      .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0624/g, '\u0648')
      .replace(/\u0626/g, '\u064A')
      .replace(/\u0629/g, '\u0647')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function searchText(r) {
    var parts = [r.name, r.tag];
    (r.groups || []).forEach(function (group) {
      if (group && group.title) parts.push(group.title);
      parts = parts.concat((group && group.items) || []);
    });
    parts = parts.concat(r.steps || []).concat(r.tips || []).concat(r.note || []).concat(r.outro || []);
    return normSearch(parts.join(' | '));
  }

  function matchesQuery(r, query) {
    var words = normSearch(query).split(' ').filter(Boolean);
    if (!words.length) return true;
    var hay = searchText(r);
    for (var i = 0; i < words.length; i++) {
      if (hay.indexOf(words[i]) === -1) return false;
    }
    return true;
  }

  function searchBoxHtml() {
    return '<div class="search">' +
      '<svg class="search-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.6"/><path d="M15.8 15.8 20 20"/></svg>' +
      '<input id="searchInput" type="search" autocomplete="off" placeholder="دوّري على وصفة…" aria-label="بحث في الوصفات" value="' + esc(searchQuery) + '">' +
      '</div>';
  }

  function listHtml(list, query) {
    if (!list.length) {
      return '<div class="empty"><h2 class="empty-title">مفيش نتايج</h2>' +
        '<p class="empty-text">مفيش وصفة فيها «' + esc(query) + '». جرّبي كلمة تانية.</p></div>';
    }
    return '<div class="list">' + list.map(recipeCard).join('') + '</div>';
  }

  function bindSearch() {
    var input = document.getElementById('searchInput');
    var wrap = document.getElementById('listWrap');
    if (!input || !wrap) return;
    input.addEventListener('input', function () {
      searchQuery = input.value;
      var mine = recipesFor('mine');
      wrap.innerHTML = listHtml(mine.filter(function (r) { return matchesQuery(r, searchQuery); }), searchQuery);
    });
  }

  /* ---------------- screens ---------------- */

  function homeScreen() {
    var mine = recipesFor('mine');
    var cards = !mine.length
      ? '<div class="empty"><h2 class="empty-title">لسه مفيش وصفات</h2><p class="empty-text">ابدئي بأول وصفة من زرار «إضافة وصفة» تحت.</p></div>'
      : searchBoxHtml() + '<div id="listWrap">' + listHtml(mine.filter(function (r) { return matchesQuery(r, searchQuery); }), searchQuery) + '</div>';
    return '<div class="screen">' +
      '<div class="hero">' +
      '<p class="hero-kicker">مطبخ البيت</p>' +
      '<h1 class="hero-title">أكلاتي</h1>' +
      '<p class="hero-desc">وصفات البيت بالمقادير والخطوات، وكل وصفة ليها خانة للحكاية اللي إنتي هتكتبيها.</p>' +
      '</div>' + cards +
      '<p class="foot">كل حاجة بتتسجل على جهازك، والتطبيق بيفتح من غير نت.</p>' +
      '</div>';
  }

  function jam3Screen() {
    var list = recipesFor('jam3');
    var body = list.length
      ? '<div class="list">' + list.map(recipeCard).join('') + '</div>'
      : '<div class="empty">' +
        '<h2 class="empty-title">المجمّعة لسه فاضية</h2>' +
        '<p class="empty-text">هنا هتتجمع الوصفات اللي تجيبيها من النت أو من حد. أول ما تضيفي وصفة وتختاري «مجمّعة»، هتلاقيها هنا.</p>' +
        '<a class="btn" href="#/add">ضيفي وصفة</a>' +
        '</div>';
    return '<div class="screen">' +
      '<div class="hero">' +
      '<p class="hero-kicker">من النت ومن الناس</p>' +
      '<h1 class="hero-title">مجمّعة</h1>' +
      '<p class="hero-desc">وصفات مش من مطبخك، بس عجبتك وعايزة تحتفظي بيها.</p>' +
      '</div>' + body +
      '</div>';
  }

  function storyBlock(r) {
    var story = getStory(r.id);
    var head = '<h2 class="card-head"><span class="dot"></span>حكاية الوصفة</h2>';

    if (storyEditing === r.id) {
      return '<section class="card story-card">' + head +
        '<div class="field"><textarea id="storyInput" placeholder="اكتبي حكايتك هنا...">' + esc(story) + '</textarea>' +
        '<p class="field-hint">الكلام ده بيتحفظ على جهازك، ومش بيتبعت لحاجة.</p></div>' +
        '<div class="story-actions"><button class="btn" data-story-save="' + esc(r.id) + '">حفظ الحكاية</button>' +
        '<button class="btn btn-secondary" data-story-cancel="1">إلغاء</button></div>' +
        '</section>';
    }

    if (story) {
      return '<section class="card story-card">' + head +
        '<p class="story-text">' + nl2br(story) + '</p>' +
        '<div class="story-actions"><button class="btn btn-secondary" data-story-edit="' + esc(r.id) + '">تعديل الحكاية</button>' +
        '<button class="btn btn-ghost" data-story-clear="' + esc(r.id) + '">مسح</button></div>' +
        '</section>';
    }

    return '<section class="card story-card">' + head +
      '<p class="story-empty">الخانة دي مخصصة لكلامك إنتي عن الوصفة. لسه فاضية، وبتتكتب من هنا في أي وقت.</p>' +
      '<div class="story-example"><b>مثال للشكل بس (مش نصك):</b> الوصفة دي مربوطة بذكرى في البيت، والحكاية بتحكي الذكرى دي بأسلوبك.</div>' +
      '<button class="btn" data-story-edit="' + esc(r.id) + '">اكتبي الحكاية</button>' +
      '</section>';
  }

  function notesCard(r) {
    if (Array.isArray(r.note)) {
      if (!r.note.length) return '';
      return '<section class="card">' + r.note.map(function (p) {
        return '<p class="prose">' + esc(p) + '</p>';
      }).join('') + '</section>';
    }
    return r.note ? '<section class="card"><p class="note">' + esc(r.note) + '</p></section>' : '';
  }

  function textCard(paras, title) {
    if (!Array.isArray(paras) || !paras.length) return '';
    return '<section class="card">' + (title ? '<h2 class="card-head"><span class="dot"></span>' + esc(title) + '</h2>' : '') + paras.map(function (p) {
      return '<p class="prose">' + nl2br(p) + '</p>';
    }).join('') + '</section>';
  }

  function recipeScreen(id) {
    var r = findRecipe(id);
    if (!r) {
      return '<div class="screen"><div class="empty"><h2 class="empty-title">الوصفة مش موجودة</h2>' +
        '<p class="empty-text">ممكن تكون اتمسحت من على الجهاز.</p><a class="btn" href="#/">رجوع</a></div></div>';
    }

    var backHref = (r.section === 'jam3') ? '#/jam3' : '#/';

    var ingredients = '';
    (r.groups || []).forEach(function (group, index) {
      if (group && group.title) {
        ingredients += '<p class="group-title"' + (index === 0 ? ' style="margin-top:0"' : '') + '>' + esc(group.title) + '</p>';
      }
      var items = (group && group.items) || [];
      ingredients += '<ul class="ing">' + items.map(function (item) {
        return '<li>' + esc(item) + '</li>';
      }).join('') + '</ul>';
    });

    var steps = (r.steps || []).map(function (step) { return '<li>' + esc(step).replace(/\n/g, '<br>') + '</li>'; }).join('');
    var tips = (r.tips || []).length
      ? '<section class="card"><h2 class="card-head"><span class="dot"></span>' + esc(r.tipsTitle || 'ملاحظات من المطبخ') + '</h2><ul class="tips">' +
        r.tips.map(function (tip) { return '<li>' + esc(tip) + '</li>'; }).join('') + '</ul></section>'
      : '';

    var actions = r.builtin
      ? ''
      : '<div class="story-actions"><a class="btn btn-secondary" href="#/edit/' + encodeURIComponent(r.id) + '">تعديل الوصفة</a>' +
        '<button class="btn btn-ghost" data-delete="' + esc(r.id) + '">مسح الوصفة</button></div>';

    return '<div class="screen">' +
      '<a class="back" href="' + backHref + '"><span class="back-arrow" aria-hidden="true">›</span><span>رجوع</span></a>' +
      '<h1 class="detail-title">' + esc(r.name) + '</h1>' +
      (r.tag ? '<p class="detail-tag">' + esc(r.tag) + '</p>' : '') +
      (metaChips(r) ? metaChips(r) : '') +
      (r.image ? '<img class="detail-img" src="' + esc(r.image) + '" alt="' + esc(r.name) + '">' : '') +
      (r.imageNote ? '<p class="img-note">' + esc(r.imageNote) + '</p>' : '') +
      notesCard(r) +
      (ingredients ? '<section class="card"><h2 class="card-head"><span class="dot"></span>' + esc(r.ingTitle || 'المقادير') + '</h2>' + ingredients + '</section>' : '') +
      (steps ? '<section class="card"><h2 class="card-head"><span class="dot"></span>' + esc(r.stepsTitle || 'الخطوات') + '</h2><ol class="steps">' + steps + '</ol></section>' : '') +
      tips +
      textCard(r.outro, r.outroTitle) +
      storyBlock(r) +
      actions +
      '</div>';
  }

  function addScreen(editId) {
    var r = editId ? findRecipe(editId) : null;
    if (editId && (!r || r.builtin)) { location.hash = '#/'; return ''; }

    var ingredientsText = '';
    if (r) {
      ingredientsText = (r.groups || []).map(function (group) {
        var title = group.title ? group.title + ':' : '';
        var items = (group.items || []).join('\n');
        return [title, items].filter(Boolean).join('\n');
      }).join('\n\n');
    }

    var section = r ? (r.section || 'mine') : 'mine';
    var story = r ? getStory(r.id) : '';

    return '<div class="screen">' +
      '<div class="hero">' +
      '<p class="hero-kicker">' + (r ? 'تعديل' : 'وصفة جديدة') + '</p>' +
      '<h1 class="hero-title">' + (r ? 'عدّلي الوصفة' : 'إضافة وصفة') + '</h1>' +
      '<p class="hero-desc">اكتبي المقادير سطر سطر، والخطوات خطوة خطوة. السطر اللي بينتهي بنقطتين (:) بيبقى عنوان مجموعة مقادير.</p>' +
      '</div>' +
      '<form id="recipeForm" novalidate>' +
      '<div class="field"><label for="f-name">اسم الوصفة</label><input id="f-name" name="name" required placeholder="مثال: محشي ورق عنب" value="' + esc(r ? r.name : '') + '"></div>' +
      '<div class="field"><label for="f-tag">سطر صغير تحتها (اختياري)</label><input id="f-tag" name="tag" placeholder="مثال: وصفة أمي الله يرحمها" value="' + esc(r ? (r.tag || '') : '') + '"></div>' +
      '<div class="field"><label for="f-servings">بتكفي كام شخص</label><input id="f-servings" name="servings" placeholder="مثال: ٤ أشخاص" value="' + esc(r ? (r.servings || '') : '') + '"></div>' +
      '<div class="field"><label for="f-prep">وقت التحضير</label><input id="f-prep" name="prep" placeholder="مثال: ٣٠ دقيقة" value="' + esc(r ? (r.prep || '') : '') + '"></div>' +
      '<div class="field"><label for="f-cook">وقت الطهي</label><input id="f-cook" name="cook" placeholder="مثال: ٤٥ دقيقة" value="' + esc(r ? (r.cook || '') : '') + '"></div>' +
      '<div class="field"><label for="f-ing">المقادير</label><textarea id="f-ing" name="ingredients" placeholder="نص كيلو لحمة مفرومة&#10;بصلة كبيرة&#10;للصوص:&#10;٤ ملاعق صلصة">' + esc(ingredientsText) + '</textarea>' +
      '<p class="field-hint">كل سطر مادة. السطر اللي بينتهي بـ«:» بيبقى عنوان مجموعة.</p></div>' +
      '<div class="field"><label for="f-steps">الخطوات</label><textarea id="f-steps" name="steps" placeholder="كل سطر خطوة.">' + esc(r ? (r.steps || []).join('\n') : '') + '</textarea>' +
      '<p class="field-hint">كل سطر خطوة لوحدها.</p></div>' +
      '<div class="field"><label for="f-story">حكاية الوصفة (اختياري)</label><textarea id="f-story" name="story" placeholder="خانة لكلامك إنتي عن الوصفة.">' + esc(story) + '</textarea></div>' +
      '<div class="field"><label>تحفظيها فين؟</label><div class="radio-row">' +
      '<label class="radio-chip' + (section === 'mine' ? ' is-on' : '') + '"><input type="radio" name="section" value="mine"' + (section === 'mine' ? ' checked' : '') + '> أكلاتي</label>' +
      '<label class="radio-chip' + (section === 'jam3' ? ' is-on' : '') + '"><input type="radio" name="section" value="jam3"' + (section === 'jam3' ? ' checked' : '') + '> مجمّعة</label>' +
      '</div></div>' +
      '<button class="btn btn-block" type="submit">' + (r ? 'حفظ التعديل' : 'حفظ الوصفة') + '</button>' +
      '<p class="form-saved" id="formSaved" hidden>اتحفظت على جهازك.</p>' +
      '</form></div>';
  }

  /* ---------------- parsing ---------------- */

  function parseIngredients(text) {
    var lines = String(text || '').split('\n');
    var groups = [];
    var current = { title: '', items: [] };
    lines.forEach(function (line) {
      var value = line.trim();
      if (!value) return;
      if (/[:：]\s*$/.test(value)) {
        if (current.items.length || current.title) groups.push(current);
        current = { title: value.replace(/[:：]\s*$/, '').trim(), items: [] };
        return;
      }
      current.items.push(value);
    });
    if (current.items.length || current.title) groups.push(current);
    if (!groups.length) groups = [{ title: '', items: [] }];
    return groups;
  }

  function parseLines(text) {
    return String(text || '').split('\n').map(function (line) { return line.trim(); }).filter(Boolean);
  }

  /* ---------------- events ---------------- */

  function handleFormSubmit(form) {
    var data = new FormData(form);
    var name = String(data.get('name') || '').trim();
    if (!name) {
      var field = document.getElementById('f-name');
      if (field) field.focus();
      return;
    }
    var id = form.dataset.editId;
    var list = userRecipes();
    var recipe = {
      id: id || ('u' + Date.now()),
      name: name,
      tag: String(data.get('tag') || '').trim(),
      servings: String(data.get('servings') || '').trim(),
      prep: String(data.get('prep') || '').trim(),
      cook: String(data.get('cook') || '').trim(),
      groups: parseIngredients(data.get('ingredients')),
      steps: parseLines(data.get('steps')),
      tips: [],
      section: data.get('section') === 'jam3' ? 'jam3' : 'mine'
    };
    if (id) {
      var existing = null;
      list = list.map(function (item) {
        if (item.id === id) { existing = item; return recipe; }
        return item;
      });
      if (!existing) list.push(recipe);
    } else {
      list.push(recipe);
    }
    saveUserRecipes(list);
    setStory(recipe.id, String(data.get('story') || ''));
    storyEditing = null;
    location.hash = '#/r/' + encodeURIComponent(recipe.id);
    render();
  }

  document.addEventListener('submit', function (event) {
    if (event.target && event.target.id === 'recipeForm') {
      event.preventDefault();
      handleFormSubmit(event.target);
    }
  });

  document.addEventListener('change', function (event) {
    var input = event.target;
    if (input && input.name === 'section') {
      var chips = document.querySelectorAll('.radio-chip');
      for (var i = 0; i < chips.length; i++) {
        var radio = chips[i].querySelector('input');
        chips[i].classList.toggle('is-on', !!(radio && radio.checked));
      }
    }
  });

  document.addEventListener('click', function (event) {
    var target = event.target.closest ? event.target.closest('[data-story-edit],[data-story-save],[data-story-cancel],[data-story-clear],[data-delete]') : null;
    if (!target) return;

    if (target.hasAttribute('data-story-edit')) {
      storyEditing = target.getAttribute('data-story-edit');
      render();
      var input = document.getElementById('storyInput');
      if (input) input.focus();
      return;
    }
    if (target.hasAttribute('data-story-save')) {
      var box = document.getElementById('storyInput');
      setStory(target.getAttribute('data-story-save'), box ? box.value : '');
      storyEditing = null;
      render();
      return;
    }
    if (target.hasAttribute('data-story-cancel')) {
      storyEditing = null;
      render();
      return;
    }
    if (target.hasAttribute('data-story-clear')) {
      if (window.confirm('تمسحي حكاية الوصفة دي؟')) {
        setStory(target.getAttribute('data-story-clear'), '');
        render();
      }
      return;
    }
    if (target.hasAttribute('data-delete')) {
      if (window.confirm('تمسحي الوصفة دي من على جهازك؟')) {
        var id = target.getAttribute('data-delete');
        saveUserRecipes(userRecipes().filter(function (item) { return item.id !== id; }));
        setStory(id, '');
        location.hash = '#/';
        render();
      }
    }
  });

  /* ---------------- tabs ---------------- */

  var TABS = [
    { key: 'home', href: '#/', label: 'أكلاتي', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H19v3H6.5"/></svg>' },
    { key: 'jam3', href: '#/jam3', label: 'مجمّعة', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 3 7.5 12 12l9-4.5z"/><path d="M3 12.5 12 17l9-4.5"/><path d="M3 17 12 21.5 21 17"/></svg>' },
    { key: 'add', href: '#/add', label: 'إضافة وصفة', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/></svg>' }
  ];

  function renderTabs(active) {
    tabbar.innerHTML = TABS.map(function (tab) {
      var on = tab.key === active ? ' is-on' : '';
      return '<a class="tab' + on + '" href="' + tab.href + '">' + tab.icon + '<span class="tab-label">' + tab.label + '</span></a>';
    }).join('');
  }

  /* ---------------- render ---------------- */

  function render() {
    var r = route();
    if (r.name === 'recipe') { renderTabs('home'); root.innerHTML = recipeScreen(r.id); }
    else if (r.name === 'jam3') { renderTabs('jam3'); root.innerHTML = jam3Screen(); }
    else if (r.name === 'add') { renderTabs('add'); root.innerHTML = addScreen(null); }
    else if (r.name === 'edit') { renderTabs('add'); root.innerHTML = addScreen(r.id); var f = document.getElementById('recipeForm'); if (f) f.dataset.editId = r.id; }
    else { renderTabs('home'); root.innerHTML = homeScreen(); bindSearch(); }
    root.scrollTop = 0;
  }

  window.addEventListener('hashchange', function () { storyEditing = null; render(); });
  render();
})();

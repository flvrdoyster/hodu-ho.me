(function () {
  var KEY = 'honeymoon:packing';
  var BROKEN = 'honeymoon:packing:broken';
  var OLD = 'honeymoon:packing:v1';
  var bags = null;
  var seed = [];
  var brokenRaw = null;
  var oldRaw = null;
  var failed = false;
  var moving = '';
  var box = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function uid(prefix) {
    return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function isStr(v) {
    return typeof v === 'string';
  }

  function split(text) {
    var i = text.indexOf(' · ');
    return i > 0 ? { name: text.slice(0, i), note: text.slice(i + 3) } : { name: text, note: '' };
  }

  function valid(list) {
    return Array.isArray(list) && list.every(function (b) {
      return b && isStr(b.id) && isStr(b.name) && isStr(b.note) && Array.isArray(b.items) && b.items.every(function (t) {
        return t && isStr(t.id) && isStr(t.name) && isStr(t.note);
      });
    });
  }

  function upgradable(list) {
    return Array.isArray(list) && list.every(function (b) {
      return b && isStr(b.id) && (isStr(b.name) || isStr(b.bag)) && Array.isArray(b.items) && b.items.every(function (t) {
        return t && isStr(t.id) && (isStr(t.name) || isStr(t.text));
      });
    });
  }

  function shape(id, from, old) {
    if (from && isStr(from.name)) return { id: id, name: from.name, note: isStr(from.note) ? from.note : '' };
    var parts = split(String(old || ''));
    return { id: id, name: parts.name, note: parts.note };
  }

  function upgrade(list) {
    return list.map(function (b) {
      var bag = shape(b.id, b, b.bag);
      bag.items = b.items.map(function (t) { return shape(t.id, t, t.text); });
      return bag;
    });
  }

  function fromSeed() {
    return (Array.isArray(seed) ? seed : []).map(function (b) {
      var bag = shape(b.id || uid('bag'), b, b.bag);
      bag.items = (b.items || []).map(function (t) { return shape(uid('item'), t, t); });
      return bag;
    });
  }

  function load() {
    var raw = null;
    brokenRaw = null;
    oldRaw = null;
    try {
      raw = window.localStorage.getItem(KEY);
    } catch (e) {
      failed = true;
    }
    if (raw === null) return fromSeed();
    try {
      var list = JSON.parse(raw);
      if (valid(list)) return list;
      if (upgradable(list)) {
        oldRaw = raw;
        return upgrade(list);
      }
    } catch (e) {}
    brokenRaw = raw;
    return [];
  }

  function backup(key, raw) {
    var had = window.localStorage.getItem(key);
    if (had === raw) return;
    window.localStorage.setItem(had === null ? key : key + ':' + Date.now(), raw);
  }

  function save() {
    try {
      if (brokenRaw !== null) {
        backup(BROKEN, brokenRaw);
        brokenRaw = null;
      }
      if (oldRaw !== null) {
        backup(OLD, oldRaw);
        oldRaw = null;
      }
      window.localStorage.setItem(KEY, JSON.stringify(bags));
      failed = false;
    } catch (e) {
      failed = true;
    }
    var warn = box && box.querySelector('.pk-warn');
    if (warn) warn.hidden = !failed;
  }

  function open() {
    bags = load();
    if (oldRaw !== null) save();
  }

  function bagOf(id) {
    for (var i = 0; i < bags.length; i++) if (bags[i].id === id) return bags[i];
    return null;
  }

  function itemOf(bag, id) {
    for (var i = 0; bag && i < bag.items.length; i++) if (bag.items[i].id === id) return bag.items[i];
    return null;
  }

  function act(name, label, bag, item, aria) {
    return '<button type="button" class="pk-act" data-pk="' + name + '" data-bag="' + esc(bag) + '"' + (item ? ' data-item="' + esc(item) + '"' : '') + ' aria-label="' + esc(aria) + '">' + label + '</button>';
  }

  function addForm(kind, bag, placeholder, label) {
    return '<form class="pk-add" data-pkform="' + kind + '" data-bag="' + esc(bag) + '" autocomplete="off"><input name="t" type="text" maxlength="80" placeholder="' + placeholder + '" aria-label="' + placeholder + '"><button type="submit" class="pk-act">' + label + '</button></form>';
  }

  function noteHTML(note) {
    return note ? '<span class="pk-note">' + esc(note) + '</span>' : '';
  }

  function nameButton(b, t) {
    return '<button type="button" class="pk-name" data-pk="edit" data-bag="' + esc(b.id) + '" data-item="' + esc(t.id) + '"><span>' + esc(t.name) + '</span>' + noteHTML(t.note) + '</button>';
  }

  function title(b) {
    return '<div class="pk-title"><h2>' + esc(b.name) + ' · ' + b.items.length + '개</h2>' + noteHTML(b.note) + '</div>';
  }

  function itemHTML(b, t) {
    var others = bags.filter(function (x) { return x.id !== b.id; });
    var out = '<li><div class="pk-line">' + nameButton(b, t) +
      (others.length ? act('move', '옮기기', b.id, t.id, t.name + ' 옮기기') + '<span class="pk-dot">·</span>' : '') +
      act('del', '삭제', b.id, t.id, t.name + ' 삭제') + '</div>';
    if (moving === t.id && others.length) {
      out += '<div class="pk-to">' + others.map(function (x) {
        return '<button type="button" class="pk-act" data-pk="to" data-bag="' + esc(b.id) + '" data-item="' + esc(t.id) + '" data-to="' + esc(x.id) + '">' + esc(x.name) + '</button>';
      }).join('') + '</div>';
    }
    return out + '</li>';
  }

  function inner() {
    var out = '<p class="mu pk-warn"' + (failed ? '' : ' hidden') + '>이 기기에 저장하지 못했어요</p>';
    if (!bags.length) out += '<p class="mu pk-none">가방을 추가해 짐을 정리해요</p>';
    bags.forEach(function (b) {
      out += '<section><div class="pk-head">' + title(b) +
        act('rename', '이름 바꾸기', b.id, '', b.name + ' 이름 바꾸기') + '<span class="pk-dot">·</span>' +
        act('drop', '삭제', b.id, '', b.name + ' 가방 삭제') + '</div><ul>' +
        b.items.map(function (t) { return itemHTML(b, t); }).join('') + '</ul>' +
        addForm('item', b.id, '물건 이름', '추가') + '</section>';
    });
    return out + addForm('bag', '', '가방 이름', '가방 추가');
  }

  function paint(focusForm) {
    var drafts = {};
    [].forEach.call(box.querySelectorAll('.pk-add'), function (f) {
      drafts[f.dataset.pkform + f.dataset.bag] = f.elements.t.value;
    });
    box.innerHTML = inner();
    [].forEach.call(box.querySelectorAll('.pk-add'), function (f) {
      var k = f.dataset.pkform + f.dataset.bag;
      if (k !== focusForm && drafts[k]) f.elements.t.value = drafts[k];
      if (k === focusForm) f.elements.t.focus();
    });
  }

  function field(value, label) {
    var input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 80;
    input.value = value;
    input.placeholder = label;
    input.setAttribute('aria-label', label);
    return input;
  }

  function editor(target, restore) {
    var was = { name: target.name, note: target.note };
    var form = document.createElement('form');
    form.className = 'pk-edit';
    form.autocomplete = 'off';
    var name = field(was.name, '이름');
    var note = field(was.note, '메모');
    form.appendChild(name);
    form.appendChild(note);
    var closed = false;
    function apply() {
      target.name = name.value.trim() || was.name;
      target.note = note.value.trim();
      save();
    }
    function close(cancel) {
      if (closed) return;
      closed = true;
      if (cancel) {
        target.name = was.name;
        target.note = was.note;
        save();
      } else apply();
      setTimeout(function () {
        if (form.isConnected) form.replaceWith(restore());
      }, 0);
    }
    form.addEventListener('input', apply);
    form.addEventListener('keydown', function (e) {
      if (e.isComposing) return;
      if (e.key === 'Escape') { e.preventDefault(); close(true); }
      if (e.key === 'Enter') { e.preventDefault(); close(false); }
    });
    form.addEventListener('focusout', function () {
      setTimeout(function () {
        if (!form.contains(document.activeElement)) close(false);
      }, 0);
    });
    form.addEventListener('submit', function (e) { e.preventDefault(); close(false); });
    return form;
  }

  function node(html) {
    var d = document.createElement('div');
    d.innerHTML = html;
    return d.firstChild;
  }

  function relabel(bag) {
    var q = '[data-bag="' + bag.id + '"]';
    var ren = box.querySelector('[data-pk="rename"]' + q), drop = box.querySelector('[data-pk="drop"]' + q);
    if (ren) ren.setAttribute('aria-label', bag.name + ' 이름 바꾸기');
    if (drop) drop.setAttribute('aria-label', bag.name + ' 가방 삭제');
    [].forEach.call(box.querySelectorAll('[data-to="' + bag.id + '"]'), function (b) { b.textContent = bag.name; });
  }

  function onClick(e) {
    var btn = e.target.closest('[data-pk]');
    if (!btn) return;
    var kind = btn.dataset.pk, bag = bagOf(btn.dataset.bag), item = itemOf(bag, btn.dataset.item);
    if (!bag) return;
    if (kind === 'edit' && item) {
      var form = editor(item, function () {
        var line = node(nameButton(bag, item));
        var q = '[data-item="' + item.id + '"]';
        var move = box.querySelector('[data-pk="move"]' + q), del = box.querySelector('[data-pk="del"]' + q);
        if (move) move.setAttribute('aria-label', item.name + ' 옮기기');
        if (del) del.setAttribute('aria-label', item.name + ' 삭제');
        return line;
      });
      btn.replaceWith(form);
      form.firstChild.focus();
      return;
    }
    if (kind === 'rename') {
      var head = btn.parentNode.querySelector('.pk-title');
      if (!head) return;
      var f = editor(bag, function () {
        relabel(bag);
        return node(title(bag));
      });
      head.replaceWith(f);
      f.firstChild.focus();
      return;
    }
    if (kind === 'move' && item) {
      moving = moving === item.id ? '' : item.id;
    } else if (kind === 'del' && item) {
      bag.items.splice(bag.items.indexOf(item), 1);
      save();
    } else if (kind === 'to' && item) {
      var dest = bagOf(btn.dataset.to);
      if (!dest) return;
      bag.items.splice(bag.items.indexOf(item), 1);
      dest.items.push(item);
      moving = '';
      save();
    } else if (kind === 'drop') {
      if (bag.items.length && !window.confirm('‘' + bag.name + '’ 가방과 물건 ' + bag.items.length + '개를 지울까요?')) return;
      bags.splice(bags.indexOf(bag), 1);
      save();
    } else return;
    paint();
  }

  function onSubmit(e) {
    var form = e.target.closest('.pk-add');
    if (!form) return;
    e.preventDefault();
    var v = form.elements.t.value.trim();
    if (!v) return;
    if (form.dataset.pkform === 'bag') {
      var made = { id: uid('bag'), name: v, note: '', items: [] };
      bags.push(made);
      save();
      form.elements.t.value = '';
      paint('item' + made.id);
      return;
    }
    var bag = bagOf(form.dataset.bag);
    if (!bag) return;
    bag.items.push({ id: uid('item'), name: v, note: '' });
    save();
    form.elements.t.value = '';
    paint('item' + bag.id);
  }

  window.addEventListener('storage', function (e) {
    if (e.key !== KEY) return;
    open();
    if (box && box.isConnected) paint();
  });

  window.HoneymoonPacking = {
    mount: function (el, data) {
      seed = data || [];
      if (!bags) open();
      box = el;
      moving = '';
      el.innerHTML = inner();
      el.addEventListener('click', onClick);
      el.addEventListener('submit', onSubmit);
    }
  };
})();

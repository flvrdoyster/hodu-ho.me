(function () {
  var KEY = 'honeymoon:packing';
  var BROKEN = 'honeymoon:packing:broken';
  var bags = null;
  var seed = [];
  var brokenRaw = null;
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

  function valid(list) {
    return Array.isArray(list) && list.every(function (b) {
      return b && typeof b.id === 'string' && typeof b.bag === 'string' && Array.isArray(b.items) && b.items.every(function (t) {
        return t && typeof t.id === 'string' && typeof t.text === 'string';
      });
    });
  }

  function fromSeed() {
    return (Array.isArray(seed) ? seed : []).map(function (b) {
      return {
        id: b.id || uid('bag'),
        bag: String(b.bag || ''),
        items: (b.items || []).map(function (t) { return { id: uid('item'), text: String(t) }; })
      };
    });
  }

  function load() {
    var raw = null;
    brokenRaw = null;
    try {
      raw = window.localStorage.getItem(KEY);
    } catch (e) {
      failed = true;
    }
    if (raw === null) return fromSeed();
    try {
      var list = JSON.parse(raw);
      if (valid(list)) return list;
    } catch (e) {}
    brokenRaw = raw;
    return [];
  }

  function save() {
    try {
      if (brokenRaw !== null) {
        window.localStorage.setItem(window.localStorage.getItem(BROKEN) === null ? BROKEN : BROKEN + ':' + Date.now(), brokenRaw);
        brokenRaw = null;
      }
      window.localStorage.setItem(KEY, JSON.stringify(bags));
      failed = false;
    } catch (e) {
      failed = true;
    }
    var warn = box && box.querySelector('.pk-warn');
    if (warn) warn.hidden = !failed;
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

  function nameButton(b, t) {
    return '<button type="button" class="pk-name" data-pk="edit" data-bag="' + esc(b.id) + '" data-item="' + esc(t.id) + '">' + esc(t.text) + '</button>';
  }

  function title(b) {
    return esc(b.bag) + ' · ' + b.items.length + '개';
  }

  function itemHTML(b, t) {
    var others = bags.filter(function (x) { return x.id !== b.id; });
    var out = '<li><div class="pk-line">' + nameButton(b, t) +
      (others.length ? act('move', '옮기기', b.id, t.id, t.text + ' 옮기기') + '<span class="pk-dot">·</span>' : '') +
      act('del', '삭제', b.id, t.id, t.text + ' 삭제') + '</div>';
    if (moving === t.id && others.length) {
      out += '<div class="pk-to">' + others.map(function (x) {
        return '<button type="button" class="pk-act" data-pk="to" data-bag="' + esc(b.id) + '" data-item="' + esc(t.id) + '" data-to="' + esc(x.id) + '">' + esc(x.bag) + '</button>';
      }).join('') + '</div>';
    }
    return out + '</li>';
  }

  function inner() {
    var out = '<p class="mu pk-warn"' + (failed ? '' : ' hidden') + '>이 기기에 저장하지 못했어요</p>';
    if (!bags.length) out += '<p class="mu pk-none">가방을 추가해 짐을 정리해요</p>';
    bags.forEach(function (b) {
      out += '<section><div class="pk-head"><h2>' + title(b) + '</h2>' +
        act('rename', '이름 바꾸기', b.id, '', b.bag + ' 이름 바꾸기') + '<span class="pk-dot">·</span>' +
        act('drop', '삭제', b.id, '', b.bag + ' 가방 삭제') + '</div><ul>' +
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

  function editor(value, apply, restore) {
    var form = document.createElement('form');
    form.className = 'pk-edit';
    form.autocomplete = 'off';
    var input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 80;
    input.value = value;
    input.setAttribute('aria-label', '이름');
    form.appendChild(input);
    var closed = false;
    function close(cancel) {
      if (closed) return;
      closed = true;
      var v = input.value.trim();
      apply(cancel || !v ? value : v);
      setTimeout(function () {
        if (form.isConnected) form.replaceWith(restore());
      }, 0);
    }
    input.addEventListener('input', function () {
      var v = input.value.trim();
      if (v) apply(v);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); close(true); }
    });
    input.addEventListener('blur', function () { close(false); });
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
    if (ren) ren.setAttribute('aria-label', bag.bag + ' 이름 바꾸기');
    if (drop) drop.setAttribute('aria-label', bag.bag + ' 가방 삭제');
    [].forEach.call(box.querySelectorAll('[data-to="' + bag.id + '"]'), function (b) { b.textContent = bag.bag; });
  }

  function onClick(e) {
    var btn = e.target.closest('[data-pk]');
    if (!btn) return;
    var kind = btn.dataset.pk, bag = bagOf(btn.dataset.bag), item = itemOf(bag, btn.dataset.item);
    if (!bag) return;
    if (kind === 'edit' && item) {
      var form = editor(item.text, function (v) { item.text = v; save(); }, function () { return node(nameButton(bag, item)); });
      btn.replaceWith(form);
      form.firstChild.focus();
      return;
    }
    if (kind === 'rename') {
      var head = btn.parentNode.querySelector('h2');
      var f = editor(bag.bag, function (v) { bag.bag = v; save(); }, function () {
        relabel(bag);
        return node('<h2>' + title(bag) + '</h2>');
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
      if (bag.items.length && !window.confirm('‘' + bag.bag + '’ 가방과 물건 ' + bag.items.length + '개를 지울까요?')) return;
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
      var made = { id: uid('bag'), bag: v, items: [] };
      bags.push(made);
      save();
      form.elements.t.value = '';
      paint('item' + made.id);
      return;
    }
    var bag = bagOf(form.dataset.bag);
    if (!bag) return;
    bag.items.push({ id: uid('item'), text: v });
    save();
    form.elements.t.value = '';
    paint('item' + bag.id);
  }

  window.addEventListener('storage', function (e) {
    if (e.key !== KEY) return;
    bags = load();
    if (box && box.isConnected) paint();
  });

  window.HoneymoonPacking = {
    mount: function (el, data) {
      seed = data || [];
      if (!bags) bags = load();
      box = el;
      moving = '';
      el.innerHTML = inner();
      el.addEventListener('click', onClick);
      el.addEventListener('submit', onSubmit);
    }
  };
})();

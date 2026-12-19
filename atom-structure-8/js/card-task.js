/* 原子、离子半径卡片共用引擎
 * 翻面只用于读数。当前正确归位的卡片是进度、散点和计算器的唯一数据源。
 * 每张卡只有一条操作记录。按住已放入表格的卡片拖动，可改放或拖回池中。
 */
(function () {
  'use strict';

  var CARD_W = 108;
  var CARD_H = 88;

  // Fisher–Yates 洗牌：卡片池初始顺序随机，学生不能靠序号直接归位
  function shuffle(list) {
    var arr = list.slice();
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  // 卡片背面的小放大镜按钮：只有翻到背面才看得到，点它才会放大预览
  function zoomButtonHTML() {
    return '<button class="card-zoom" type="button" aria-label="放大查看" title="放大查看">' +
      '<svg viewBox="0 0 20 20" aria-hidden="true">' +
        '<circle cx="8.6" cy="8.6" r="5.4" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
        '<line x1="12.8" y1="12.8" x2="17" y2="17" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>' +
      '</svg>' +
    '</button>';
  }

  function CardTask(config) {
    this.config = config;
    this.key = config.storageKey;
    this.items = shuffle(config.items); // 打乱卡片顺序，避免按原子序数排好队
    this.itemById = {};
    this.items.forEach(function (it) { this.itemById[it.id] = it; }, this);

    this.records = {};   // 每张卡片的历史记录
    this.orderCount = 0; // 首次操作顺序计数器
    this.pos = {};       // 卡片在池中的位置与漂浮速度
    this.cardEls = {};   // 卡片 DOM
    this.cells = {};     // 周期表格子 DOM
    this.dragging = null;
    this.showOverlay = false; // 是否叠加原子半径
    this.previewTimer = null; // 卡片放大预览的计时器
    this.autoPreviewed = {};  // 已经自动放大过的卡片：每张只自动放大第一次
  }

  /* ================= 初始化 ================= */
  CardTask.prototype.init = function () {
    this.pool = document.getElementById('pool');
    this.stage = document.getElementById('stage');

    // 拖拽层：卡片拖出卡片池后临时放到这里，才能跟着指针越过周期表
    this.dragLayer = document.createElement('div');
    this.dragLayer.className = 'drag-layer';
    this.dragLayer.id = 'drag-layer';
    this.stage.appendChild(this.dragLayer);

    // 只为本次学习的前 20 号元素建立周期表格子。
    var built = window.App.buildPeriodicTable(document.getElementById('periodic'), {
      cell: this.config.cellSize || 58,
      onCell: this.onCellClick.bind(this)
    });
    this.cells = built.cells;

    this.buildCards();
    this.buildSide();
    this.restore();

    this.bindButtons();
    this.bindDrag();
    this.bindOverlay();

    this.renderAll();
    this.startLoop();

    // 页面标题与任务说明
    var meta = this.config.meta;
    document.getElementById('page-title').textContent = meta.subtitle;
    document.getElementById('eyebrow').textContent = this.config.eyebrow;
    document.title = meta.title + ' · 元素周期律';

    // 切换日间/夜间模式后重绘散点图等由 JS 生成的图形，让颜色跟着主题走
    var self = this;
    // 横竖屏切换、工具栏改变可用高度时，重新计算行距，不重建卡片。
    var lastHeight = this.pool.clientHeight;
    function fitRows() {
      var height = self.pool.clientHeight;
      if (!height || height === lastHeight) return;
      lastHeight = height;
      var grid = verticalGrid(height, self.rowCount, self.cardHeight);
      self.items.forEach(function (item, index) {
        var pos = self.pos[item.id];
        var newY = grid.top + Math.floor(index / self.colCount) * (self.cardHeight + grid.gap);
        pos.y += newY - pos.homeY;
        pos.homeY = newY;
        self.setTransform(item.id);
      });
      self.renderScatter();
    }
    window.addEventListener('resize', fitRows);
    if (window.ResizeObserver) {
      var observer = new ResizeObserver(fitRows);
      observer.observe(this.pool);
    }
    document.addEventListener('chemthemechange', function () {
      self.renderAll();
      // 记录浮层开着时，里面的大散点图也要按新配色重画
      var overlay = document.getElementById('record-overlay');
      if (overlay && overlay.classList.contains('is-open')) self.openRecords();
    });
  };

  /* ================= 卡片：创建与漂浮 ================= */
  function verticalGrid(height, rows, cardHeight) {
    var gap = Math.min(42, (height - 32 - rows * cardHeight) / Math.max(1, rows - 1));
    return { gap: gap, top: (height - rows * cardHeight - (rows - 1) * gap) / 2 };
  }

  CardTask.prototype.buildCards = function () {
    var self = this;
    var pool = this.pool;
    var poolW = pool.clientWidth;
    var poolH = pool.clientHeight;
    // 每行居中，空位不压到其他卡片。投屏和平板横屏均沿用舞台坐标。
    var cols = Math.min(this.items.length, Math.max(1, Math.floor((poolW - 22) / (CARD_W + 10))));
    var rows = Math.ceil(this.items.length / cols);
    var maxRows = Math.max(1, Math.floor((poolH - 22) / (CARD_H + 10)));
    if (rows > maxRows) {
      rows = maxRows;
      cols = Math.ceil(this.items.length / rows);
    }
    var w = this.cardWidth = Math.min(CARD_W, Math.floor((poolW - 22) / cols) - 10);
    var h = this.cardHeight = Math.min(CARD_H, Math.floor((poolH - 22) / rows) - 10);
    var gapX = Math.min(32, (poolW - 32 - cols * w) / Math.max(1, cols - 1));
    this.rowCount = rows;
    this.colCount = cols;
    var vertical = verticalGrid(poolH, rows, h);
    var gapY = vertical.gap;
    var startY = vertical.top;
    var motion = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.items.forEach(function (item, index) {
      var col = index % cols;
      var row = Math.floor(index / cols);
      var count = Math.min(cols, self.items.length - row * cols);
      var startX = (poolW - count * w - (count - 1) * gapX) / 2;
      var x = startX + col * (w + gapX);
      var y = startY + row * (h + gapY);
      // 轻微漂浮，不让相邻卡片相互遮挡。
      self.pos[item.id] = {
        x: x,
        y: y,
        homeX: x,
        homeY: y,
        rot: 0,
        rotBase: motion ? (Math.random() - 0.5) * 1.5 : 0,
        phase: Math.random() * Math.PI * 2,
        orbitR: motion ? Math.min(4, gapX * 0.22, gapY * 0.22) : 0,
        orbitSpeed: 0.6 + Math.random() * 0.3,
        paused: false,
        placed: false
      };

      var el = document.createElement('div');
      el.className = 'chem-card';
      el.dataset.id = item.id;
      el.style.width = w + 'px';
      el.style.height = h + 'px';
      el.style.zIndex = String(2 + index);
      el.innerHTML =
        '<div class="card-inner">' +
          '<div class="card-face front">' + self.config.frontHTML(item) + '</div>' +
          '<div class="card-face back">' + self.config.backHTML(item) + zoomButtonHTML() + '</div>' +
        '</div>';
      pool.appendChild(el);
      self.cardEls[item.id] = el;
      self.setTransform(item.id);

      // 鼠标悬停 / 手指按住时暂停漂浮，便于抓取
      el.addEventListener('pointerenter', function () {
        if (self.pos[item.id]) self.pos[item.id].paused = true;
      });
      el.addEventListener('pointerleave', function () {
        if (self.pos[item.id] && (!self.dragging || self.dragging.item.id !== item.id)) self.pos[item.id].paused = false;
      });

      el.addEventListener('pointerdown', function (ev) {
        if (self.dragging || ev.isPrimary === false || ev.button !== 0) return;
        self.beginDrag(el, item, ev);
      });
    });
  };

  CardTask.prototype.setTransform = function (id) {
    var p = this.pos[id];
    var el = this.cardEls[id];
    if (!p || !el) return;
    el.style.transform =
      'translate3d(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px,0) rotate(' + p.rot.toFixed(2) + 'deg)';
  };

  // 漂浮动画循环
  CardTask.prototype.startLoop = function () {
    var self = this;
    var last = performance.now();

    function frame(now) {
      var dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      self.items.forEach(function (item) {
        var p = self.pos[item.id];
        if (!p || !p.orbitR || p.paused || p.placed) return;
        p.phase += p.orbitSpeed * dt;
        p.x = p.homeX + Math.cos(p.phase) * p.orbitR;
        p.y = p.homeY + Math.sin(p.phase * 0.85) * p.orbitR * 0.65;
        p.rot = p.rotBase + Math.sin(p.phase * 0.6) * 0.75;
        self.setTransform(item.id);
      });

      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  };

  /* ================= 拖拽与翻面 ================= */
  // 拖动时使用一张临时卡。直到松手确认落点，原格、进度和记录都不变。
  CardTask.prototype.beginDrag = function (el, item, ev, sourceCell) {
    if (this.dragging || ev.isPrimary === false || ev.button !== 0) return;
    ev.preventDefault();
    this.cancelPreviewTimer();
    var rect = el.getBoundingClientRect();
    this.pos[item.id].paused = true;
    this.dragging = {
      item: item,
      source: el,
      sourceCell: sourceCell || null,
      // 触摸浏览器可能把点在卡片中央的手势分给附近的按钮。用实际按下的位置
      // 区分轻点卡片和右下角放大镜。即使从按钮上起手，也可以直接拖动。
      zoom: !sourceCell && el.classList.contains('is-flipped') &&
        ev.clientX >= rect.left + rect.width * 0.57 && ev.clientY >= rect.top + rect.height * 0.46 &&
        !!ev.target.closest('.card-zoom'),
      pointerId: ev.pointerId,
      startX: ev.clientX,
      startY: ev.clientY,
      anchorX: sourceCell ? 0.5 : (ev.clientX - rect.left) / rect.width,
      anchorY: sourceCell ? 0.5 : (ev.clientY - rect.top) / rect.height
    };
    try { el.setPointerCapture(ev.pointerId); } catch (err) { /* 旧浏览器仍监听窗口事件 */ }
  };

  CardTask.prototype.bindDrag = function () {
    var self = this;
    function moved(d, ev) {
      return Math.hypot(ev.clientX - d.startX, ev.clientY - d.startY) > 8;
    }
    window.addEventListener('pointermove', function (ev) {
      var d = self.dragging;
      if (!d || ev.pointerId !== d.pointerId) return;
      if (!d.ghost) {
        if (!moved(d, ev)) return;
        d.ghost = self.cardEls[d.item.id].cloneNode(true);
        d.ghost.removeAttribute('data-id');
        d.ghost.setAttribute('aria-hidden', 'true');
        d.ghost.classList.add('is-dragging');
        d.ghost.classList.remove('is-flipped', 'is-previewing');
        d.ghost.style.display = '';
        d.ghost.style.pointerEvents = 'none';
        d.source.style.opacity = '0';
        self.dragLayer.appendChild(d.ghost);
      }

      var r = self.dragLayer.getBoundingClientRect();
      var x = (ev.clientX - r.left) * self.dragLayer.offsetWidth / r.width - d.anchorX * self.cardWidth;
      var y = (ev.clientY - r.top) * self.dragLayer.offsetHeight / r.height - d.anchorY * self.cardHeight;
      d.ghost.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
      self.highlightCellAt(ev.clientX, ev.clientY);
    });

    function finish(ev, cancelled) {
      var d = self.dragging;
      if (!d || (ev.pointerId !== undefined && ev.pointerId !== d.pointerId)) return;
      self.dragging = null;
      if (d.ghost) d.ghost.remove();
      d.source.style.opacity = '';
      self.pos[d.item.id].paused = false;
      self.clearCellHighlight();
      if (cancelled) return;

      if (!d.ghost && !moved(d, ev)) {
        // 轻点已归位的卡片时只读数，不误取出，也不虚增翻面次数。
        if (d.sourceCell) {
          window.App.toast(d.item.sym + ' · ' + self.config.displayValue(d.item) + ' ' + self.config.unit);
          return;
        }
        if (d.zoom) {
          self.previewCard(d.item);
          return;
        }
        if (self.flip(d.item) && !self.autoPreviewed[d.item.id]) self.schedulePreview(d.item);
        return;
      }

      var target = self.cellAt(ev.clientX, ev.clientY);
      if (target === d.sourceCell) return;
      if (target) {
        self.tryPlace(d.item, target);
      } else if (d.sourceCell) {
        // 只有明确拖回卡片池才撤回。松手在其他空白处、窗口失焦均回原位。
        var pool = self.pool.getBoundingClientRect();
        if (ev.clientX >= pool.left && ev.clientX <= pool.right &&
            ev.clientY >= pool.top && ev.clientY <= pool.bottom) {
          self.withdraw(d.item);
          self.save();
          self.renderAll();
        }
      }
    }
    window.addEventListener('pointerup', function (ev) { finish(ev, false); });
    ['pointercancel', 'lostpointercapture', 'blur', 'pagehide'].forEach(function (type) {
      window.addEventListener(type, function (ev) { finish(ev, true); });
    });
  };

  // 找到指针所在的周期表格子
  CardTask.prototype.cellAt = function (clientX, clientY) {
    var found = null;
    Object.keys(this.cells).forEach(function (z) {
      var cell = this.cells[z];
      var r = cell.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        found = cell;
      }
    }, this);
    return found;
  };

  CardTask.prototype.highlightCellAt = function (clientX, clientY) {
    this.clearCellHighlight();
    var cell = this.cellAt(clientX, clientY);
    if (cell) cell.classList.add('is-hover');
  };

  CardTask.prototype.clearCellHighlight = function () {
    Object.keys(this.cells).forEach(function (z) {
      this.cells[z].classList.remove('is-hover');
    }, this);
  };

  /* ================= 翻面 ================= */
  CardTask.prototype.getRecord = function (item) {
    if (!this.records[item.id]) {
      this.records[item.id] = {
        order: ++this.orderCount,
        flipCount: 0,
        firstFlipAt: 0,
        placed: false,
        slotZ: null,
        correct: false,
        placedAt: 0,
        timeSpent: null
      };
    }
    return this.records[item.id];
  };

  CardTask.prototype.flip = function (item) {
    var rec = this.getRecord(item);
    rec.flipCount += 1;
    if (!rec.firstFlipAt) rec.firstFlipAt = Date.now();
    var isFlipped = this.cardEls[item.id].classList.toggle('is-flipped');
    this.save();
    return isFlipped;
  };

  /* ================= 卡片放大预览 ================= */
  CardTask.prototype.cancelPreviewTimer = function () {
    if (this.previewTimer && !document.querySelector('.card-preview-layer')) {
      clearTimeout(this.previewTimer);
      this.previewTimer = null;
    }
  };

  // 先让原位翻面动画走完，再把卡片放大到屏幕中央
  CardTask.prototype.schedulePreview = function (item) {
    if (this.previewTimer) return;
    var self = this;
    this.previewTimer = setTimeout(function () {
      self.previewTimer = null;
      var cardEl = self.cardEls[item.id];
      // 期间若又翻回正面，就不再放大预览
      if (!self.dragging && !self.pos[item.id].placed && cardEl && cardEl.classList.contains('is-flipped')
          && !document.getElementById('record-overlay').classList.contains('is-open')) {
        // 确认这次真的放大了，才记住“这张卡已经自动放大过”
        self.autoPreviewed[item.id] = true;
        self.previewCard(item);
      }
    }, 440);
  };

  // 背面卡片放大到屏幕中央、背景虚化，停留约 2.6 秒再缩回原位
  CardTask.prototype.previewCard = function (item) {
    if (this.previewTimer) return;

    var el = this.cardEls[item.id];
    if (!el) return;

    var self = this;
    var rect = el.getBoundingClientRect();
    if (!rect.width) return;

    var layer = document.createElement('div');
    layer.className = 'card-preview-layer';

    // 克隆保持设计尺寸，用 scale 控制视觉大小，内部字号比例才不会被裁切
    var clone = el.cloneNode(true);
    clone.classList.remove('is-dragging');
    clone.classList.add('card-preview');
    clone.style.left = '0px';
    clone.style.top = '0px';
    clone.removeAttribute('data-id');
    clone.style.transformOrigin = 'top left';
    var from = 'translate(' + rect.left.toFixed(1) + 'px,' + rect.top.toFixed(1) + 'px) scale(' +
      (rect.width / this.cardWidth).toFixed(4) + ')';
    clone.style.transform = from;
    layer.appendChild(clone);
    document.body.appendChild(layer);

    var scale = Math.min(
      (window.innerHeight * 0.56) / this.cardHeight,
      (window.innerWidth * 0.52) / this.cardWidth
    );
    var tx = window.innerWidth / 2 - (this.cardWidth * scale) / 2;
    var ty = window.innerHeight / 2 - (this.cardHeight * scale) / 2;

    el.classList.add('is-previewing');
    void clone.offsetWidth; // 先让起始位置生效，保证有放大过渡

    layer.classList.add('is-on');
    clone.style.transform = 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(' + scale.toFixed(3) + ')';

    function close() {
      if (!layer.parentNode) return;
      clone.style.transform = from;
      layer.classList.remove('is-on');
      clearTimeout(self.previewTimer);
      self.previewTimer = setTimeout(function () {
        if (layer.parentNode) layer.parentNode.removeChild(layer);
        el.classList.remove('is-previewing');
        self.previewTimer = null;
      }, 420);
    }

    // 放大镜由 pointerup 打开。等下一次按下才收起，避免同一次触控
    // 随后派发给新遮罩的 click 立即关闭预览。
    layer.addEventListener('touchend', function (ev) { ev.preventDefault(); }, {passive: false});
    layer.addEventListener('pointerdown', function (ev) {
      ev.preventDefault();
      close();
    }, {once: true});
    this.previewTimer = setTimeout(close, 2600);
  };

  /* ================= 归位 ================= */
  CardTask.prototype.withdraw = function (item) {
    var rec = this.records[item.id];
    if (!rec || !rec.placed) return;
    var source = this.cells[rec.slotZ];
    source.classList.remove('is-wrong', 'is-correct');
    source.querySelector('.pt-slot').innerHTML = '';
    rec.placed = false;
    rec.correct = false;
    rec.placedAt = 0;
    rec.slotZ = null;
    rec.timeSpent = null;
    this.showFloatingCard(item.id);
  };

  CardTask.prototype.tryPlace = function (item, cell) {
    if (cell.classList.contains('is-reference')) {
      window.App.toast('浅灰格无需归位，请选择其他位置');
      return;
    }
    if (cell.querySelector('.placed-card')) {
      window.App.toast('该格已有卡片，可先拖出重新放置');
      return;
    }
    this.withdraw(item);
    var rec = this.getRecord(item);
    rec.placed = true;
    rec.slotZ = Number(cell.dataset.z);
    rec.correct = rec.slotZ === item.z;
    if (rec.correct) {
      rec.placedAt = Date.now();
      rec.timeSpent = rec.firstFlipAt ? Math.max(0, (rec.placedAt - rec.firstFlipAt) / 1000) : null;
      window.App.toast('归位正确 · ' + item.sym);
    } else {
      window.App.toast('位置不对，可将红色卡片拖到正确位置');
    }
    this.renderPlaced(item, cell, rec.correct);
    this.hideFloatingCard(item.id);
    this.save();
    this.renderAll();
  };

  CardTask.prototype.renderPlaced = function (item, cell, correct) {
    var self = this;
    var slot = cell.querySelector('.pt-slot');
    slot.innerHTML = '';

    var chip = document.createElement('div');
    chip.className = 'placed-card' + (correct ? '' : ' is-wrong');
    chip.innerHTML =
      '<span class="pc-sym">' + item.sym + '</span>' +
      '<span class="pc-value">' + this.config.chipValue(item) + '</span>';

    // 已归位的卡片可以再次拖出重放
    chip.addEventListener('pointerdown', function (ev) {
      self.beginDrag(chip, item, ev, cell);
    });

    slot.appendChild(chip);
    cell.classList.toggle('is-correct', correct);
    cell.classList.toggle('is-wrong', !correct);
  };

  CardTask.prototype.hideFloatingCard = function (id) {
    var el = this.cardEls[id];
    if (el) el.style.display = 'none';
    if (this.pos[id]) this.pos[id].placed = true;
  };

  CardTask.prototype.showFloatingCard = function (id) {
    var el = this.cardEls[id];
    if (el) el.style.display = '';
    if (this.pos[id]) this.pos[id].placed = false;
  };

  /* ================= 恢复上次记录 ================= */
  CardTask.prototype.restore = function () {
    var self = this;
    var data = window.App.load(this.key) || {};
    var saved = data.records || {};
    // 仅恢复现在卡池中的项目，并以实际落点复核。旧版已删去的元素不能进入统计。
    this.items.forEach(function (item) {
      var rec = saved[item.id];
      if (!rec || typeof rec !== 'object') return;
      rec.order = Number(rec.order) || self.orderCount + 1;
      self.orderCount = Math.max(self.orderCount, rec.order);
      rec.flipCount = Number(rec.flipCount) || 0;
      self.records[item.id] = rec;
      if (rec.flipCount % 2) self.cardEls[item.id].classList.add('is-flipped');
      if (rec.flipCount) self.autoPreviewed[item.id] = true;
      var slotZ = Number(rec.slotZ);
      var cell = self.cells[slotZ];
      if (rec.placed && cell && !cell.classList.contains('is-reference') && !cell.querySelector('.placed-card')) {
        rec.correct = slotZ === item.z;
        self.renderPlaced(item, cell, rec.correct);
        self.hideFloatingCard(item.id);
      } else {
        rec.placed = false;
        rec.correct = false;
        rec.slotZ = null;
        rec.timeSpent = null;
      }
    });
  };

  /* ================= 右侧：周期表格子点击 ================= */
  CardTask.prototype.onCellClick = function (el) {
    window.App.toast(el.z + ' · ' + el.sym + ' ' + el.name);
  };

  /* ================= 观察记录与半径计算器 ================= */
  CardTask.prototype.buildSide = function () {
    var side = document.getElementById('side-body');
    var self = this;

    if (side) side.innerHTML =
      '<div class="stat-row" id="stat-row"></div>' +
      '<div class="recent-line" id="recent-info">最近归位　—</div>' +
      (this.config.sideHint ? '<div class="side-hint-text">' + this.config.sideHint + '</div>' : '');

    // 只有原子半径页使用半径计算器。
    var calc = document.getElementById('calc-body');
    if (!calc) return;

    calc.innerHTML =
      '<div class="calc-formula">| r<sub>x</sub> − r<sub>' + this.config.refLabel + '</sub> | ÷ r<sub>' +
        this.config.refLabel + '</sub> × 100%</div>' +
      '<div class="calc-row"><select class="calc-select" id="calc-select" aria-label="选择已归位的其他金属"></select></div>' +
      '<div class="calc-result"><span class="r-label">相对差值</span><span class="r-value" id="calc-value">—</span></div>' +
      '<div class="calc-foot">r<sub>' + this.config.refLabel + '</sub> = ' + this.config.refValue + ' pm · 仅比较金属半径</div>';

    document.getElementById('calc-select').addEventListener('change', function () {
      self.renderCalc();
    });

    var toggle = document.getElementById('calc-toggle');
    var pop = document.getElementById('calc-pop');
    var close = document.getElementById('calc-close');

    function setOpen(open) {
      pop.hidden = !open;
      if (toggle) {
        toggle.classList.toggle('is-on', open);
        toggle.setAttribute('aria-expanded', String(open));
      }
    }

    if (toggle && pop) {
      toggle.setAttribute('aria-expanded', 'false');
      toggle.addEventListener('click', function () {
        self.cancelPreviewTimer();
        setOpen(pop.hidden);
      });
    }
    if (close && pop) {
      close.addEventListener('click', function () {
        setOpen(false);
      });
    }
  };

  CardTask.prototype.renderAll = function () {
    this.renderProgress();
    this.renderScatter();
    this.renderStats();
    this.renderSide();
    this.renderCalc();
  };

  // 记录包含翻面、错放和直接正确归位，进度只统计当前正确的卡片。
  CardTask.prototype.recordedItems = function () {
    var self = this;
    return this.items.filter(function (it) {
      return !!self.records[it.id];
    }).sort(function (a, b) {
      return self.records[a.id].order - self.records[b.id].order;
    });
  };

  CardTask.prototype.renderProgress = function () {
    var chip = document.getElementById('progress-chip');
    var done = this.placedItems().length;
    // 全部归位后把卡池的空白让给图表，仍可将卡片拖回原处。
    this.stage.classList.toggle('is-complete', done === this.items.length);
    chip.textContent = '已归位 ' + done + ' / ' + this.items.length;
    var mark = document.getElementById('pool-watermark');
    if (mark) {
      mark.hidden = this.items.some(function (it) { return !this.pos[it.id].placed; }, this);
      mark.textContent = done === this.items.length ? '全部归位' : '请检查标红的卡片';
    }
  };

  // 正确归位到周期表的卡片：只有这些卡片才进入散点图，突出“位—构—性”的关系
  CardTask.prototype.placedItems = function () {
    var self = this;
    return this.items.filter(function (item) {
      var rec = self.records[item.id];
      return rec && rec.placed && rec.correct;
    }).sort(function (a, b) {
      return self.records[a.id].order - self.records[b.id].order;
    });
  };

  CardTask.prototype.scatterPoints = function () {
    var self = this;
    var pts = [];
    this.placedItems().forEach(function (item) {
      if (!self.config.chartable(item)) return;
      self.config.pointsFor(item).forEach(function (p) {
        pts.push(p);
      });
    });
    return pts;
  };

  // 统计散点图上的已归位数。
  CardTask.prototype.litElementCount = function () {
    var self = this;
    return this.placedItems().filter(function (item) {
      return self.config.chartable(item);
    }).length;
  };

  CardTask.prototype.renderScatter = function (target) {
    target = target || document.getElementById('scatter');
    var meta = this.config.meta;
    var pts = this.scatterPoints();
    var total = this.config.chartTotal;
    var overlay = this.config.overlay;
    var extra = [];
    var legend = null;

    // 叠加只显示已正确归位的离子对应的原子。计数不因叠加改变。
    if (!pts.length) this.showOverlay = false;
    var toggle = document.getElementById('btn-atomic-r');
    if (toggle) {
      toggle.classList.toggle('is-on', this.showOverlay);
      toggle.textContent = this.showOverlay ? '收起原子半径' : '叠加原子半径';
      toggle.setAttribute('aria-pressed', String(this.showOverlay));
    }
    if (this.showOverlay && overlay) {
      extra = overlay.points(this.placedItems());
      legend = [
        { label: '离子半径', color: '#0d9488' },
        { label: overlay.label, color: overlay.color, hollow: true }
      ];
    }

    window.Charts.scatter(target, {
      width: target.clientWidth || 1300,
      height: target.clientHeight || 400,
      xMin: meta.xMin,
      xMax: meta.xMax,
      xTicks: meta.xTicks,
      yMin: meta.yMin,
      yMax: meta.yMax,
      yTicks: meta.yTicks || 5,
      xLabel: meta.scatterX,
      yLabel: meta.scatterY,
      unit: this.config.unit,
      formatY: this.config.formatY,
      points: pts,
      extraPoints: extra,
      extraColor: overlay ? overlay.color : null,
      extraLabel: overlay ? overlay.label : null,
      legend: legend,
      counterText: '已归位 ' + this.litElementCount() + ' / ' + total
    });
  };

  CardTask.prototype.renderStats = function () {
    var row = document.getElementById('stat-row');
    if (!row) return;
    var correct = this.placedItems().length;
    var wrong = this.items.filter(function (it) {
      var rec = this.records[it.id];
      return rec && rec.placed && !rec.correct;
    }, this).length;
    function stat(label, n) {
      return '<div class="mini-stat"><div class="ms-label">' + label +
        '</div><div class="ms-value">' + n + '</div></div>';
    }
    row.innerHTML = stat('已归位', correct) +
      stat('待归位', this.items.length - correct - wrong) + stat('待纠正', wrong);
  };

  CardTask.prototype.renderSide = function () {
    var info = document.getElementById('recent-info');
    if (!info) return;
    var rec = this.records;
    var item = this.placedItems().sort(function (a, b) {
      return (rec[b.id].placedAt || 0) - (rec[a.id].placedAt || 0);
    })[0];
    info.innerHTML = item ? '最近归位　<b>' + item.sym + '</b>　' +
      this.config.displayValue(item) + ' ' + this.config.unit : '最近归位　—';
  };

  CardTask.prototype.renderCalc = function () {
    var self = this;
    var select = document.getElementById('calc-select');
    var valueBox = document.getElementById('calc-value');
    if (!select || !valueBox) return;

    var metals = this.placedItems().filter(function (it) {
      return it.isMetal && it.z !== 13 && (!self.config.calcEligible || self.config.calcEligible(it));
    }).sort(function (a, b) { return a.z - b.z; });
    var keep = select.value;

    if (!metals.length) {
      select.innerHTML = '<option value="">请先归位铝以外的金属卡片</option>';
      select.disabled = true;
      valueBox.textContent = '—';
      return;
    }

    select.disabled = false;
    select.innerHTML = metals.map(function (item) {
      return '<option value="' + item.id + '">' + item.sym + ' · ' +
        self.config.displayValue(item) + ' ' + self.config.unit + '</option>';
    }).join('');

    if (metals.some(function (item) { return item.id === keep; })) select.value = keep;

    var item = this.itemById[select.value] || metals[0];
    if (!item) {
      valueBox.textContent = '—';
      return;
    }

    var value = this.config.numericValue(item);
    if (value === null || isNaN(value)) {
      valueBox.textContent = '—';
      return;
    }

    var diff = Math.abs(value - this.config.refValue) / this.config.refValue * 100;
    valueBox.innerHTML = diff.toFixed(1) + '<small>%</small>';
  };

  /* ================= 记录面板 ================= */
  CardTask.prototype.bindButtons = function () {
    var self = this;
    var overlay = document.getElementById('record-overlay');

    document.getElementById('btn-records').addEventListener('click', function () {
      self.openRecords();
    });
    document.getElementById('btn-record-close').addEventListener('click', function () {
      overlay.classList.remove('is-open');
    });
    overlay.addEventListener('click', function (ev) {
      if (ev.target === overlay) overlay.classList.remove('is-open');
    });
    document.getElementById('btn-record-reset').addEventListener('click', function () {
      self.reset();
    });
    document.getElementById('btn-reset').addEventListener('click', function () {
      self.reset();
    });
  };

  // 一键叠加对应元素的原子半径，与离子半径异色对比
  CardTask.prototype.bindOverlay = function () {
    var self = this;
    var btn = document.getElementById('btn-atomic-r');
    if (!btn || !this.config.overlay) return;

    btn.addEventListener('click', function () {
      // 仅对已归位的离子叠加显示对应原子。
      if (!self.placedItems().length) {
        window.App.toast('先把离子卡片正确归位到周期表，再叠加对应的原子半径');
        return;
      }
      self.showOverlay = !self.showOverlay;
      self.renderScatter();
    });
  };

  CardTask.prototype.openRecords = function () {
    this.cancelPreviewTimer();
    var self = this;
    var touched = this.recordedItems();
    var placed = this.placedItems();
    var flipped = touched.filter(function (it) { return self.records[it.id].flipCount > 0; });
    var times = placed.map(function (it) {
      return self.records[it.id].timeSpent;
    }).filter(function (t) { return typeof t === 'number'; });
    var average = times.length ? times.reduce(function (a, b) { return a + b; }, 0) / times.length : null;
    var pending = touched.filter(function (it) {
      var rec = self.records[it.id];
      return rec.placed && !rec.correct;
    }).length;

    document.getElementById('record-title').textContent = this.config.meta.title + ' · 探究记录';
    function box(label, value) {
      return '<div class="stat-box"><div class="stat-label">' + label +
        '</div><div class="stat-value">' + value + '</div></div>';
    }
    document.getElementById('record-stats').innerHTML =
      box('已正确归位', placed.length + '<small>/ ' + this.items.length + '</small>') +
      box('待纠正', pending) +
      box('已翻面', flipped.length) +
      box('平均停留', average === null ? '—' : average.toFixed(1) + '<small>s</small>');

    var table = document.getElementById('record-table');
    if (!touched.length) {
      table.innerHTML = '<tr><td class="record-empty">将卡片拖入周期表，或轻点翻面，即可查看操作记录。</td></tr>';
    } else {
      var rows = touched.map(function (item, index) {
        var rec = self.records[item.id];
        var state = rec.correct ? '<span class="done">已归位</span>'
          : (rec.placed ? '<span class="undone">待纠正</span>' : '<span class="muted">未归位</span>');
        var stay = rec.timeSpent == null
          ? (rec.firstFlipAt ? '<span class="muted">计时中</span>' : '—')
          : rec.timeSpent.toFixed(1) + ' s';
        return '<tr>' +
          '<td class="num">' + (index + 1) + '</td>' +
          '<td>' + item.sym + '　<span class="muted">' + item.name + '</span></td>' +
          '<td class="num">' + self.config.displayValue(item) + '</td>' +
          '<td class="num">' + rec.flipCount + '</td>' +
          '<td class="num">' + stay + '</td>' +
          '<td>' + state + '</td>' +
        '</tr>';
      }).join('');
      table.innerHTML = '<thead><tr>' +
          '<th>操作顺序</th><th>卡片</th><th>半径 / pm</th><th>翻面次数</th><th>停留时间</th><th>归位状态</th>' +
        '</tr></thead><tbody>' + rows + '</tbody>';
    }
    // 在记录面板可见后，按实际容器大小绘图，使用和活动页完全相同的数据。
    document.getElementById('record-overlay').classList.add('is-open');
    window.App.fitStage();
    this.renderScatter(document.getElementById('record-chart'));
  };

  /* ================= 存储与重置 ================= */
  CardTask.prototype.save = function () {
    window.App.save(this.key, {
      records: this.records,
      orderCount: this.orderCount
    });
  };

  CardTask.prototype.reset = function () {
    if (!confirm('确定重置本页吗？卡片和散点图都将恢复到初始状态。')) return;
    window.App.clear(this.key);
    clearTimeout(this.previewTimer);
    document.querySelectorAll('.card-preview-layer').forEach(function (el) { el.remove(); });
    this.previewTimer = null;
    this.autoPreviewed = {};
    this.dragging = null;
    this.dragLayer.innerHTML = '';
    this.showOverlay = false;
    this.records = {};
    this.orderCount = 0;
    this.stage.classList.remove('is-complete');
    this.items = shuffle(this.items);
    Object.keys(this.cells).forEach(function (z) {
      var cell = this.cells[z];
      cell.classList.remove('is-wrong', 'is-correct', 'is-hover');
      cell.querySelector('.pt-slot').innerHTML = '';
    }, this);
    this.pool.querySelectorAll('.chem-card').forEach(function (el) { el.remove(); });
    this.buildCards();
    var close = document.getElementById('calc-close');
    if (close) close.click();
    document.getElementById('record-overlay').classList.remove('is-open');
    ['record-table', 'record-stats', 'record-chart'].forEach(function (id) {
      document.getElementById(id).innerHTML = '';
    });
    this.renderAll();
    window.App.toast('记录已清空');
  };

  window.CardTask = CardTask;
})();

/* 两个半径探究页共用的离线 SVG 散点图。坐标取决于原子序数和半径，
   不随已归位卡片的数量、拖放顺序或是否叠加另一组数据而改变。 */
(function () {
  'use strict';

  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // 同组数据按原子序数去重。未归位的序号在坐标轴上留空。
  function series(points) {
    var byZ = {};
    (points || []).forEach(function (p) {
      if (p && Number.isInteger(+p.x) && p.x >= 1 && p.x <= 20 &&
          p.y != null && p.y !== '' && isFinite(p.y) && p.y >= 0 && p.y <= 240) {
        byZ[Number(p.x)] = p;
      }
    });
    return Object.keys(byZ).map(function (z) { return byZ[z]; });
  }

  function scatter(target, cfg) {
    if (!target) return;
    // clientWidth/Height 不受父级舞台等比缩放影响。面板尚未显示时用传入尺寸。
    var box = getComputedStyle(target);
    var w = target.clientWidth - parseFloat(box.paddingLeft || 0) - parseFloat(box.paddingRight || 0);
    var h = target.clientHeight - parseFloat(box.paddingTop || 0) - parseFloat(box.paddingBottom || 0);
    var W = w > 0 ? w : (cfg.width || 880);
    var H = h > 0 ? h : (cfg.height || 300);
    var css = getComputedStyle(document.documentElement);
    function color(name, fallback) { return css.getPropertyValue('--chart-' + name).trim() || fallback; }
    var grid = color('grid', '#e3eeeb');
    var gridSoft = color('grid-soft', '#eef5f3');
    var axis = color('axis', '#b6d2ca');
    var ink = color('text', '#5d6b66');
    var strong = color('text-strong', '#065f46');
    var label = color('label', '#2f4a44');
    var paper = color('point-stroke', '#fffef8');
    var teal = '#0d9488';
    var rust = cfg.extraColor || '#c2693c';
    var data = series(cfg.points);
    var extra = series(cfg.extraPoints);
    var overlay = extra.length > 0;
    var yLabel = overlay ? '半径 / pm' : (cfg.yLabel || '半径 / pm');
    var font = Math.min(25, Math.max(16, Math.round(Math.min(W / 50, H / 15))));
    var tick = Math.max(14, font - 3);
    var r = Math.round(font * 0.42);
    var left = tick * 2.6, right = W - tick * 0.8;
    var top = tick * 1.9, bottom = H - tick * 2.65;
    var step = (right - left) / 20;
    var ySteps = cfg.yTicks || 5;
    function px(z) { return left + (z - 0.5) * step; }
    function py(pm) { return bottom - pm * (bottom - top) / 240; }
    var out = [];
    function line(x1, y1, x2, y2, stroke, dash) {
      out.push('<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 +
        '" stroke="' + stroke + '" ' + (dash ? 'stroke-dasharray="' + dash + '"' : 'stroke-width="1.5"') + '/>');
    }
    function text(x, y, s, size, fill, anchor, bold, kind) {
      out.push('<text x="' + x + '" y="' + y + '" font-size="' + size + '" text-anchor="' +
        (anchor || 'middle') + '" fill="' + fill + '" font-weight="' + (bold ? '600' : '400') +
        '" class="' + (kind || 'axis-label') + '">' + esc(s) + '</text>');
    }

    out.push('<svg xmlns="http://www.w3.org/2000/svg" class="chart-svg" viewBox="0 0 ' +
      W + ' ' + H + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="' +
      esc((overlay ? '离子半径与原子半径' : yLabel) + '随原子序数变化的散点图') + '">');
    text(left, tick * 1.12, yLabel, tick + 1, strong, 'start', true);
    if (cfg.counterText) text(right, tick * 1.12, cfg.counterText, tick, strong, 'end');

    // 图例单独放在标题行，两种图形与数据点一致，不遮挡较高的 K、P³⁻ 等。
    if (overlay && cfg.legend && cfg.legend.length) {
      var total = cfg.legend.reduce(function (a, it) { return a + it.label.length + 2.5; }, -1.2);
      var lx = (W - total * tick) / 2;
      cfg.legend.forEach(function (it) {
        var size = tick * 0.32;
        var cy = tick * 0.78;
        var col = it.color || (it.hollow ? rust : teal);
        out.push('<ellipse cx="' + (lx + size) + '" cy="' + cy + '" rx="' + size + '" ry="' + size +
          '" fill="' + (it.hollow ? paper : col) + '" stroke="' + col + '" stroke-width="2"/>');
        text(lx + tick, tick * 1.12, it.label, tick, label, 'start', false, 'legend-label');
        lx += tick * (it.label.length + 2.5);
      });
    }
    for (var i = 0; i <= ySteps; i++) {
      var value = 240 * i / ySteps;
      if (i) line(left, py(value), right, py(value), grid, '4 5');
      text(left - 9, py(value) + tick * 0.34, Math.round(value * 10) / 10, tick, ink, 'end', false, 'y-tick');
    }
    for (var z = 1; z <= 20; z++) {
      line(px(z), top, px(z), bottom, gridSoft, '3 5');
      text(px(z), bottom + tick * 1.15, z, tick, ink, 'middle', false, 'x-tick');
    }
    line(left, top, left, bottom, axis);
    line(left, bottom, right, bottom, axis);
    text(right, H - 4, '原子序数', tick, ink, 'end');

    function drawPoint(p, hollow) {
      var fill = hollow ? paper : p.color || teal;
      var stroke = hollow ? rust : paper;
      var pm = cfg.formatY ? cfg.formatY(p.y) : p.y;
      var title = (p.label || '') + '　' + pm + ' ' + (cfg.unit || 'pm');
      if (hollow) title += '（' + (cfg.extraLabel || '原子半径') + '）';
      out.push('<circle class="data-point ' + (hollow ? 'extra-point' : 'main-point') +
        '" data-z="' + Number(p.x) + '" data-pm="' + Number(p.y) + '" cx="' + px(p.x) +
        '" cy="' + py(p.y) + '" r="' + (hollow ? r - 1 : r) + '" fill="' + esc(fill) +
        '" stroke="' + esc(stroke) + '" stroke-width="' + (hollow ? 2.7 : 1.6) + '"><title>' +
        esc(title) + '</title></circle>');
    }
    extra.forEach(function (p) { drawPoint(p, true); });
    data.forEach(function (p) { drawPoint(p, false); });

    // 标注只写一遍，始终与本列的实心点对齐。阳离子标在下方、阴离子标在上方，
    // 给同列的空心点留出位置。记录面板较窄时，上下错开相邻的长标签。
    var previous = null;
    data.forEach(function (p) {
      if (!p.label) return;
      var x = px(p.x), y = py(p.y);
      var above = y - r - font * 0.32;
      var below = y + r + font * 1.04;
      var down = /[⁺+]$/.test(p.label);
      if (above - font * 0.84 < top - 2) down = true;
      if (below + font * 0.2 > bottom) down = false;
      var ty = down ? below : above;
      var width = font * (p.label.length > 3 ? 2.55 : p.label.length > 2 ? 1.98 : 1.53);
      if (previous && x - previous.x < (previous.width + width) / 2 + 2 &&
          Math.abs(ty - previous.y) < font * 1.15) ty = down ? above : below;
      previous = { x: x, y: ty, width: width };
      text(x, ty, p.label, font, label, 'middle', true, 'point-label');
    });
    out.push('</svg>');
    target.innerHTML = out.join('');
  }

  window.Charts = { scatter: scatter };
})();

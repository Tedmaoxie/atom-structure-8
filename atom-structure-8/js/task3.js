/* 离子半径。叠加层只取已正确归位的对应原子。 */
(function () {
  'use strict';

  var meta = window.CHEM.meta.task3;

  var items = window.CHEM.ions.map(function (ion) {
    return {
      id: 'i' + ion.id,
      z: ion.z,       // 原子序数，也是归位格子位置
      sym: ion.sym,
      name: ion.name,
      value: ion.r
    };
  });

  var task = new window.CardTask({
    storageKey: 'task3',
    eyebrow: '离子半径',
    meta: meta,
    items: items,
    unit: 'pm',
    chartTotal: items.length,
    sideHint: '',

    chartable: function () { return true; },
    pointsFor: function (item) { return [{ x: item.z, y: item.value, label: item.sym }]; },
    numericValue: function (item) { return item.value; },
    displayValue: function (item) { return item.value; },
    chipValue: function (item) { return item.value; },

    // 叠加对照：已正确归位的离子对应的原子半径（与原子页一致），用另一种颜色标出
    overlay: {
      label: '原子半径',
      color: '#c2693c',
      points: function (placed) {
        return placed.map(function (item) {
          var el = window.CHEM.byZ[item.z];
          return el && el.atomicRadius ? { x: el.z, y: el.atomicRadius, label: el.sym } : null;
        }).filter(Boolean);
      }
    },

    // 卡片正面：只显示离子符号，原子序数和中文名留给学生自己判断
    frontHTML: function (item) {
      return '<span class="card-fold"></span>' +
        '<span class="card-sym ion">' + item.sym + '</span>';
    },

    // 卡片背面：只留数值，数据来源统一写在"数据说明"里，避免每张卡重复说明
    backHTML: function (item) {
      return '<div class="card-value">' + item.value + '<small>pm</small></div>';
    }
  });

  task.init();
})();

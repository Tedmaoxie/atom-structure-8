/* =====================================================================
   task2.js —— 原子半径卡片探究
   数据：前20号元素中17张卡片，原子半径 / pm
   ===================================================================== */
(function () {
  'use strict';

  var meta = window.CHEM.meta.task2;

  // 卡片数据：金属用金属半径，非金属和类金属用共价半径
  var items = window.CHEM.elementCards.map(function (el) {
    return {
      id: 'e' + el.z,
      z: el.z,
      sym: el.sym,
      name: el.name,
      value: el.atomicRadius,
      radiusType: el.radiusType,
      isMetal: !!el.metallic
    };
  });

  var task = new window.CardTask({
    storageKey: 'task2',
    eyebrow: '原子半径',
    meta: meta,
    items: items,
    unit: 'pm',
    refLabel: meta.refLabel,
    refValue: meta.refValue,
    calcEligible: function (item) { return item.isMetal && item.z !== 13; },
    chartTotal: items.length,
    sideHint: '',
    chartable: function () { return true; },
    pointsFor: function (item) { return [{ x: item.z, y: item.value, label: item.sym }]; },
    numericValue: function (item) { return item.value; },
    displayValue: function (item) { return item.value; },
    chipValue: function (item) { return item.value; },

    // 卡片正面：只显示元素符号，序数和中文名都留给学生自己判断
    frontHTML: function (item) {
      return '<span class="card-fold"></span>' +
        '<span class="card-sym">' + item.sym + '</span>';
    },

    // 卡片背面：标明每个数值对应的半径类型
    backHTML: function (item) {
      return '<div class="card-value">' + item.value + '<small>pm</small></div>' +
        '<div class="card-unit">' + item.radiusType + '</div>';
    }
  });

  task.init();
})();

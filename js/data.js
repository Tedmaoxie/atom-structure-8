/* 两页共用一份数据。col 沿用完整周期表列号，由 common.js 转成八列。
   金属半径与共价半径均采用课堂图表的数据。来源见页面和 README。
   稀有气体的数值留空，绘图时不能按 0 处理。 */
(function () {
  'use strict';
  var elements = [
    { z: 1,  sym: 'H',  name: '氢', period: 1, col: 1, covalent: 37, noble: false },
    { z: 2,  sym: 'He', name: '氦', period: 1, col: 18, covalent: null, noble: true  },
    { z: 3,  sym: 'Li', name: '锂', period: 2, col: 1, metallic: 152, noble: false },
    { z: 4,  sym: 'Be', name: '铍', period: 2, col: 2, metallic: 112, noble: false },
    { z: 5,  sym: 'B',  name: '硼', period: 2, col: 13, covalent: 85, noble: false },
    { z: 6,  sym: 'C',  name: '碳', period: 2, col: 14, covalent: 77, noble: false },
    { z: 7,  sym: 'N',  name: '氮', period: 2, col: 15, covalent: 75, noble: false },
    { z: 8,  sym: 'O',  name: '氧', period: 2, col: 16, covalent: 73, noble: false },
    { z: 9,  sym: 'F',  name: '氟', period: 2, col: 17, covalent: 72, noble: false },
    { z: 10, sym: 'Ne', name: '氖', period: 2, col: 18, covalent: null, noble: true  },
    { z: 11, sym: 'Na', name: '钠', period: 3, col: 1, metallic: 186, noble: false },
    { z: 12, sym: 'Mg', name: '镁', period: 3, col: 2, metallic: 160, noble: false },
    { z: 13, sym: 'Al', name: '铝', period: 3, col: 13, metallic: 143, noble: false },
    { z: 14, sym: 'Si', name: '硅', period: 3, col: 14, covalent: 118, noble: false },
    { z: 15, sym: 'P',  name: '磷', period: 3, col: 15, covalent: 110, noble: false },
    { z: 16, sym: 'S',  name: '硫', period: 3, col: 16, covalent: 103, noble: false },
    { z: 17, sym: 'Cl', name: '氯', period: 3, col: 17, covalent: 100, noble: false },
    { z: 18, sym: 'Ar', name: '氩', period: 3, col: 18, covalent: null, noble: true  },
    { z: 19, sym: 'K',  name: '钾', period: 4, col: 1, metallic: 227, noble: false },
    { z: 20, sym: 'Ca', name: '钙', period: 4, col: 2, metallic: 197, noble: false }
  ];

  // 晶体中离子半径的课堂参考数据，单位 pm。沿用原站的离子编号。
  var ions = [
    { id: 'Li+',  z: 3,  sym: 'Li⁺',  name: '锂离子',  r: 76  },
    { id: 'Be2+', z: 4,  sym: 'Be²⁺', name: '铍离子',  r: 45  },
    { id: 'N3-',  z: 7,  sym: 'N³⁻',  name: '氮离子',  r: 146 },
    { id: 'O2-',  z: 8,  sym: 'O²⁻',  name: '氧离子',  r: 140 },
    { id: 'F-',   z: 9,  sym: 'F⁻',   name: '氟离子',  r: 133 },
    { id: 'Na+',  z: 11, sym: 'Na⁺',  name: '钠离子',  r: 102 },
    { id: 'Mg2+', z: 12, sym: 'Mg²⁺', name: '镁离子',  r: 72  },
    { id: 'Al3+', z: 13, sym: 'Al³⁺', name: '铝离子',  r: 53.5 },
    { id: 'Si4+', z: 14, sym: 'Si⁴⁺', name: '硅离子',  r: 40  },
    { id: 'P3-',  z: 15, sym: 'P³⁻',  name: '磷离子',  r: 212 },
    { id: 'S2-',  z: 16, sym: 'S²⁻',  name: '硫离子',  r: 184 },
    { id: 'Cl-',  z: 17, sym: 'Cl⁻',  name: '氯离子',  r: 181 },
    { id: 'K+',   z: 19, sym: 'K⁺',   name: '钾离子',  r: 138 },
    { id: 'Ca2+', z: 20, sym: 'Ca²⁺', name: '钙离子',  r: 100 }
  ];


  var byZ = {};
  elements.forEach(function (el) {
    el.atomicRadius = el.metallic || el.covalent;
    el.radiusType = el.noble ? null : (el.metallic ? '金属半径' : '共价半径');
    byZ[el.z] = el;
  });
  var atoms = elements.filter(function (el) { return el.atomicRadius != null; });
  var axis = {
    xMin: 0.5, xMax: 20.5, xTicks: elements.map(function (e) { return e.z; }),
    yMin: 0, yMax: 240, yTicks: 5, scatterX: '原子序数'
  };
  var meta = {
    task2: Object.assign({}, axis, {
      title: '原子半径', subtitle: '哪些金属的原子半径与铝接近？',
      scatterY: '原子半径 / pm', refLabel: 'Al', refValue: byZ[13].atomicRadius
    }),
    task3: Object.assign({}, axis, {
      title: '离子半径', subtitle: '离子半径的变化与预测一致吗？',
      scatterY: '离子半径 / pm'
    })
  };
  window.CHEM = { elements: elements, byZ: byZ, elementCards: atoms, ions: ions, meta: meta };
})();


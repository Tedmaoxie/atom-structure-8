/* 首页和探究页按相同的卡片 ID、实际归位位置统计。 */
(function () {
  'use strict';
  var groups = { task2: CHEM.elementCards, task3: CHEM.ions };
  function update() {
    Object.keys(groups).forEach(function (task) {
      var records = (App.load(task) || {}).records || {};
      var total = groups[task].length;
      var done = groups[task].filter(function (it) {
        var record = records[task === 'task2' ? 'e' + it.z : 'i' + it.id];
        return record && record.placed && record.correct && Number(record.slotZ) === it.z;
      }).length;
      document.querySelector('[data-bar="' + task + '"]').style.width = (100 * done / total) + '%';
      document.querySelector('[data-progress="' + task + '"]').textContent = '已归位 ' + done + ' / ' + total;
    });
  }
  document.getElementById('btn-reset-all').addEventListener('click', function () {
    if (!confirm('确定清空原子半径和离子半径的探究记录吗？')) return;
    Object.keys(groups).forEach(App.clear);
    update();
    App.toast('两项记录均已重置');
  });
  window.addEventListener('pageshow', update);
  window.addEventListener('storage', update);
  update();
})();

<script>
window.requestAnimationFrame = function(cb){ return setTimeout(function(){ cb(Date.now()); }, 16); };
window.cancelAnimationFrame = function(id){ clearTimeout(id); };
window.addEventListener('load', function () {
  setInterval(function(){ document.title = document.title; }, 100);
  setTimeout(function () {
    var veil = document.getElementById('veil');
    if (veil) veil.click();
  }, 300);
  function snap(tag, at, html) {
    setTimeout(function(){
      var db = document.getElementById('dream');
      var d = document.createElement('div');
      d.id = 'snap-' + tag;
      d.textContent = tag + ' children=' + db.children.length + (html || '');
      document.body.appendChild(d);
    }, at);
  }
  // 点唤醒幕只淡出，不应自动做梦
  setTimeout(function () {
    var db = document.getElementById('dream');
    var d = document.createElement('div');
    d.id = 'snap-wake';
    d.textContent = 'wake children=' + db.children.length;
    document.body.appendChild(d);
  }, 10200);
  setTimeout(function () { document.getElementById('btn-dream').click(); }, 11000);
  snap('after-first', 24000);
  setTimeout(function () { document.getElementById('btn-dream').click(); }, 25000);
  snap('after-second', 40000);
  // 设置独立页面：数滑块 / 问号按钮 / 门类开关 / 恢复默认按钮与默认值
  setTimeout(function () { document.getElementById('btn-settings').click(); }, 41000);
  setTimeout(function () {
    var info = document.createElement('div');
    info.id = 'snap-info';
    var sliders = document.querySelectorAll('#page-settings input[type=range]');
    var infoBtns = document.querySelectorAll('#page-settings .info-btn');
    var resets = document.querySelectorAll('#page-settings .reset-btn');
    var catRows = document.querySelectorAll('#cat-list .cat-row');
    var catsOn = 0;
    for (var ci = 0; ci < catRows.length; ci++) if (catRows[ci].className.indexOf('on') >= 0) catsOn++;
    var g = function(id){ var e = document.getElementById(id); return e ? e.value : 'none'; };
    info.textContent = 'sliders=' + sliders.length + ' infobtns=' + infoBtns.length +
      ' resets=' + resets.length +
      ' cats=' + catRows.length + ' catson=' + catsOn +
      ' order=' + g('slider-dream-order') + ' speed=' + g('slider-dream-speed') +
      ' maxWords=' + g('slider-dream-maxWords') + ' strangeness=' + g('slider-dream-strangeness') +
      ' stanza=' + g('slider-dream-stanza') + ' ambient=' + g('slider-ambient');
    document.body.appendChild(info);
  }, 42000);
  // 点第一个问号 → 说明弹层应打开且带标题/描述/示例
  setTimeout(function () {
    var b = document.querySelector('#page-settings .info-btn');
    if (b) b.click();
  }, 43000);
  setTimeout(function () {
    var info = document.createElement('div');
    info.id = 'snap-info2';
    var sh = document.getElementById('sheet-info');
    var t = document.getElementById('info-title');
    var d = document.getElementById('info-desc');
    var e = document.getElementById('info-example');
    info.textContent = 'open=' + (sh && sh.classList.contains('open')) +
      ' title=' + (t ? t.textContent : 'none') +
      ' desc=' + (d ? d.textContent.length : -1) +
      ' ex=' + (e ? e.textContent.length : -1);
    document.body.appendChild(info);
  }, 45000);
  // 关闭说明弹层
  setTimeout(function () {
    var c = document.getElementById('btn-info-close');
    if (c) c.click();
    var sh = document.getElementById('sheet-info');
    var info = document.createElement('div');
    info.id = 'snap-info3';
    info.textContent = 'closed=' + !(sh && sh.classList.contains('open'));
    document.body.appendChild(info);
  }, 46000);
  // 门类开关：点第一个主开关 → on 数量应减少
  setTimeout(function () {
    var b = document.querySelector('#cat-list .cat-row .cat-main');
    if (b) b.click();
  }, 47000);
  setTimeout(function () {
    var catRows = document.querySelectorAll('#cat-list .cat-row');
    var catsOn = 0;
    for (var ci = 0; ci < catRows.length; ci++) if (catRows[ci].className.indexOf('on') >= 0) catsOn++;
    var info = document.createElement('div');
    info.id = 'snap-info4';
    info.textContent = 'catson=' + catsOn;
    document.body.appendChild(info);
  }, 48000);
  // 恢复默认：把梦的长度改成 200 → 点它的"默认"按钮 → 应回到 130
  setTimeout(function () {
    var s = document.getElementById('slider-dream-length');
    s.value = '200';
    s.dispatchEvent(new Event('input'));
  }, 48500);
  setTimeout(function () {
    var r = document.querySelector('.reset-btn[data-key="length"]');
    if (r) r.click();
  }, 49000);
  setTimeout(function () {
    var s = document.getElementById('slider-dream-length');
    var v = document.getElementById('val-dream-length');
    var info = document.createElement('div');
    info.id = 'snap-info5';
    info.textContent = 'length=' + (s ? s.value : 'none') + ' val=' + (v ? v.textContent : 'none');
    document.body.appendChild(info);
  }, 49700);
});
</script>
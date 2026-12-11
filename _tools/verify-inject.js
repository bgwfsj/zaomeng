<script>
window.requestAnimationFrame = function(cb){ return setTimeout(function(){ cb(Date.now()); }, 16); };
window.cancelAnimationFrame = function(id){ clearTimeout(id); };
window.addEventListener('load', function () {
  setInterval(function(){ document.title = document.title; }, 100);
  setTimeout(function () {
    var veil = document.getElementById('veil');
    if (veil) veil.click();
  }, 300);
  function snap(tag, at) {
    setTimeout(function(){
      var db = document.getElementById('dream');
      var d = document.createElement('div');
      d.id = 'snap-' + tag;
      d.textContent = tag + ' children=' + db.children.length;
      document.body.appendChild(d);
    }, at);
  }
  snap('after-first', 10000);
  setTimeout(function () { document.getElementById('btn-dream').click(); }, 20000);
  snap('after-second', 40000);
});
</script>
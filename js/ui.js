/* Windward · UI loader.
   The UI code is kept in js/ui-part1.js ... js/ui-part6.js and joined here, then run as one script.
   It was split because a single-file upload truncated the code and broke the live site.
   When a normal single-file push works again, merge the parts back into js/ui.js. */
(function () {
  'use strict';
  var parts = ['js/ui-part1.js', 'js/ui-part2.js', 'js/ui-part3.js', 'js/ui-part4.js', 'js/ui-part5.js', 'js/ui-part6.js'];
  var src = '';
  for (var i = 0; i < parts.length; i++) {
    var x = new XMLHttpRequest();
    x.open('GET', parts[i], false);
    x.send(null);
    if (x.status !== 200) {
      try { console.error('Windward: UI part failed ' + parts[i] + ' (' + x.status + ')'); } catch (e) {}
      return;
    }
    src += x.responseText + '\n';
  }
  (0, eval)(src);
})();

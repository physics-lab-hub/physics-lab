(function () {
  var form = document.getElementById('quizForm');
  if (!form) return;

  var counter = document.getElementById('answeredCount');
  var radios = Array.prototype.slice.call(form.querySelectorAll('input[type="radio"]'));
  var submit = form.querySelector('button[type="submit"]');
  var total = form.querySelectorAll('.q').length;

  function answeredCount() {
    var seen = {};
    radios.forEach(function (r) { if (r.checked) seen[r.name] = true; });
    return Object.keys(seen).length;
  }

  function refreshCounter() {
    if (!counter) return;
    var n = answeredCount();
    if (n === 0) counter.textContent = 'لسه مأجبتش على كل الأسئلة';
    else if (n < total) counter.textContent = 'جاوبت ' + n + ' من ' + total;
    else counter.textContent = 'جاوبت على كل الأسئلة، اضغط صحح';
    if (submit) submit.disabled = n < total;
  }

  radios.forEach(function (radio) {
    radio.addEventListener('change', function () {
      var q = radio.closest('.q');
      if (!q) return;
      Array.prototype.forEach.call(q.querySelectorAll('.opt'), function (label) {
        label.classList.remove('is-correct', 'is-wrong');
      });
      var right = q.querySelector('input[data-correct="1"]');
      if (right && right.closest('.opt')) right.closest('.opt').classList.add('is-correct');
      if (radio.getAttribute('data-correct') !== '1' && radio.closest('.opt')) {
        radio.closest('.opt').classList.add('is-wrong');
      }
      var why = q.querySelector('.why');
      if (why) why.classList.remove('is-hidden');
      refreshCounter();
    });
  });

  refreshCounter();
})();

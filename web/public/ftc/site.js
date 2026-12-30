// Free to Choose draft site. Nothing typed here leaves the page: there is no
// form action, no fetch, and only plan picks (never personal answers) are kept,
// in this tab, so the price follows the visitor from page to page.
(function () {
  'use strict'
  // SAMPLE monthly package prices (medical, dental, vision, hearing). Change them
  // here only. [single, +spouse, +children, family]
  var PRICES = {
    u30: { 500: [408, 856, 804, 1229], 1000: [347, 699, 672, 999], 1500: [321, 633, 617, 905], 2500: [299, 573, 566, 815], 5000: [283, 533, 533, 756] },
    o30: { 500: [533, 1064, 1015, 1506], 1000: [405, 773, 758, 1092], 1500: [370, 695, 692, 983], 2500: [347, 643, 643, 907], 5000: [329, 605, 609, 853] }
  }
  var TOBACCO = 75
  var HOUSE = ['Just me', 'Me and spouse', 'Me and children', 'Family']
  var $ = function (s, r) { return (r || document).querySelector(s) }
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)) }
  var usd = function (n) { return '$' + Number(n).toLocaleString('en-US') }
  var plan = { age: 'u30', house: 0, iua: 2500, tobacco: 0 }
  try { Object.assign(plan, JSON.parse(sessionStorage.getItem('ftc_plan') || '{}')) } catch (e) {}
  function keep() { try { sessionStorage.setItem('ftc_plan', JSON.stringify(plan)) } catch (e) {} }
  function price(p) {
    var base = PRICES[p.age][p.iua][p.house], t = +p.tobacco ? TOBACCO : 0
    return { base: base, tobacco: t, total: base + t }
  }
  function rows(p) {
    var c = price(p)
    return '<tr><td>Free to Choose health package</td><td class="n">' + usd(c.base) + '</td></tr>' +
      (c.tobacco ? '<tr><td>Tobacco or vaping</td><td class="n">' + usd(c.tobacco) + '</td></tr>' : '')
  }
  var pages = {}

  pages.home = function () {
    var r = $('#bill'), out = $('#bill-out')
    // The slider moves in uneven steps so small bills get as much room as big ones.
    var STEPS = [400, 800, 1200, 2000, 3500, 5000, 8000, 12000, 18000, 25000, 40000, 60000, 90000]
    function draw() {
      var bill = STEPS[r.value], iua = +$('input[name=iua]:checked').value, you = Math.min(bill, iua)
      out.textContent = usd(bill); r.setAttribute('aria-valuetext', usd(bill))
      $('#you').textContent = usd(you); $('#them').textContent = usd(bill - you)
      $('.bar .you').style.flexBasis = (you / bill * 100) + '%'
    }
    r.addEventListener('input', draw)
    $$('input[name=iua]').forEach(function (i) { i.addEventListener('change', draw) })
    draw()
  }

  pages.plans = function () {
    $$('#calc input').forEach(function (i) {
      i.checked = String(plan[i.name]) === i.value
      i.addEventListener('change', function () { plan[i.name] = i.name === 'age' ? i.value : +i.value; keep(); draw() })
    })
    function draw() {
      $('#lines').innerHTML = rows(plan)
      $('#total').textContent = usd(price(plan).total)
    }
    draw()
  }

  pages.quiz = function () {
    var Q = [
      ['How old are you?', [['Under 30', 'u30'], ['30 to 64', 'o30'], ['65 or older', '65']], 'age'],
      ['Who is this for?', HOUSE.map(function (h, i) { return [h, i] }), 'house'],
      ['Who pays for your health plan now?', [['I pay all or most of it', 'me'], ['My employer pays most of it', 'job'], ['I don\u2019t have one', 'none']], 'payer'],
      ['In the last three years, has anyone joining been treated, tested or medicated for an ongoing condition?', [['No', 0], ['Yes', 1]], 'pre'],
      ['Is anyone joining pregnant, or planning to be within a year?', [['No', 0], ['Yes', 1]], 'baby'],
      ['Does anyone joining smoke or vape?', [['No', 0], ['Yes', 1]], 'tobacco'],
      ['What medical bill could you pay tomorrow without stress?', [500, 1000, 1500, 2500, 5000].map(function (n) { return [usd(n), n] }), 'iua']
    ]
    var a = {}, n = 0, box = $('#q'), bar = $('.prog i')
    function ask() {
      bar.style.width = (n / Q.length * 100) + '%'
      box.innerHTML = '<h2 tabindex="-1">' + Q[n][0] + '</h2><div class="opts">' +
        Q[n][1].map(function (o, i) { return '<button class="opt" type="button" data-i="' + i + '">' + o[0] + '</button>' }).join('') +
        '</div>' + (n ? '<button class="back" type="button">Back</button>' : '')
      $$('.opt', box).forEach(function (b) {
        b.addEventListener('click', function () { a[Q[n][2]] = Q[n][1][b.dataset.i][1]; n++; n < Q.length ? ask() : done(); focus() })
      })
      var back = $('.back', box); if (back) back.addEventListener('click', function () { n--; ask(); focus() })
    }
    function focus() { $('h2', box).focus({ preventScroll: true }); window.scrollTo(0, 0) }
    function done() {
      bar.style.width = '100%'
      var no = [], slow = []
      if (a.age === '65') no.push('New members need to be under 65. Medicare is the place to start.')
      if (a.payer === 'job') no.push('If your employer pays most of your plan, keeping it is usually the better deal.')
      if (a.pre) no.push('Conditions from the last three years get $0 in year one, up to $25,000 in year two and up to $50,000 in year three.')
      if (a.baby) slow.push('Maternity has its own rules and costs at least two of your chosen amounts. Get the current terms before you join.')
      if (a.payer === 'me') slow.push('Don\u2019t cancel what you have until your membership is approved. Going back to insurance can mean waiting for open enrollment.')
      slow.push('Checkups and long-term prescriptions are generally yours to pay.')
      var li = function (x) { return '<li>' + x + '</li>' }
      if (no.length) {
        box.innerHTML = '<h2 tabindex="-1">This probably isn\u2019t your best option</h2><ul class="plain">' + no.concat(slow).map(li).join('') +
          '</ul><p class="lead" style="margin-top:24px">We\u2019d rather say so now than after a bill arrives.</p><div class="row" style="margin-top:24px"><a class="btn" href="/ftc-plans">Read what the plan does and doesn\u2019t help with</a><button class="btn line" type="button" id="again">Start over</button></div>'
      } else {
        plan.age = a.age; plan.house = a.house; plan.iua = a.iua; plan.tobacco = a.tobacco; keep()
        var c = price(plan)
        box.innerHTML = '<h2 tabindex="-1">You look like a good fit</h2><p class="lead" style="margin-top:16px">Your sample price is <strong>' + usd(c.total) + ' a month</strong> with a ' + usd(a.iua) +
          ' amount per medical need. It includes medical, dental, vision and hearing.' + (c.tobacco ? ' The price includes $75 for tobacco or vaping.' : '') + '</p><h3 style="margin-top:32px">Know before you join</h3><ul class="plain">' + slow.map(li).join('') +
          '</ul><div class="row" style="margin-top:32px"><a class="btn" href="/ftc-join">Start the sample signup</a><a class="btn line" href="/ftc-plans">Change my plan</a></div>'
      }
      var again = $('#again'); if (again) again.addEventListener('click', function () { a = {}; n = 0; ask(); focus() })
    }
    ask()
  }

  pages.join = function () {
    var steps = $$('[data-step]'), n = 0, bar = $('.prog i'), err = $('.err')
    function show() {
      steps.forEach(function (s, i) { s.hidden = i !== n })
      bar.style.width = (n / (steps.length - 1) * 100) + '%'
      err.textContent = ''
      $('#prev').hidden = n === 0 || n === steps.length - 1
      $('#next').hidden = n === steps.length - 1
      $('#next').textContent = steps[n].dataset.next || 'Continue'
      $$('.lines').forEach(function (t) { t.innerHTML = rows(plan) })
      $$('.total').forEach(function (t) { t.textContent = usd(price(plan).total) })
      $('#pick').textContent = HOUSE[plan.house] + ', ' + (plan.age === 'u30' ? 'under 30' : '30 or older') + ', ' + usd(plan.iua) + ' per medical need'
      $$('[data-copy]').forEach(function (d) { d.textContent = $('#' + d.dataset.copy).value })
    }
    $('#next').addEventListener('click', function () {
      var miss = $$('input[required]', steps[n]).some(function (i) { return !i.closest('[hidden]') && (i.type === 'checkbox' ? !i.checked : !i.value.trim()) })
      if (miss) { err.textContent = 'Fill in or check everything on this step to continue.'; return }
      n++; show(); $('h2', steps[n]).focus({ preventScroll: true }); window.scrollTo(0, 0)
    })
    $('#prev').addEventListener('click', function () { n--; show(); window.scrollTo(0, 0) })
    show()
  }

  pages.partners = function () {
    var i = $('#club')
    function draw() {
      var name = i.value.trim() || 'Your club'
      $('#code').textContent = (name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'CLUB') + '12'
      $('#card-name').textContent = name
    }
    i.addEventListener('input', draw); draw()
  }

  var p = document.body.dataset.page
  if (pages[p]) pages[p]()
})()

/* Verità Wallet X-ray: optional "Connect" buttons using the Wallet Standard (Phantom, Solflare, ...).
   READ-ONLY: we call standard:connect and read the public address. We never call sign or send features. The form works without this. */
(function () {
  var box = document.getElementById('address');
  var holder = document.getElementById('wallets');
  var wrap = document.getElementById('connect');
  if (!box || !holder || !wrap) return;
  var seen = [];

  function isSolana(w) {
    return (w.chains || []).some(function (c) { return String(c).indexOf('solana:') === 0; }) && w.features && w.features['standard:connect'];
  }
  function add(w) {
    if (seen.indexOf(w) >= 0 || !isSolana(w)) return;
    seen.push(w);
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'ex';
    if (typeof w.icon === 'string' && w.icon.indexOf('data:image/') === 0) { var i = document.createElement('img'); i.src = w.icon; i.alt = ''; b.appendChild(i); }
    b.appendChild(document.createTextNode('Connect ' + w.name));
    b.addEventListener('click', function () {
      b.disabled = true;
      w.features['standard:connect'].connect().then(function (res) {
        var acc = (res && res.accounts && res.accounts[0]) || (w.accounts && w.accounts[0]);
        if (acc && acc.address) { box.value = acc.address; box.focus(); }
      }).catch(function () { /* user said no: nothing to do */ }).then(function () { b.disabled = false; });
    });
    holder.appendChild(b);
    wrap.hidden = false;
  }

  // Wallet Standard handshake: wallets announce themselves, and we announce that the app is ready.
  var api = { register: function () { for (var k = 0; k < arguments.length; k++) add(arguments[k]); return function () {}; } };
  try { window.addEventListener('wallet-standard:register-wallet', function (e) { if (typeof e.detail === 'function') e.detail(api); }); } catch (e) { /* old browser */ }
  try { window.dispatchEvent(new CustomEvent('wallet-standard:app-ready', { detail: api })); } catch (e) { /* old browser */ }
})();

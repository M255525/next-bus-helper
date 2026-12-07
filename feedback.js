/* 使用者回饋收集箱 — 共用回饋小元件（正本在 小工具/feedback-box/feedback.js，改了用 sync.mjs 同步到各工具）
 * 用法：<script src="feedback.js" data-tool="repo名" defer></script>
 *   data-tool   工具 id（省略時從 github.io/<repo>/ 網址判斷）
 *   data-pos    按鈕位置 br（右下，預設）｜bl（左下）
 *   data-float  "0" 不顯示浮動按鈕，改由工具自己呼叫 MKFeedback.open()（例如放進 ⚙ 常用設定）
 *   data-compact "1" 只顯示圓形 💬 圖示｜"m" 只在手機（≤480px）縮成圖示
 *   data-bottom 按鈕再往上墊高幾 px（工具底部有固定列時）
 *   data-avoid  "0" 關閉自動避讓（預設開：按鈕底下有「固定在畫面上的可點元素」時，
 *               矮的底部列或側欄底部按鈕→按鈕抬到它上方；大彈窗或全螢幕畫面→按鈕暫時收起；
 *               會捲動的清單不管）
 *   data-url    覆寫後端網址（測試用）
 * 只送使用者填的內容＋工具 id、網址（不含 # 與 ? 後面的資料）、瀏覽器、螢幕大小；不讀工具的任何存檔。
 * 樣式全在 Shadow DOM 裡，不會影響工具，也不會被工具的 CSS 影響。 */
(function(){
  'use strict';
  if(window.MKFeedback) return;
  var VER = '1.3.0';
  var DEFAULT_URL = 'https://script.google.com/macros/s/AKfycbw9fECFVK7qbLQtUasTXmT7Hk5tJbSKLFMZHf1uJ41RNQj9PQpm-ydlYqB9GEz6klc/exec';
  var S = document.currentScript || {getAttribute: function(){ return null; }};
  var attr = function(k){ return S.getAttribute ? S.getAttribute('data-' + k) : null; };
  var URL_ = attr('url') || (window.MKFeedbackConfig && MKFeedbackConfig.url) || DEFAULT_URL;
  var POS = attr('pos') === 'bl' ? 'bl' : 'br';
  var FLOAT = attr('float') !== '0';
  var COMPACT = attr('compact') === '1' ? 'cp' : attr('compact') === 'm' ? 'cpm' : '';
  var LIFT = Math.max(0, Math.min(400, parseInt(attr('bottom'), 10) || 0));
  var AVOID = attr('avoid') !== '0';
  var TOOL = (attr('tool') || guessTool()).slice(0, 60);
  var K = 'mkfb.';                     // localStorage 前綴（同網域所有工具共用：冷卻與每日上限一起算）
  var COOLDOWN = 30 * 1000, DAILY = 10, MAXLEN = 1000;
  var TYPES = [['bug', '🐞 有問題'], ['idea', '💡 建議'], ['like', '👍 好用']];
  var REASON = {
    rate: '送出太頻繁了，請過幾分鐘再試。', invalid: '內容有問題，請確認後再送一次。', full: '回饋箱暫時滿了，請改天再試。',
    server: '伺服器暫時有問題，請稍後再試。', action: '伺服器暫時有問題，請稍後再試。'
  };

  function guessTool(){
    var h = location.hostname, seg = location.pathname.split('/').filter(Boolean);
    if(/\.github\.io$/.test(h)) return seg[0] || h.split('.')[0];
    var dir = seg.length && /\.\w+$/.test(seg[seg.length - 1]) ? seg[seg.length - 2] : seg[seg.length - 1];
    return dir || ('local-' + (location.port || h || 'file'));
  }
  function get(k){ try{ return localStorage.getItem(K + k); }catch(e){ return null; } }
  function set(k, v){ try{ localStorage.setItem(K + k, v); }catch(e){} }
  function del(k){ try{ localStorage.removeItem(K + k); }catch(e){} }
  function cid(){
    var id = get('cid');
    if(!id){ id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2); set('cid', id); }
    return id;
  }
  function today(){ var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function quota(){
    var q = {}; try{ q = JSON.parse(get('quota') || '{}'); }catch(e){}
    if(q.day !== today()) q = {day: today(), n: 0, last: 0};
    return q;
  }

  var CSS =
    ':host{all:initial}' +
    '*{box-sizing:border-box;font-family:"Microsoft JhengHei","PingFang TC","Noto Sans TC",system-ui,sans-serif}' +
    '.fab{position:fixed;bottom:calc(18px + var(--lift,0px));z-index:2147483000;display:flex;align-items:center;gap:7px;padding:12px 22px;border-radius:999px;border:2px solid #fff;' +
      'background:#e8590c;color:#fff;font-size:17px;font-weight:700;letter-spacing:.04em;box-shadow:0 6px 20px rgba(232,89,12,.45),0 2px 6px rgba(0,0,0,.25);cursor:pointer;transition:transform .15s,box-shadow .15s,background .15s;animation:mkfbIn .5s ease-out,mkfbPulse 2.4s ease-in-out 1s 3}' +
    '.fab .ic{font-size:21px;line-height:1}' +
    '.fab:hover,.fab:focus-visible{background:#c94a06;transform:translateY(-3px);box-shadow:0 10px 26px rgba(232,89,12,.55),0 3px 8px rgba(0,0,0,.25)}.fab:focus-visible{outline:3px solid #1c7ed6;outline-offset:3px}' +
    '@keyframes mkfbIn{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}' +
    '@keyframes mkfbPulse{0%,100%{box-shadow:0 6px 20px rgba(232,89,12,.45),0 0 0 0 rgba(232,89,12,.5)}50%{box-shadow:0 6px 20px rgba(232,89,12,.45),0 0 0 12px rgba(232,89,12,0)}}' +
    '@media (max-width:480px){.fab{padding:11px 18px;font-size:16px;bottom:calc(14px + var(--lift,0px))}}' +
    '.fab.cp{padding:0;width:54px;height:54px;justify-content:center}.fab.cp .tx{display:none}.fab.cp .ic{font-size:24px}' +
    '@media (max-width:480px){.fab.cpm{padding:0;width:52px;height:52px;justify-content:center}.fab.cpm .tx{display:none}.fab.cpm .ic{font-size:23px}}' +
    '.fab.hid{opacity:0;visibility:hidden;pointer-events:none;transform:translateY(12px);animation:none}' +
    '.fab{transition:transform .15s,box-shadow .15s,background .15s,bottom .2s,opacity .2s}' +
    '.br{right:18px}.bl{left:18px}@media (max-width:480px){.br{right:12px}.bl{left:12px}}' +
    '.ov{position:fixed;inset:0;z-index:2147483001;background:rgba(20,16,10,.45);display:flex;align-items:center;justify-content:center;padding:14px}' +
    '.box{width:min(440px,100%);max-height:calc(100vh - 28px);overflow:auto;background:#fffdf7;color:#2d261c;border-radius:14px;box-shadow:0 18px 50px rgba(0,0,0,.35);padding:18px 18px 14px;font-size:14px;line-height:1.6}' +
    'h2{margin:0;font-size:18px}.top{display:flex;align-items:center;gap:8px;margin-bottom:4px}.top h2{flex:1}' +
    '.x{border:0;background:none;font-size:20px;line-height:1;cursor:pointer;color:#6d6252;padding:4px 6px;border-radius:6px}.x:hover{background:#f1e9da}' +
    '.sub{margin:0 0 12px;color:#6d6252;font-size:13px}' +
    '.types{display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap}' +
    '.types label{flex:1;min-width:96px;cursor:pointer}.types input{position:absolute;opacity:0;pointer-events:none}' +
    '.types span{display:block;text-align:center;padding:7px 6px;border:1.5px solid #d9cdb8;border-radius:9px;background:#fff;font-weight:600}' +
    '.types input:checked+span{border-color:#c4801c;background:#fbefd8;color:#7a4a05}.types input:focus-visible+span{outline:3px solid #e0a23a}' +
    'textarea,input.c{width:100%;border:1.5px solid #d9cdb8;border-radius:9px;padding:8px 10px;font-size:14px;background:#fff;color:#2d261c;resize:vertical}' +
    'textarea{min-height:110px}textarea:focus,input.c:focus{outline:none;border-color:#c4801c}' +
    '.cnt{text-align:right;font-size:12px;color:#8a7e6c;margin:2px 0 8px}.cnt.over{color:#b3261e;font-weight:700}' +
    '.lab{font-size:13px;font-weight:600;margin:4px 0 4px;display:block}' +
    '.chk{display:flex;gap:6px;align-items:flex-start;font-size:13px;color:#4d4436;margin:10px 0 4px;cursor:pointer}' +
    '.note{font-size:12px;color:#8a7e6c;margin:6px 0 12px}' +
    '.hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}' +
    '.row{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}' +
    '.btn{border:1.5px solid #d9cdb8;background:#fff;border-radius:9px;padding:8px 16px;font-size:14px;font-weight:600;cursor:pointer;color:#2d261c}' +
    '.btn.go{background:#c4801c;border-color:#c4801c;color:#fff}.btn:disabled{opacity:.55;cursor:wait}' +
    '.btn:focus-visible{outline:3px solid #e0a23a;outline-offset:1px}' +
    '.msg{margin:8px 0 0;font-size:13px;padding:8px 10px;border-radius:8px}.msg.err{background:#fde8e6;color:#8c1d14}' +
    '.done{text-align:center;padding:10px 4px}.done .big{font-size:40px}.done code{background:#f1e9da;padding:2px 8px;border-radius:6px;font-family:Consolas,monospace}' +
    '@media (prefers-reduced-motion:reduce){.fab{transition:none;animation:none}}';

  var host, root, fab, lastFocus, state = {open: false};

  function el(html){ var t = document.createElement('template'); t.innerHTML = html; return t.content.firstElementChild; }
  function esc(s){ return String(s).replace(/[&<>"']/g, function(c){ return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }

  function mount(){
    if(host) return;
    host = document.createElement('div');
    host.id = 'mkfb-host';
    host.setAttribute('data-tool', TOOL);
    document.body.appendChild(host);
    root = host.attachShadow ? host.attachShadow({mode: 'open'}) : host;
    var st = document.createElement('style'); st.textContent = CSS; root.appendChild(st);
    // 列印時整個藏起來（宿主在 light DOM，規則要放在文件上）
    var ps = document.createElement('style'); ps.textContent = '@media print{#mkfb-host,#mkfb-spacer{display:none!important}}'; document.head.appendChild(ps);
    if(FLOAT){
      fab = el('<button class="fab ' + POS + (COMPACT ? ' ' + COMPACT : '') + '" type="button" aria-haspopup="dialog" aria-label="意見回饋" title="意見回饋：回報問題或給建議"><span class="ic" aria-hidden="true">💬</span><span class="tx">意見回饋</span></button>');
      fab.addEventListener('click', open);
      root.appendChild(fab);
      if(LIFT) fab.style.setProperty('--lift', LIFT + 'px');
      spacer();
      if(AVOID){
        var t = null, kick = function(){ if(!t) t = setTimeout(function(){ t = null; dodge(); }, 120); };
        setInterval(dodge, 900);
        window.addEventListener('scroll', kick, true); window.addEventListener('resize', kick);
        document.addEventListener('click', kick, true); document.addEventListener('keyup', kick, true);
        setTimeout(dodge, 300);
      }
    }
  }

  // 頁尾墊高：捲到最底時，最後的內容（頁尾連結、重設按鈕）會停在浮動按鈕上方，不被蓋住。
  // 只在一般捲動頁面加；整頁自己管捲動（overflow:hidden）或 body 是 grid／橫向 flex 的就不加。底色沿用最後一個區塊（多半是頁尾）。
  function spacer(){
    var b = document.body, cb = getComputedStyle(b), ch = getComputedStyle(document.documentElement);
    if(cb.overflowY === 'hidden' || ch.overflowY === 'hidden' || cb.display.indexOf('grid') >= 0) return;
    if(cb.display.indexOf('flex') >= 0 && cb.flexDirection.indexOf('column') < 0) return;
    if(document.getElementById('mkfb-spacer')) return;
    var bg = 'transparent', k = b.lastElementChild;
    while(k){
      if(k !== host && !/^(SCRIPT|STYLE|TEMPLATE|LINK|NOSCRIPT)$/.test(k.tagName) && k.offsetHeight > 0){
        var cs = getComputedStyle(k);
        if(cs.position !== 'fixed' && cs.position !== 'absolute'){ var c = cs.backgroundColor; if(c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c)) bg = c; break; }
      }
      k = k.previousElementSibling;
    }
    var sp = document.createElement('div');
    sp.id = 'mkfb-spacer'; sp.setAttribute('aria-hidden', 'true');
    sp.style.cssText = 'height:76px;margin:0;padding:0;border:0;background:' + bg + ';pointer-events:none';
    b.insertBefore(sp, host);
  }

  // 自動避讓：只看「固定在畫面上」的可點元素（底部導覽列、彈窗按鈕、浮動工具列）；
  // 一般捲動內容不管（捲到底有頁尾墊高）。canvas 不算（遊戲畫面整片都是 canvas）。
  var HIT = 'a[href],button,input,select,textarea,label,summary,[onclick],[role=button],[role=tab],[tabindex]:not([tabindex="-1"])';
  function dodge(){
    if(!fab || state.open || document.hidden) return;
    var vh = window.innerHeight, vw = window.innerWidth;
    // 先在原位量（關掉動畫才量得到原位），避免抬高後又判斷沒衝突而上下跳
    var prev = fab.style.getPropertyValue('--lift');
    fab.style.transition = 'none'; fab.style.setProperty('--lift', LIFT + 'px');
    var r = fab.getBoundingClientRect(), extra = 0, hide = false;
    fab.style.setProperty('--lift', prev); void fab.offsetWidth; fab.style.transition = '';
    if(!r.width) return;
    var pts = [[r.left + 3, r.top + 3], [r.right - 3, r.top + 3], [r.left + 3, r.bottom - 3], [r.right - 3, r.bottom - 3], [r.left + r.width / 2, r.top + r.height / 2]];
    for(var i = 0; i < pts.length; i++){
      var st = document.elementsFromPoint(pts[i][0], pts[i][1]), e = null;
      for(var j = 0; j < st.length; j++){ if(st[j] !== host && st[j] !== document.body && st[j] !== document.documentElement){ e = st[j]; break; } }
      if(!e || e.id === 'mkfb-spacer') continue;
      var hit = e.closest(HIT); if(!hit) continue;
      var anc = null, scroller = false;
      for(var a = hit; a && a !== document.body && a !== document.documentElement; a = a.parentElement){
        var cs = getComputedStyle(a);
        if(cs.position === 'fixed' || cs.position === 'sticky'){ anc = a; break; }
        if(a !== hit && /(auto|scroll)/.test(cs.overflowY) && a.scrollHeight > a.clientHeight + 2) scroller = true;
      }
      if(!anc) continue;
      var ar = anc.getBoundingClientRect(), big = ar.width >= vw * 0.6 && ar.height >= vh * 0.6, hr = hit.getBoundingClientRect();
      if(ar.height < vh * 0.4 && ar.bottom >= vh - 6) extra = Math.max(extra, Math.ceil(r.bottom - ar.top + 10));   // 矮的底部列：抬到整條上方
      else if(big) hide = true;                                   // 大彈窗／全螢幕畫面：先收起
      else if(scroller) continue;                                 // 側欄裡會捲動的清單：不管
      else if(hr.top > vh * 0.55) extra = Math.max(extra, Math.ceil(r.bottom - hr.top + 10));   // 側欄底部的按鈕：抬到它上方
      else hide = true;
    }
    fab.style.setProperty('--lift', (LIFT + extra) + 'px');
    fab.classList.toggle('hid', hide);
  }

  function open(){
    if(!URL_ || state.open) return;
    mount();
    state.open = true; state.t0 = Date.now();
    // 從浮動按鈕打開時 document.activeElement 是宿主，要記 shadow 裡真正有焦點的按鈕
    lastFocus = (host && document.activeElement === host && root.activeElement) ? root.activeElement : document.activeElement;
    var draft = {}; try{ draft = JSON.parse(get('draft.' + TOOL) || '{}'); }catch(e){}
    var ov = el('<div class="ov" role="presentation"><div class="box" role="dialog" aria-modal="true" aria-labelledby="mkfbT">' +
      '<div class="top"><h2 id="mkfbT">💬 給作者的回饋</h2><button class="x" type="button" data-x aria-label="關閉">✕</button></div>' +
      '<p class="sub">遇到問題、有想要的功能，或覺得好用，都歡迎告訴我。每一則都會親自看。</p>' +
      '<form novalidate>' +
      '<div class="types" role="radiogroup" aria-label="回饋類型">' + TYPES.map(function(t){
        return '<label><input type="radio" name="type" value="' + t[0] + '"' + ((draft.type || 'bug') === t[0] ? ' checked' : '') + '><span>' + t[1] + '</span></label>';
      }).join('') + '</div>' +
      '<label class="lab" for="mkfbMsg">想說的話</label>' +
      '<textarea id="mkfbMsg" name="msg" maxlength="' + (MAXLEN + 200) + '" placeholder="例如：按「下載 PDF」沒有反應，我用的是手機。"></textarea>' +
      '<div class="cnt" aria-live="polite"></div>' +
      '<label class="lab" for="mkfbC">聯絡方式（選填，只用來回覆你）</label>' +
      '<input class="c" id="mkfbC" name="contact" maxlength="100" autocomplete="email" placeholder="Email 或 LINE ID">' +
      '<label class="chk"><input type="checkbox" name="tech" checked> 附上技術資訊（瀏覽器、螢幕大小、目前頁面網址），方便找出問題</label>' +
      '<div class="hp" aria-hidden="true"><label>網站 <input name="website" tabindex="-1" autocomplete="off"></label></div>' +
      '<p class="note">請不要填寫密碼、身分證字號或別人的個人資料。回饋不會附上你在工具裡輸入的任何內容。</p>' +
      '<div class="row"><button class="btn" type="button" data-x>取消</button><button class="btn go" type="submit">送出</button></div>' +
      '<div class="msg" hidden></div></form></div></div>');
    root.appendChild(ov);
    var f = ov.querySelector('form'), ta = f.msg, cnt = ov.querySelector('.cnt');
    ta.value = draft.msg || ''; f.contact.value = draft.contact || get('contact') || '';
    function count(){ var n = ta.value.trim().length; cnt.textContent = n + ' / ' + MAXLEN; cnt.classList.toggle('over', n > MAXLEN); }
    function saveDraft(){ set('draft.' + TOOL, JSON.stringify({type: f.type.value, msg: ta.value, contact: f.contact.value})); }
    count();
    ta.addEventListener('input', function(){ count(); saveDraft(); });
    f.addEventListener('change', saveDraft); f.contact.addEventListener('input', saveDraft);
    ov.addEventListener('click', function(e){ if(e.target === ov || e.target.closest('[data-x]')) close(); });
    ov.addEventListener('keydown', function(e){
      if(e.key === 'Escape'){ e.stopPropagation(); close(); }
      if(e.key === 'Tab'){   // 焦點留在對話框裡
        var fs = [].slice.call(ov.querySelectorAll('button,input:not([tabindex="-1"]),textarea')).filter(function(x){ return !x.disabled && x.offsetParent !== null; });
        var a = fs[0], z = fs[fs.length - 1], cur = root.activeElement;
        if(e.shiftKey && cur === a){ e.preventDefault(); z.focus(); } else if(!e.shiftKey && cur === z){ e.preventDefault(); a.focus(); }
      }
    });
    f.addEventListener('submit', function(e){ e.preventDefault(); send(f, ov); });
    setTimeout(function(){ ta.focus(); }, 0);
    state.ov = ov;
  }

  function close(){
    if(!state.open) return;
    state.open = false;
    if(state.ov) state.ov.remove();
    state.ov = null;
    if(lastFocus && lastFocus.focus) try{ lastFocus.focus(); }catch(e){}
  }

  function showErr(ov, text, withCopy){
    var m = ov.querySelector('.msg'); m.hidden = false; m.className = 'msg err';
    m.innerHTML = esc(text) + (withCopy ? ' <button class="btn" type="button" data-copy style="padding:2px 10px;font-size:12px;margin-left:4px">📋 複製內容</button>' : '');
    var b = m.querySelector('[data-copy]');
    if(b) b.addEventListener('click', function(){
      var txt = '【' + TOOL + '】' + ov.querySelector('textarea').value;
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function(){ b.textContent = '已複製'; }, function(){ b.textContent = '複製失敗'; });
    });
  }

  function send(f, ov){
    var msg = f.msg.value.trim(), btn = f.querySelector('.go');
    if(msg.length < 2) return showErr(ov, '請先寫下想說的話。');
    if(msg.length > MAXLEN) return showErr(ov, '內容太長了，請精簡到 ' + MAXLEN + ' 字以內。');
    var q = quota(), now = Date.now();
    if(q.n >= DAILY) return showErr(ov, '今天已經送出很多則了，謝謝你！請明天再繼續。');
    if(now - q.last < COOLDOWN) return showErr(ov, '剛剛才送出一則，請等 ' + Math.ceil((COOLDOWN - (now - q.last)) / 1000) + ' 秒再送。');
    var tech = f.tech.checked;
    var p = {action: 'submit', tool: TOOL, type: f.type.value, msg: msg, contact: f.contact.value.trim().slice(0, 100),
      page: tech ? (location.origin + location.pathname).slice(0, 300) : '', ua: tech ? navigator.userAgent.slice(0, 300) : '',
      screen: tech ? (window.innerWidth + 'x' + window.innerHeight + '@' + (window.devicePixelRatio || 1)) : '', lang: tech ? (navigator.language || '') : '',
      ver: VER, cid: cid(), hp: f.website.value, t: now - state.t0};
    btn.disabled = true; btn.textContent = '送出中…';
    // 不設 Content-Type：避免觸發 CORS 預檢（Apps Script 不回應 OPTIONS）
    fetch(URL_, {method: 'POST', body: JSON.stringify(p)}).then(function(r){ return r.json(); }).then(function(d){
      if(!d || !d.ok){ btn.disabled = false; btn.textContent = '送出'; return showErr(ov, REASON[d && d.reason] || REASON.server, true); }
      q.n++; q.last = Date.now(); set('quota', JSON.stringify(q));
      if(p.contact) set('contact', p.contact); else del('contact');
      del('draft.' + TOOL);
      var box = ov.querySelector('.box');
      box.innerHTML = '<div class="done" role="status"><div class="big">📮</div><h2>收到了，謝謝你！</h2>' +
        (d.id ? '<p>回饋編號 <code>' + esc(d.id) + '</code></p>' : '') +
        '<p class="sub">' + (p.contact ? '有需要時會用你留的聯絡方式回覆。' : '沒有留聯絡方式，所以不會回覆你；之後的版本更新會一起改進。') + '</p>' +
        '<button class="btn go" type="button" data-x>關閉</button></div>';
      box.querySelector('[data-x]').focus();
    }).catch(function(){
      btn.disabled = false; btn.textContent = '送出';
      showErr(ov, '連不上回饋箱（可能是網路問題）。內容已幫你保留，可以稍後再送，或先複製下來。', true);
    });
  }

  function init(){ if(URL_) mount(); }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.MKFeedback = {open: open, close: close, tool: TOOL, version: VER, ready: function(){ return !!URL_; }, dodge: dodge};
})();

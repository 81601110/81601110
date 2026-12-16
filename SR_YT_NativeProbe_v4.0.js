// Native caption comparison. No request/response modifications, external calls or storage.
(function () {
  'use strict';
  var r = typeof $request !== 'undefined' ? $request : {};
  var s = typeof $response !== 'undefined' ? $response : null;
  function header(o,k) { var h = (o && o.headers) || {}; var keys = Object.keys(h); for(var i=0;i<keys.length;i++) if(keys[i].toLowerCase()===k) return String(h[keys[i]]); return ''; }
  function val(v) {return /^[a-zA-Z0-9_.-]{1,32}$/.test(v||'') ? v : '-';}
  function decode(v) {try{return decodeURIComponent(v.replace(/\+/g,' '));}catch(e){return '';}}
  try {
    var u=String(r.url||''); var m=/^https:\/\/((?:www\.|m\.)?youtube\.com)\/api\/timedtext(?:\?|$)/i.exec(u);
    if (!m) return $done({});
    var q={}; (u.split('?')[1]||'').split('&').forEach(function(x){var i=x.indexOf('='); if(i>0){var k=decode(x.slice(0,i)); if(/^(lang|tlang|fmt|format|kind|variant|c|cver|hl)$/.test(k))q[k]=val(decode(x.slice(i+1)));}});
    var ua=header(r,'user-agent'); var client=/com\.google\.ios\.youtube|YouTube\//i.test(ua)?'app':/Safari\//i.test(ua)?'safari':/Mozilla\//i.test(ua)?'web':'unknown';
    var msg='[YT V4] '+(s?'RES':'REQ')+' client='+client+' host='+m[1]+' lang='+(q.lang||'-')+' tlang='+(q.tlang||'-')+' fmt='+(q.format||q.fmt||'-')+' kind='+(q.kind||'-')+' variant='+(q.variant||'-')+' c='+(q.c||'-')+' cver='+(q.cver||'-')+' clientHeader='+val(header(r,'x-youtube-client-name'))+' clientVersion='+val(header(r,'x-youtube-client-version'));
    if(s){
      var status=String(s.statusCode||s.status||''); var sc=/\b([1-5][0-9]{2})\b/.exec(status);
      var b=typeof s.body==='string'?s.body:''; var t=b.trim();
      var f=!t?'empty':/^\s*[\[{]/.test(t)?'json':/<(?:timedtext|transcript)\b/i.test(t)?'xml':/^WEBVTT/.test(t)?'vtt':/<html\b|<!doctype\s+html/i.test(t)?'html':'other';
      var ct=header(s,'content-type').split(';')[0]; if(!/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(ct))ct='-';
      msg+=' status='+(sc?sc[1]:'unknown')+' body='+f+' chars='+b.length+' type='+ct;
    }
    console.log(msg);
  } catch(e) {console.log('[YT V4] probe error');}
  $done({});
})();

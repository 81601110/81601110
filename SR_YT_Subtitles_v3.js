/* Shadowrocket V3: translate original English srv3 captions; no redirect or shared metadata.
 * Sends caption text only to Google's unofficial translation endpoint. Fail open.
 */
(function () {
  'use strict';
  var done = false, timer, original = $response.body, output = Object.create(null), start = Date.now();
  function finish(body, reason) {
    if (done) return;
    done = true; if (timer) clearTimeout(timer);
    console.log('[YT V3] ' + reason);
    if (body && body !== original) {
      var h = {}, src = $response.headers || {};
      Object.keys(src).forEach(function(k){ if (!/^(content-length|content-encoding|transfer-encoding|etag|content-md5)$/i.test(k)) h[k]=src[k]; });
      $done({body:body,headers:h});
    } else $done({});
  }
  function decode(s) { return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi,function(m,x){
    if(x[0]==='#'){var n=x[1].toLowerCase()==='x'?parseInt(x.slice(2),16):parseInt(x.slice(1),10);try{return String.fromCodePoint(n);}catch(e){return m;}}
    return ({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"})[x.toLowerCase()]||m;
  }); }
  function escape(s) {return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
  function render() {
    var count=0;
    var result=original.replace(/(<p\b[^>]*>)([\s\S]*?)(<\/p>)/g,function(all,a,b,c){
      var key=plain(b); if(!Object.prototype.hasOwnProperty.call(output,key)) return all;
      count++; return a + escape(output[key]) + '&#10;' + b + c;
    });
    finish(result, 'translated cues='+count+'; ms='+ (Date.now()-start));
  }
  function plain(s) {return decode(s.replace(/<br\s*\/?\s*>/gi,' ').replace(/<[^>]+>/g,'')).replace(/\s+/g,' ').trim();}
  try {
    var url=$request.url||'';
    if(!/^https:\/\/www\.youtube\.com\/api\/timedtext\?/i.test(url) || !/[?&]lang=en(?:[-_][a-z]+)?(?:&|$)/i.test(url) || /[?&]tlang=/i.test(url)) return finish(null,'skip non-original-English');
    if(typeof original!=='string'|| !/<timedtext\b/i.test(original)|| !/<p\b/i.test(original)|| original.length>1000000) return finish(null,'unsupported/empty body');
    var seen=Object.create(null), texts=[], m, re=/<p\b[^>]*>([\s\S]*?)<\/p>/g;
    while((m=re.exec(original))!==null) {var t=plain(m[1]); if(t && t.length<=650 && !seen[t]){seen[t]=1;texts.push(t);}}
    if(!texts.length) return finish(null,'no cues');
    var groups=[], batch=[], size=0;
    texts.forEach(function(t){var n=encodeURIComponent(t).length+3; if(batch.length && (size+n>3500 || batch.length>=50)){groups.push(batch);batch=[];size=0;} batch.push(t);size+=n;});
    if(batch.length)groups.push(batch);
    // Bound latency and network use; remaining cues stay in English.
    groups=groups.slice(0,12); var next=0, active=0, complete=0;
    timer=setTimeout(render,6200);
    function pump(){
      if(done)return;
      while(active<3 && next<groups.length){launch(groups[next++]);}
      if(complete===groups.length)render();
    }
    function launch(g){
      active++;
      var query='https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=zh-CN&dt=t&q='+encodeURIComponent(g.join('\n'));
      $httpClient.get({url:query,timeout:5,headers:{'Accept':'application/json'}},function(err,res,body){
        if(done)return;
        try {
          if(err || !res || Number(res.status||res.statusCode)!==200) throw new Error('HTTP '+(res&&(res.status||res.statusCode)||'network'));
          var j=JSON.parse(body); if(!Array.isArray(j[0]))throw new Error('format');
          var translated=j[0].map(function(x){return typeof x[0]==='string'?x[0]:'';}).join('').split(/\r?\n/).map(function(x){return x.trim();});
          if(translated.length!==g.length || translated.some(function(x){return !x;}))throw new Error('cue count mismatch');
          for(var i=0;i<g.length;i++)output[g[i]]=translated[i];
        } catch(e){console.log('[YT V3] batch fallback: '+e.message);}
        active--;complete++;pump();
      });
    }
    pump();
  } catch(e){finish(null,'fallback: '+e.message);}
})();

/* V4.2: Chinese-only subtitle translation. No YouTube request rewriting.
 * Default: MyMemory anonymous API (limited). Optional: libre:https://YOUR-SERVER/translate.
 * Only English subtitle text is sent to selected service. Keep original on failure.
 */
(function () {
  'use strict';
  var start=Date.now(), original=$response.body, ended=false, timer, output=Object.create(null);
  var arg=typeof $argument==='string'?$argument.trim():'mymemory';
  var colon=arg.indexOf(':'), provider=colon<0?arg:arg.slice(0,colon), key=colon<0?'':arg.slice(colon+1);
  var email=provider==='mymemory-email'?key:'';
  var isMemory=provider==='mymemory'||provider==='mymemory-email';
  var quota=email?50000:5000;
  var store=typeof $persistentStore!=='undefined'?$persistentStore:null;
  var prefix='SR_YT_V42_'+provider+'_', now=Date.now(), ttl=7*86400000;
  var cache=Object.create(null), dirty=false;
  function log(s){console.log('[YT V4.2] '+s);}
  function read(k){try{return store?store.read(prefix+k):null;}catch(e){return null;}}
  function write(k,v){try{if(store)store.write(String(v),prefix+k);}catch(e){}}
  function loadCache(){try{var c=JSON.parse(read('cache')||'{}');Object.keys(c).forEach(function(k){var a=c[k];if(Array.isArray(a)&&typeof a[0]==='string'&&now-a[1]<ttl)cache[k]=a;});}catch(e){}}
  function saveCache(){if(!dirty)return;try{var keys=Object.keys(cache).sort(function(a,b){return cache[b][1]-cache[a][1];}), obj=Object.create(null), n=0;for(var i=0;i<keys.length&&i<500;i++){var k=keys[i], size=k.length+cache[k][0].length;if(n+size>50000)break;obj[k]=cache[k];n+=size;}write('cache',JSON.stringify(obj));}catch(e){}}
  function finish(body,why){if(ended)return;ended=true;if(timer)clearTimeout(timer);saveCache();log(why+'; ms='+(Date.now()-start));if(typeof body==='string'&&body!==original){var h={},src=$response.headers||{};Object.keys(src).forEach(function(k){if(!/^(content-length|content-encoding|transfer-encoding|etag|content-md5|digest)$/i.test(k))h[k]=src[k];});$done({body:body,headers:h});}else $done({});}
  function decode(s){return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi,function(m,x){if(x[0]==='#'){try{return String.fromCodePoint(x[1].toLowerCase()==='x'?parseInt(x.slice(2),16):parseInt(x.slice(1),10));}catch(e){return m;}}return ({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"})[x.toLowerCase()]||m;});}
  function esc(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
  function norm(s){return s.replace(/\s+/g,' ').trim();}
  function xmlText(s){return norm(decode(s.replace(/<br\s*\/?\s*>/gi,' ').replace(/<[^>]+>/g,'')));}
  function jsonText(e){return norm((e.segs||[]).map(function(s){return typeof s.utf8==='string'?s.utf8:'';}).join(''));}
  var format, doc, texts=[], seen=Object.create(null);
  function add(t){if(t&&t.length<=650&&!seen[t]){seen[t]=1;texts.push(t);}}
  function render(reason){if(ended)return;try{var count=0,result=original;if(format==='json3'){
      doc.events.forEach(function(e){if(!Array.isArray(e.segs))return;var t=jsonText(e);if(!output[t])return;count++;e.segs=[{utf8:output[t]}];});if(count)result=JSON.stringify(doc);
    }else if(format==='xml'){
      result=original.replace(/(<(p|text)\b[^>]*>)([\s\S]*?)(<\/\2>)/g,function(all,a,tag,b,c){var t=xmlText(b);if(!output[t])return all;count++;return a+esc(output[t])+c;});
    }finish(result,reason+'; format='+format+'; translated cues='+count);}catch(e){finish(null,'render fallback');}}
  function cooldown(res,seconds){var h=res&&(res.headers||{}),v='';if(h)Object.keys(h).forEach(function(k){if(k.toLowerCase()==='retry-after')v=String(h[k]);});var n=Number(v);if(v&&isFinite(n)&&n>=0)seconds=Math.max(seconds,n);else if(v){var d=Date.parse(v);if(isFinite(d))seconds=Math.max(seconds,Math.ceil((d-Date.now())/1000));}write('cooldown',Date.now()+seconds*1000);}
  function bytes(t){return encodeURIComponent(t).replace(/%[0-9A-F]{2}/gi,'x').length;}
  function request(g,cb){
    if(isMemory)return $httpClient.get({url:'https://api.mymemory.translated.net/get?q='+encodeURIComponent(g.join('\n'))+'&langpair=en%7Czh-CN'+(email?'&de='+encodeURIComponent(email):''),timeout:3},cb);
    return $httpClient.post({url:key,headers:{'Content-Type':'application/json'},body:JSON.stringify({q:g,source:'en',target:'zh',format:'text'}),timeout:4},cb);
  }
  try{
    var url=$request.url||'';
    if(!/^https:\/\/(?:www\.|m\.)?youtube\.com\/api\/timedtext(?:\?|$)/i.test(url)||!/[?&]lang=en(?:[-_][a-z]+)?(?:&|$)/i.test(url)||/[?&]tlang=/i.test(url))return finish(null,'skip non-original-English');
    if(['mymemory','mymemory-email','libre'].indexOf(provider)<0)return finish(null,'invalid provider');
    if(provider==='mymemory-email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return finish(null,'invalid email parameter');
    var sourceStatus=Number($response.statusCode||$response.status||200);
    if(sourceStatus!==200)return finish(null,'original HTTP '+sourceStatus);
    if(provider==='libre'&&!/^https:\/\/[^\s]+\/translate$/.test(key))return finish(null,'configure your HTTPS LibreTranslate endpoint');
    if(typeof original!=='string'||original.length>3000000||!original.trim())return finish(null,'unsupported/empty body');
    if(/^\s*\{/.test(original)){doc=JSON.parse(original);if(!Array.isArray(doc.events))return finish(null,'unsupported JSON');format='json3';doc.events.forEach(function(e){if(Array.isArray(e.segs))add(jsonText(e));});}
    else if(/<(?:timedtext|transcript)\b/i.test(original)){format='xml';var m,re=/<(p|text)\b[^>]*>([\s\S]*?)<\/\1>/g;while((m=re.exec(original))!==null)add(xmlText(m[2]));}
    else return finish(null,'unsupported body');
    loadCache();var missing=[];texts.forEach(function(t){if(cache[t])output[t]=cache[t][0];else missing.push(t);});
    if(!missing.length)return render('cache only');
    if(Number(read('cooldown')||0)>Date.now())return render('cooldown active');
    var groups=[],batch=[],size=0,limit=isMemory?450:6000;
    missing.forEach(function(t){var n=bytes(t);if(n>limit)return;if(batch.length&&(size+n+1>limit||batch.length>=50)){groups.push(batch);batch=[];size=0;}batch.push(t);size+=n+1;});if(batch.length)groups.push(batch);
    var day=new Date().toISOString().slice(0,10), used=0;
    if(isMemory){
      if(!store)return render('storage unavailable; no anonymous requests');
      var ledger;try{ledger=JSON.parse(read('daily')||'{}');}catch(e){ledger={};}used=ledger.day===day?Number(ledger.used):0;if(!isFinite(used)||used<0)used=quota;
      if(used>=quota)return render('daily quota');
      if(Date.now()-Number(read('last_start')||0)<15000)return render('pacing');
      write('last_start',Date.now());groups=groups.slice(0,2);
    }else groups=groups.slice(0,4);
    var i=0;timer=setTimeout(function(){render('deadline');},5500);
    function next(){if(ended)return;if(i>=groups.length)return render('complete');if(Date.now()-start>3500)return render('time budget');var g=groups[i++];
      if(isMemory){var cost=g.join('\n').length;if(used+cost>quota)return render('daily quota');used+=cost;write('daily',JSON.stringify({day:day,used:used}));}
      request(g,function(err,res,body){if(ended)return;var status=Number(res&&(res.status||res.statusCode)||0);
        if(status===429){cooldown(res,900);return render('HTTP 429; cooldown >=15min');}
        if(status===401||status===403||status===456){cooldown(res,3600);return render('HTTP '+status+'; check key/quota');}
        if(err||status!==200){cooldown(res,60);return render('HTTP '+(status||'network')+'; no retry');}
        try{var j=JSON.parse(body),a;
          if(isMemory){
            var rs=Number(j.responseStatus);if(rs!==200||j.quotaFinished){cooldown(res,rs===429||j.quotaFinished?86400:60);return render('MyMemory status '+rs+'; no retry');}
            var text=j.responseData&&j.responseData.translatedText;
            if(typeof text!=='string')return render('invalid translation');
            a=decode(text).split(/\r?\n/);
          }else a=Array.isArray(j.translatedText)?j.translatedText:[];
          if(a.length!==g.length||a.some(function(x){return typeof x!=='string'||!x.trim()||/MYMEMORY WARNING|QUOTA EXCEEDED|DAILY LIMIT/i.test(x);}))return render('cue count mismatch');
          for(var k=0;k<g.length;k++){var v=a[k].trim();if(v!==g[k]&&/[\u3400-\u9fff]/.test(v)){output[g[k]]=v;cache[g[k]]=[v,Date.now()];dirty=true;}}next();
        }catch(e){render('translation response invalid');}
      });
    }next();
  }catch(e){finish(null,'safe fallback');}
})();

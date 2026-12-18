// Shadowrocket · 抖音推荐 · 本地处理，不联网、不记录正文
(function () {
  function clean(s) {
    if (typeof s !== 'string' || s.length > 4194304) return;
    const root = JSON.parse(s);
    if (!root || !Array.isArray(root.aweme_list) ||
        (root.status_code != null && root.status_code !== 0)) return;
    const items = root.aweme_list;
    const keep = items.map(x => !(x && (x.is_ads === true || x.is_ads === 1)));
    if (keep.every(Boolean) || !keep.some(Boolean)) return;
    // Locate the top-level array and slice its elements without rounding 64-bit IDs.
    const tokens = /"(?:\\[\s\S]|[^"\\])*"|[{}\[\],:]/g;
    let depth = 0, start = -1, end = -1, key = false, colon = false, match;
    const parts = [];
    while ((match = tokens.exec(s))) {
      const t = match[0];
      if (depth === 1 && t === '"aweme_list"' && /^\s*:/.test(s.slice(tokens.lastIndex,tokens.lastIndex+64))) {
        if (start !== -1) return;
        key = true;
      } else if (key && t === ':') { key = false; colon = true; }
      else if (colon) {
        if (t !== '[' || depth !== 1) return;
        start = tokens.lastIndex; colon = false;
      }
      if (start >= 0 && end < 0 && depth === 2 && (t === ',' || t === ']')) {
        parts.push(s.slice(parts.length ? parts[parts.length-1].next : start,match.index));
        parts[parts.length-1] = {text:parts[parts.length-1],next:tokens.lastIndex};
        if (t === ']') end = match.index;
      }
      if (t === '[' || t === '{') depth++;
      if (t === ']' || t === '}') depth--;
    }
    if (end < 0 || parts.length !== items.length) return;
    const kept = parts.filter((_,i) => keep[i]).map(p => p.text);
    return s.slice(0,start)+kept.join(',')+s.slice(end);
  }
  let result = {};
  try {
    if (/^https:\/\/(?:api3-core-c\.amemv\.com|api3-normal-c\.amemv\.com|api\.amemv\.com|aweme\.snssdk\.com)\/aweme\/v[12]\/feed\/?(?:\?|$)/i.test($request.url)) {
      const body = clean($response.body);
      if (body) result = {body};
    }
  } catch (_) {}
  $done(result);
})();
// ===== 梦的引擎：分句重组（熟悉又陌生）· 无标点 · 一句一行 =====
// 语料拆成短分句；一句 = 1–3 个分句顶针衔接（尾字接首字、去重字）；
// 句与句之间用换行分隔，没有标点。
function cleanText(s) {
  const FW = { '，': ',', '。': '.', '！': '!', '？': '?', '；': ';', '：': ':', '、': ',', '“': '"', '”': '"', '‘': "'", '’': "'", '（': '(', '）': ')' };
  return String(s)
    .replace(/\s+/g, '')
    .replace(/[，。！？；：、”“‘’（）]/g, function (m) { return FW[m] || ''; });
}

// 拆出短分句：去掉章节标题/书名号/破折号/省略号，按标点断开；
// 超长的句子按"常用词边界"再切，避免整段复读。
function extractClauses(text, maxLen) {
  const M = maxLen || 12;
  const t = String(text)
    .replace(/【[^】]*】/g, '')
    .replace(/[《》]/g, '')
    .replace(/[—–-]+/g, '')
    .replace(/[·•]+/g, '')
    .replace(/…+/g, '');
  const parts = t.split(/[,.;:!?"'()]+/);
  const out = [];
  const BREAK = /[的了是在这那我你他她有也都不]/;
  for (let pi = 0; pi < parts.length; pi++) {
    const p = parts[pi];
    if (!p) continue;
    let i = 0;
    while (i < p.length) {
      let j = Math.min(i + M, p.length);
      if (p.length - i > M) {
        let cut = -1;
        const from = Math.min(i + 6, i + M - 1);
        for (let k = from; k < i + M && k < p.length; k++) {
          if (BREAK.test(p[k])) { cut = k + 1; break; }
        }
        if (cut > i) j = cut;
        else j = Math.min(i + M, p.length);
      }
      const seg = p.slice(i, j);
      if (seg.length >= 2) out.push(seg);
      i = j;
    }
  }
  return out.filter(function (seg) {
    if (/^[的了们]/.test(seg)) return false;                       // 拆句残留
    if (/^[0-9]+$/.test(seg)) return false;                        // 纯数字
    if (/^[0-9]{1,3}/.test(seg) && seg.length <= 4) return false;  // 数字开头短碎片
    if (seg.length < 4) return true;
    const set = new Set(seg);
    if (set.size / seg.length < 0.4) return false;                 // 低信息量循环字串
    if (/^着/.test(seg) && seg.length <= 4) return false;
    if (/[a-zA-Z]/.test(seg) && seg.length > 6) return false;      // 断掉的英文碎片
    return true;
  });
}

function buildChain(baseText, personalText, params) {
  const p = params || {};
  const w = p.personal || 2;
  const M = p.fragment || 12;
  const t = cleanText(baseText) + cleanText(personalText || '').repeat(w);
  return { text: t, clauses: extractClauses(t, M) };
}

// 挑一个没用过的分句（都用过了才允许复用）
function randomClause(clauses, used) {
  const fresh = [];
  for (let i = 0; i < clauses.length; i++) {
    if (!used.has(clauses[i])) fresh.push(clauses[i]);
  }
  if (fresh.length > 0) return fresh[Math.floor(Math.random() * fresh.length)];
  return clauses[Math.floor(Math.random() * clauses.length)];
}

// 找"首字=上一句尾字"的分句，接得顺；优先没用过的，避免循环
function chainClause(clauses, lastChar, used) {
  const cands = [];
  const fallback = [];
  for (let i = 0; i < clauses.length; i++) {
    const c = clauses[i];
    if (c[0] !== lastChar) continue;
    if (!used.has(c)) cands.push(c);
    else fallback.push(c);
  }
  const pool = cands.length > 0 ? cands : fallback;
  if (pool.length === 0) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

function dreamOnce(chain, len, seedText, params) {
  const p = params || {};
  const chainProb = (typeof p.chain === 'number') ? p.chain / 100 : 0.6;
  const clauseCap = p.clauses || 3;
  const clauses = chain.clauses;
  if (!clauses || clauses.length === 0) return '它还在等一点语料';
  const seed = cleanText(seedText || '');
  const seedClauses = seed ? extractClauses(seed) : [];
  const used = new Set();
  const lines = [];
  let total = 0;
  let guard = 0;
  let seedUsed = false;
  while (total < len && guard++ < 300) {
    // 一句 = 1–3 个分句，顶针衔接，去掉重复的字
    let sentence = '';
    let lastChar = null;
    const maxClauses = 1 + Math.floor(Math.random() * clauseCap);
    let k = 0;
    while (k < maxClauses || sentence.length < 5) {
      let next = null;
      if (!seedUsed && seedClauses.length > 0) { next = seedClauses[0]; seedUsed = true; }
      else if (lastChar && Math.random() < chainProb) next = chainClause(clauses, lastChar, used);
      if (!next) next = randomClause(clauses, used);
      used.add(next);
      if (lastChar && next[0] === lastChar) sentence += next.slice(1);
      else sentence += next;
      lastChar = next.slice(-1);
      k++;
      if (sentence.length >= 6) break;
    }
    if (sentence.length < 5) continue;
    lines.push(sentence);
    total += sentence.length;
  }
  return lines.join('\n');
}
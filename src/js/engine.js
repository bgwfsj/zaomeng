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
function extractClauses(text, maxLen, strange) {
  const M = maxLen || 12;
  const STR = (typeof strange === 'number') ? strange : 0.4;
  // 陌生度越高，越保留原生态的碎句；越低越干净。40 为默认基准。
  const STR_TH = 0.4 + (STR - 0.4) * 0.5;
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
    if (set.size / seg.length < STR_TH) return false;              // 低信息量循环字串
    if (/^着/.test(seg) && seg.length <= 4) return false;
    if (/[a-zA-Z]/.test(seg) && seg.length > 6) return false;      // 断掉的英文碎片
    return true;
  });
}

function buildChain(baseText, personalText, params) {
  const p = params || {};
  const w = p.personal || 2;
  const M = p.fragment || 12;
  const STR = ((typeof p.strangeness === 'number') ? p.strangeness : 40) / 100;
  const t = cleanText(baseText) + cleanText(personalText || '').repeat(w);
  return { text: t, clauses: extractClauses(t, M, STR) };
}

// 挑一个没用过的分句（都用完了才允许复用）
function randomClause(clauses, used, allowReuse) {
  const fresh = [];
  for (let i = 0; i < clauses.length; i++) {
    if (!used.has(clauses[i])) fresh.push(clauses[i]);
  }
  if (fresh.length > 0) return fresh[Math.floor(Math.random() * fresh.length)];
  return clauses[Math.floor(Math.random() * clauses.length)];
}

// 找"开头=上一块结尾"的分句，接得顺；优先没用过的，避免循环
// order: 顶针接几个字（1=只对尾字，2=对末尾两个字）
function chainClause(clauses, lastChars, used, allowReuse, order) {
  const cands = [];
  const fallback = [];
  for (let i = 0; i < clauses.length; i++) {
    const c = clauses[i];
    if (c.slice(0, order) !== lastChars) continue;
    if (!used.has(c)) cands.push(c);
    else if (allowReuse) fallback.push(c);
  }
  if (cands.length > 0) return cands[Math.floor(Math.random() * cands.length)];
  if (allowReuse && fallback.length > 0) return fallback[Math.floor(Math.random() * fallback.length)];
  return null;
}

function dreamOnce(chain, len, seedText, params) {
  const p = params || {};
  const chainProb = (typeof p.chain === 'number') ? p.chain / 100 : 0.6;
  const clauseCap = p.clauses || 3;
  const order = p.order || 1;                              // 顶针精度：接几个字
  const minWords = (typeof p.minWords === 'number') ? p.minWords : 5; // 每句最少字数
  const maxWords = Math.max((typeof p.maxWords === 'number') ? p.maxWords : 20, minWords); // 每句最多字数（软上限）
  const allowReuse = p.reuse !== 0;                        // 0=尽量不重复，1=允许复用
  const failBreak = p.chainFail === 1;                     // 1=接不上就另起一句
  const seedTimes = (typeof p.seedTimes === 'number') ? p.seedTimes : 1; // 喂的话作为开头出现几次
  const allClauses = chain.clauses;
  if (!allClauses || allClauses.length === 0) return '它还在等一点语料';
  const seed = cleanText(seedText || '');
  const strangeness = ((typeof p.strangeness === 'number') ? p.strangeness : 40) / 100;
  const seedClauses = seed ? extractClauses(seed, p.fragment || 12, strangeness) : [];
  // 带话入睡的那句只作为开头出现，不再混进普通碎片池，避免同一句被反复放大
  const seedSet = new Set(seedClauses);
  const clauses = (seedSet.size && allClauses.some(function (c) { return !seedSet.has(c); }))
    ? allClauses.filter(function (c) { return !seedSet.has(c); })
    : allClauses;
  const used = new Set();
  const lines = [];
  let total = 0;
  let guard = 0;
  let seedLeft = seedClauses.length > 0 ? seedTimes : 0;
  while (total < len && guard++ < 300) {
    // 一句 = 若干分句，顶针衔接，去掉重复的字
    let sentence = '';
    let lastTail = null;                                  // 上一块的末尾 order 个字
    const maxClauses = 1 + Math.floor(Math.random() * clauseCap);
    let k = 0;
    let usedSeed = false;
    while (k < maxClauses || sentence.length < minWords) {
      let next = null;
      const wantChain = lastTail && Math.random() < chainProb;
      if (!usedSeed && seedLeft > 0) { next = seedClauses[Math.floor(Math.random() * seedClauses.length)]; usedSeed = true; }
      else if (usedSeed) break; // 喂的话独立成行，不和后面的碎片接成一大句
      else if (wantChain) next = chainClause(clauses, lastTail, used, allowReuse, order);
      if (!next && failBreak && wantChain && sentence.length >= minWords) break; // 接不上，另起一句
      if (!next) next = randomClause(clauses, used, allowReuse);
      const addLen = (lastTail && next.length > order && next.slice(0, order) === lastTail) ? next.length - order : next.length;
      if (sentence.length > 0 && sentence.length + addLen > maxWords && sentence.length >= minWords) break; // 达到最多字数就收尾
      used.add(next);
      if (lastTail && next.length > order && next.slice(0, order) === lastTail) sentence += next.slice(order);
      else sentence += next;
      lastTail = next.slice(-order);
      k++;
    }
    if (usedSeed) seedLeft--;
    if (sentence.length < minWords) continue;
    lines.push(sentence);
    total += sentence.length;
  }
  return lines.join('\n');
}
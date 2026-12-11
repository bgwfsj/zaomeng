# -*- coding: utf-8 -*-
# 时代记忆清洗脚本 v2（去出处 + 去重 + 悬空句修补 + 标签剥离 + 目录/标题清理）
# 输入：语料/整理过程/时代记忆.原始备份.txt
# 输出：语料/整理过程/时代记忆.cleaned.txt + 时代记忆.清洗报告.txt
import io, re, sys, collections
sys.stdout.reconfigure(encoding='utf-8')

ROOT = r'F:\AI\codex\造梦\语料'
SRC = ROOT + r'\整理过程\时代记忆.原始备份.txt'
OUT = ROOT + r'\整理过程\时代记忆.cleaned.txt'
REPORT = ROOT + r'\整理过程\时代记忆.清洗报告.txt'

raw = io.open(SRC, encoding='utf-8').read()
lines = [l.strip() for l in raw.split('\n')]

def paren_repl(m):
    inner = m.group(1)
    qs = re.findall(r'["“”「」『』]([^"“”「」『』]{1,40})["“”「」『』]', inner)
    return '、'.join(qs) if qs else ''

def clean_line(s):
    if re.match(r'^【.*】$', s):
        return None
    s = re.sub(r'（([^）]*)）', paren_repl, s)
    s = re.sub(r'\(([^)]*)\)', paren_repl, s)
    s = re.sub(r'《[^》]*》', '', s)
    s = re.sub(r'^[———：,，。]+', '', s)
    m = re.match(r'^([^，。！？；：、""''（）《》]{1,12})——', s)
    if m:
        s = s[m.end():]
    if re.match(r'^([""“”]{1,2})', s) and s.count('"') + s.count('“') + s.count('”') >= 4:
        qs = re.findall(r'["“”]([^"“”]{1,40})["“”]', s)
        if qs and len(qs) >= 2:
            return '、'.join(q.strip() for q in qs if q.strip())
    for ch in ['"', '“', '”', '「', '」', '『', '』']:
        s = s.replace(ch, '')
    s = s.replace('～', '').replace('~', '')
    s = re.sub(r'——+', '', s)
    s = re.sub(r'—+', '', s)
    s = s.strip(' 　\t.,;:!?，。！？；：、')
    return s or None

drop_reasons = collections.Counter()
dropped_samples = collections.defaultdict(list)
cleaned = []
for l in lines:
    if not l.strip():
        continue
    if re.match(r'^【.*】$', l.strip()):
        drop_reasons['章节标题'] += 1
        continue
    c = clean_line(l)
    if not c:
        drop_reasons['空(纯标题/纯注释)'] += 1
        if len(dropped_samples['空(纯标题/纯注释)']) < 30:
            dropped_samples['空(纯标题/纯注释)'].append(l)
        continue
    if re.search(r'X{2,}|[Xx]次', c):
        drop_reasons['XX占位符'] += 1
        continue
    if len(c) < 2:
        drop_reasons['过短'] += 1
        continue
    cleaned.append(c)

# --- 结构性残留：文件目录 / 纯标题占位 ---
STRUCT_DROP = {
    '春晚经典节目',        # 章节标题「春晚经典节目（按年份）：」
    '名场面：经典片段',    # 引言占位
}
def is_toc(s):
    return re.match(r'^0\d\s+\S.*·.*$', s) is not None
filtered = []
for c in cleaned:
    if c in STRUCT_DROP or is_toc(c):
        drop_reasons['结构性残留(目录/标题)'] += 1
        if len(dropped_samples['结构性残留(目录/标题)']) < 10:
            dropped_samples['结构性残留(目录/标题)'].append(c)
        continue
    filtered.append(c)
cleaned = filtered

# --- 悬空句修补：书名号标题被剥离后恢复标题（去掉书名号、保留内容） ---
fix_map = {
    '周杰伦发行，他的小学时代被这首歌定义': '七里香发行，他的小学时代被这首歌定义',
    '热播，蜗居成为房奴时代的代名词': '蜗居成为房奴时代的代名词',
    '第一部电影上映': '第一部哈利·波特电影上映',
    '上映，张艺谋的大片时代': '英雄上映，张艺谋的大片时代',
    '热播，满大街都在放': '金粉世家、粉红女郎热播，满大街都在放暗香',
    '第一季，安又琪冠军': '超级女声第一季，安又琪冠军',
    '上映，星爷的如来神掌': '功夫上映，星爷的如来神掌',
    '爆红，李宇春、周笔畅、张靓颖，全民短信投票': '超级女声爆红，李宇春、周笔畅、张靓颖，全民短信投票',
    '开播': '家有儿女开播',
    '首播，动画片时代的新王者': '喜羊羊与灰太狼首播，动画片时代的新王者',
    '上映': '士兵突击、疯狂的石头上映',
    '热播': '甄嬛传、裸婚时代热播',
    '开播，高端的食材，往往只需要最朴素的烹饪方式': '舌尖上的中国开播，高端的食材，往往只需要最朴素的烹饪方式',
    '第一季，全民萌娃时代': '爸爸去哪儿第一季，全民萌娃时代',
    '上映，国漫崛起，自来水一词诞生': '大圣归来上映，国漫崛起，自来水一词诞生',
    '上映，病友群看哭全国': '我不是药神上映，病友群看哭全国',
    '上映，百亿票房，国产动画新高度': '哪吒2上映，百亿票房，国产动画新高度',
    '春节档爆红，中国科幻元年': '流浪地球春节档爆红，中国科幻元年',
    '春节档，贾玲减重100斤': '热辣滚烫春节档，贾玲减重100斤',
    '系列': '哈利·波特系列',
    '暑期档': '消失的她、孤注一掷暑期档',
    '系列：迪迦奥特曼，光！……盖亚、戴拿、泰罗、赛文': '奥特曼系列：迪迦奥特曼，光！……盖亚、戴拿、泰罗、赛文',
    '经典BGM、诺基亚时代': '俄罗斯方块经典BGM，贪吃蛇扫雷纸牌，诺基亚时代',
    '留给中国队的时间不多了解说员经典语录': '留给中国队的时间不多了',
    '五仁月饼滚出月饼界网络梗': '五仁月饼滚出月饼界',
    '啤酒饮料矿泉水，花生瓜子八宝粥火车售货员经典吆喝': '啤酒饮料矿泉水，花生瓜子八宝粥',
    '写完作业才能看电视家长口头禅': '写完作业才能看电视',
    '让一让，让一让：火车售货员': '让一让，让一让',
    '加油！加油！：运动会口号': '加油！加油！',
    '世界那么大，我想去看看：2015年辞职信梗': '世界那么大，我想去看看',
    '南方小土豆：东北旅游梗': '南方小土豆',
}
n_fix = 0
fix_samples = []
fixed = []
for c in cleaned:
    if c in fix_map:
        n_fix += 1
        fixed.append(fix_map[c])
        if len(fix_samples) < 40:
            fix_samples.append('%s  =>  %s' % (c, fix_map[c]))
    else:
        fixed.append(c)
cleaned = fixed

# --- 剥离分类标签前缀（台词：/ 梗：/ 口号：/ 主题曲：/ 口头禅：/ 广告语： 等） ---
LABEL_RE = re.compile(
    r'^(?:台词|经典台词|口号|梗|游戏梗|网络梗|国足梗|经典|名场面|主题曲|剧场版主题曲|'
    r'经典喊话|经典对话|经典环节|经典语录|经典句式|经典片段|经典节目|运动会口号|'
    r'辞职信梗|东北旅游梗|火车售货员经典吆喝|同学录留言经典句式|网吧里的经典对话|'
    r'数学老师的经典|班主任口头禅|数学老师的口头禅|语文老师的口头禅|英语老师的口头禅|'
    r'家长口头禅|iPhone广告语)：'
)
n_label = 0
label_samples = []
stripped = []
for c in cleaned:
    if LABEL_RE.match(c):
        c2 = LABEL_RE.sub('', c).strip()
        if c2:
            n_label += 1
            if len(label_samples) < 60:
                label_samples.append('%s  =>  %s' % (c, c2))
            stripped.append(c2)
        else:
            stripped.append(c)
    else:
        stripped.append(c)
cleaned = stripped

# --- 文件内去重 ---
def norm(s):
    return re.sub(r'[^0-9A-Za-z\u4e00-\u9fff]', '', s)
seen = {}
for c in cleaned:
    n = norm(c)
    if n not in seen or len(c) > len(seen[n]):
        seen[n] = c
inner_dedup = len(cleaned) - len(seen)
normed = [(norm(c), c) for c in seen.values()]

# --- 与基础语料交叉去重 ---
base_files = ['电影台词.txt','歌词.txt','教材与老师.txt','流行作家.txt','书籍摘录.txt','古典诗词.txt']
base_lines = []
for fn in base_files:
    tt = io.open(ROOT + r'\基础\\' + fn, encoding='utf-8').read()
    base_lines.extend([re.sub(r'[^0-9A-Za-z\u4e00-\u9fff]','',b) for b in tt.split('\n') if b.strip()])
base_set = set(b for b in base_lines if len(b) >= 2)

keep = []
cross_drop = 0
cross_samples = []
for n, c in normed:
    dup = False
    if n in base_set:
        dup = True
    else:
        for b in base_lines:
            if abs(len(n)-len(b)) > max(6, 0.5*max(len(n),len(b))):
                continue
            if len(n) >= 6 and n in b:
                dup = True; break
            if len(b) >= 10 and b in n and len(b) >= 0.6*len(n):
                dup = True; break
    if dup:
        cross_drop += 1
        if len(cross_samples) < 60:
            cross_samples.append(c)
    else:
        keep.append(c)

out_text = '\n'.join(keep) + '\n'
io.open(OUT, 'w', encoding='utf-8').write(out_text)
chars = sum(len(x) for x in keep)
print('清洗后(去重前):', len(cleaned))
print('文件内去重:', inner_dedup)
print('交叉去重:', cross_drop)
print('最终行数:', len(keep), '| 字符数:', chars)
print('悬空句修补:', n_fix, '| 标签剥离:', n_label)

rpt = []
rpt.append('时代记忆 清洗报告（v2 最终版）')
rpt.append('原文件行数(非空): %d' % sum(1 for l in lines if l))
rpt.append('清洗后行数: %d' % len(cleaned))
rpt.append('文件内去重: %d' % inner_dedup)
rpt.append('与基础语料交叉去重: %d' % cross_drop)
rpt.append('最终行数: %d | 字符数: %d' % (len(keep), chars))
rpt.append('')
rpt.append('--- 丢弃原因 ---')
for k, v in drop_reasons.most_common():
    rpt.append('%s: %d' % (k, v))
rpt.append('')
rpt.append('--- 悬空句修补(%d) ---' % n_fix)
for s in fix_samples[:40]:
    rpt.append('  ' + s)
rpt.append('')
rpt.append('--- 标签剥离样例(前40) ---')
for s in label_samples[:40]:
    rpt.append('  ' + s)
rpt.append('')
rpt.append('--- 空行样例(纯标题/纯注释被丢弃) ---')
for s in dropped_samples.get('空(纯标题/纯注释)', [])[:25]:
    rpt.append('  ' + s)
rpt.append('')
rpt.append('--- 交叉去重样例(前40) ---')
for s in cross_samples[:40]:
    rpt.append('  ' + s)
io.open(REPORT, 'w', encoding='utf-8').write('\n'.join(rpt))
print('report done')


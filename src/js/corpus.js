// ===== 语料数据（由构建脚本注入）=====
// 基础语料：共享、固定，按门类分组（语料/基础/*.txt，键 = 文件名）
const BASE_CORPUS_MAP = __BASE_CORPUS_MAP__;
// 个人语料：默认做梦人「我」起始为空，文字经「喂它 / 导入长文」进入（仅存本地，不入库）
const PERSONAL_SEED_TEXT = "__PERSONAL_SEED__";
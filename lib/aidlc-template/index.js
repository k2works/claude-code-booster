'use strict';

// AI-DLC（aidlc-workflows）のテンプレートリポジトリを生成する道具。
// booster から切り離して単独のパッケージにできるよう、Node.js の標準モジュールだけを使い、
// booster の資産の場所は知らない。何を入れるかは呼び出し側が渡す「中身」（mapping.json）が決める。

const fs = require('fs');
const path = require('path');

// AI-DLC がエージェント別の知識フォルダとして読む名前。
// 一文字でも違うと AI-DLC はエラーを出さずに読み飛ばすため、ここで弾く。
const KNOWLEDGE_DIRS = [
  'aidlc-shared',
  'aidlc-product-agent',
  'aidlc-design-agent',
  'aidlc-delivery-agent',
  'aidlc-architect-agent',
  'aidlc-aws-platform-agent',
  'aidlc-compliance-agent',
  'aidlc-devsecops-agent',
  'aidlc-developer-agent',
  'aidlc-quality-agent',
  'aidlc-pipeline-deploy-agent',
  'aidlc-operations-agent',
  'aidlc-product-lead-agent',
  'aidlc-architecture-reviewer-agent',
  'aidlc-composer-agent',
];

const MEMORY_FILES = ['team.md', 'project.md'];
const MANIFEST = '.aidlc-template.json';

class TemplateError extends Error {}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch (err) {
    throw new TemplateError(`mapping を読めません: ${file} (${err.message})`);
  }
}

// YAML frontmatter から title と description だけを取り出す。依存を増やさないため簡易に読む。
function readFrontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  const out = {};
  if (!m) return out;
  for (const key of ['title', 'description']) {
    const line = new RegExp(`^${key}:\\s*(.+)$`, 'm').exec(m[1]);
    if (line) out[key] = line[1].trim().replace(/^["']|["']$/g, '');
  }
  return out;
}

function firstHeading(text) {
  const m = /^#\s+(.+)$/m.exec(text);
  return m ? m[1].trim() : '';
}

function isNonEmptyDir(dir) {
  return fs.existsSync(dir) && fs.readdirSync(dir).length > 0;
}

function writeFile(file, content, written, outDir) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  written.push(path.relative(outDir, file).split(path.sep).join('/'));
}

/**
 * mapping.json を検証し、絶対パスに解決した計画を返す。ファイルは書かない。
 * @param {string} contentDir mapping.json を含む「中身」のディレクトリ
 */
function loadPlan(contentDir) {
  const mappingFile = path.join(contentDir, 'mapping.json');
  const mapping = readJson(mappingFile);
  const errors = [];

  if (!mapping.name) errors.push('name がありません');
  const sourceRoot = path.resolve(contentDir, mapping.sourceRoot || '.');
  const documents = Array.isArray(mapping.documents) ? mapping.documents : [];
  if (documents.length === 0) errors.push('documents が空です');

  for (const doc of documents) {
    if (!doc.file) {
      errors.push('file のない documents の項目があります');
      continue;
    }
    if (!fs.existsSync(path.join(sourceRoot, doc.file))) {
      errors.push(`ガイドが見つかりません: ${doc.file}`);
    }
    const agents = Array.isArray(doc.agents) ? doc.agents : [];
    if (agents.length === 0) errors.push(`振り分け先がありません: ${doc.file}`);
    for (const agent of agents) {
      if (!KNOWLEDGE_DIRS.includes(agent)) {
        errors.push(`知らない振り分け先です: ${agent}（${doc.file}）。AI-DLC は名前が完全一致しないフォルダを読み飛ばします`);
      }
    }
  }

  const rules = mapping.rules || {};
  for (const [name, rel] of Object.entries(rules)) {
    if (!MEMORY_FILES.includes(name)) errors.push(`rules に置けるのは ${MEMORY_FILES.join('・')} だけです: ${name}`);
    if (!fs.existsSync(path.resolve(contentDir, rel))) errors.push(`ルールのファイルが見つかりません: ${rel}`);
  }
  if (mapping.readme && !fs.existsSync(path.resolve(contentDir, mapping.readme))) {
    errors.push(`README の雛形が見つかりません: ${mapping.readme}`);
  }

  if (errors.length > 0) throw new TemplateError(`mapping.json に問題があります:\n- ${errors.join('\n- ')}`);
  return { mapping, contentDir, sourceRoot, documents, rules };
}

function renderIndex(agent, docs, docPrefix) {
  const lines = [
    `# 参照ガイド（${agent}）`,
    '',
    'このステーションで判断に迷ったら、下のガイドの該当章を読んでから決める。',
    'ガイドは全文をこのファイルに載せず、場所と要旨だけを示す。全文は `knowledge/documents/` にある。',
    '',
  ];
  for (const d of docs) {
    lines.push(`## ${d.title}`, '', `- 場所: \`${docPrefix}/${d.file}\``);
    if (d.note) lines.push(`- 使いどころ: ${d.note}`);
    if (d.description) lines.push(`- 要旨: ${d.description}`);
    lines.push('');
  }
  return lines.join('\n');
}

/**
 * テンプレートリポジトリを outDir に生成する。
 * @param {object} opts
 * @param {string} opts.contentDir 中身（mapping.json）のディレクトリ
 * @param {string} opts.outDir 出力先
 * @param {string} [opts.space='default'] AI-DLC のスペース名
 * @param {boolean} [opts.force=false] 空でない出力先にも書く
 * @returns {{ outDir: string, files: string[] }}
 */
function generateTemplate({ contentDir, outDir, space = 'default', force = false }) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(space)) throw new TemplateError(`スペース名は英小文字・数字・ハイフンで指定してください: ${space}`);
  const plan = loadPlan(contentDir);
  if (isNonEmptyDir(outDir) && !force) {
    throw new TemplateError(`出力先が空ではありません: ${outDir}（上書きしてよければ --force を付けてください）`);
  }

  const written = [];
  const spaceDir = path.join(outDir, 'aidlc', 'spaces', space);
  const docsRel = `documents/${plan.mapping.name}`;
  const docPrefix = `aidlc/spaces/${space}/knowledge/${docsRel}`;
  const byAgent = new Map();

  for (const doc of plan.documents) {
    const text = fs.readFileSync(path.join(plan.sourceRoot, doc.file), 'utf-8');
    const fm = readFrontmatter(text);
    const entry = {
      file: doc.file,
      title: fm.title || firstHeading(text) || doc.file,
      description: fm.description || '',
      note: doc.note || '',
    };
    writeFile(path.join(spaceDir, 'knowledge', docsRel, doc.file), text, written, outDir);
    for (const agent of doc.agents) {
      if (!byAgent.has(agent)) byAgent.set(agent, []);
      byAgent.get(agent).push(entry);
    }
  }

  const indexName = `${plan.mapping.name}-guides.md`;
  for (const agent of KNOWLEDGE_DIRS.filter((a) => byAgent.has(a))) {
    writeFile(path.join(spaceDir, 'knowledge', agent, indexName), renderIndex(agent, byAgent.get(agent), docPrefix), written, outDir);
  }

  for (const [name, rel] of Object.entries(plan.rules)) {
    writeFile(path.join(spaceDir, 'memory', name), fs.readFileSync(path.resolve(contentDir, rel), 'utf-8'), written, outDir);
  }

  if (plan.mapping.readme) {
    const agentsList = KNOWLEDGE_DIRS.filter((a) => byAgent.has(a))
      .map((a) => `- \`${a}\`: ${byAgent.get(a).map((d) => d.title).join('、')}`)
      .join('\n');
    const readme = fs.readFileSync(path.resolve(contentDir, plan.mapping.readme), 'utf-8')
      .replace(/\{\{name\}\}/g, plan.mapping.name)
      .replace(/\{\{space\}\}/g, space)
      .replace(/\{\{agents\}\}/g, agentsList);
    writeFile(path.join(outDir, 'README.md'), readme, written, outDir);
  }

  const manifest = {
    generator: 'aidlc-template',
    content: plan.mapping.name,
    space,
    agents: Object.fromEntries([...byAgent].map(([a, docs]) => [a, docs.map((d) => d.file)])),
    files: [...written].sort(),
  };
  writeFile(path.join(outDir, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`, written, outDir);

  return { outDir, files: written };
}

module.exports = { generateTemplate, loadPlan, TemplateError, KNOWLEDGE_DIRS, MANIFEST };

#!/usr/bin/env node

const path = require('path');
const fs = require('fs-extra');
const { execFileSync } = require('child_process');

const BIN = path.join(__dirname, '..', 'bin', 'claude-code-booster');
const TEMPLATE_DIR = path.join(__dirname, '..', 'lib', 'assets');

let tmpDir;
let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  PASS: ${message}`);
    passed++;
  } else {
    console.error(`  FAIL: ${message}`);
    failed++;
  }
}

const PROJECT_ROOT = path.join(__dirname, '..');

async function setup() {
  tmpDir = path.join(PROJECT_ROOT, 'dist');
  await fs.emptyDir(tmpDir);
}

async function teardown() {
  // temp ディレクトリは結果確認用に残す
}

function run(args = []) {
  execFileSync(process.execPath, [BIN, ...args], {
    env: { ...process.env, INIT_CWD: tmpDir },
    stdio: 'pipe',
  });
}

// --- テストケース ---

async function testInitialSetup() {
  console.log('\n[Test] Initial setup (no options)');
  await fs.emptyDir(tmpDir);
  run();

  assert(await fs.pathExists(path.join(tmpDir, '.claude')), '.claude が作成される');
  assert(await fs.pathExists(path.join(tmpDir, '.claude', 'skills')), '.claude/skills が作成される');
  assert(await fs.pathExists(path.join(tmpDir, 'docs')), 'docs が作成される');
  assert(await fs.pathExists(path.join(tmpDir, '.agents', 'skills')), '.agents/skills が作成される');
  assert(await fs.pathExists(path.join(tmpDir, 'AGENTS.md')), 'AGENTS.md がコピーされる');
  assert(await fs.pathExists(path.join(tmpDir, 'CLAUDE.md')), 'CLAUDE.md がコピーされる');

  // skills の中身が一致するか確認
  const claudeSkills = await fs.readdir(path.join(tmpDir, '.claude', 'skills'));
  const agentsSkills = await fs.readdir(path.join(tmpDir, '.agents', 'skills'));
  assert(claudeSkills.length > 0, '.claude/skills にファイルが存在する');
  assert(
    JSON.stringify(claudeSkills.sort()) === JSON.stringify(agentsSkills.sort()),
    '.agents/skills の内容が .claude/skills と一致する',
  );

  // テンプレート側の生成物（node_modules・.agents）は持ち込まない
  if (await fs.pathExists(path.join(TEMPLATE_DIR, 'node_modules'))) {
    assert(
      !(await fs.pathExists(path.join(tmpDir, 'node_modules'))),
      'テンプレートの node_modules はコピーされない',
    );
  }
  const agentsEntries = await fs.readdir(path.join(tmpDir, '.agents'));
  assert(
    JSON.stringify(agentsEntries) === JSON.stringify(['skills']),
    '.agents 直下は skills のみ（テンプレートの .agents は持ち込まない）',
  );
}

async function testUpdateOption() {
  console.log('\n[Test] --update option');
  await fs.emptyDir(tmpDir);

  // 初回セットアップ
  run();

  // .claude/skills 配下の既存ファイルを変更して --update で上書きされるか確認
  const skillDirs = await fs.readdir(path.join(tmpDir, '.claude', 'skills'));
  if (skillDirs.length > 0) {
    const markerFile = path.join(tmpDir, '.claude', 'skills', skillDirs[0], 'SKILL.md');
    if (await fs.pathExists(markerFile)) {
      await fs.writeFile(markerFile, 'MODIFIED');
    }
  }

  // AGENTS.md と CLAUDE.md を変更して --update で上書きされるか確認
  await fs.writeFile(path.join(tmpDir, 'AGENTS.md'), 'MODIFIED');
  await fs.writeFile(path.join(tmpDir, 'CLAUDE.md'), 'MODIFIED');

  run(['--update']);

  // .claude/skills が上書きされていることを確認
  if (skillDirs.length > 0) {
    const markerFile = path.join(tmpDir, '.claude', 'skills', skillDirs[0], 'SKILL.md');
    if (await fs.pathExists(markerFile)) {
      const content = await fs.readFile(markerFile, 'utf-8');
      assert(content !== 'MODIFIED', '--update で .claude/skills が上書きされる');
    }
  }

  // --update でも .agents/skills が更新される
  assert(await fs.pathExists(path.join(tmpDir, '.agents', 'skills')), '--update で .agents/skills が存在する');

  const claudeSkills = await fs.readdir(path.join(tmpDir, '.claude', 'skills'));
  const agentsSkills = await fs.readdir(path.join(tmpDir, '.agents', 'skills'));
  assert(
    JSON.stringify(claudeSkills.sort()) === JSON.stringify(agentsSkills.sort()),
    '--update で .agents/skills の内容が .claude/skills と一致する',
  );

  // AGENTS.md と CLAUDE.md が上書きされていることを確認
  const agentsMdContent = await fs.readFile(path.join(tmpDir, 'AGENTS.md'), 'utf-8');
  assert(agentsMdContent !== 'MODIFIED', '--update で AGENTS.md が上書きされる');

  const claudeMdContent = await fs.readFile(path.join(tmpDir, 'CLAUDE.md'), 'utf-8');
  assert(claudeMdContent !== 'MODIFIED', '--update で CLAUDE.md が上書きされる');
}

async function testProjectFileSurvivesUpdate() {
  console.log('\n[Test] PROJECT.md は --update で残る');
  await fs.emptyDir(tmpDir);
  run();

  const skillDirs = await fs.readdir(path.join(tmpDir, '.claude', 'skills'));
  if (skillDirs.length === 0) {
    assert(false, 'スキルが 1 つ以上ある（前提）');
    return;
  }

  // プロジェクト固有の補足。テンプレート側には存在しないファイル。
  const skillDir = path.join(tmpDir, '.claude', 'skills', skillDirs[0]);
  const projectFile = path.join(skillDir, 'PROJECT.md');
  await fs.writeFile(projectFile, 'PROJECT LOCAL');
  // 同じディレクトリの SKILL.md は上書きされる側
  await fs.writeFile(path.join(skillDir, 'SKILL.md'), 'MODIFIED');

  run(['--update']);

  assert(await fs.pathExists(projectFile), 'PROJECT.md が削除されない');
  if (await fs.pathExists(projectFile)) {
    const content = await fs.readFile(projectFile, 'utf-8');
    assert(content === 'PROJECT LOCAL', 'PROJECT.md の内容が保たれる');
  }

  const skillContent = await fs.readFile(path.join(skillDir, 'SKILL.md'), 'utf-8');
  assert(skillContent !== 'MODIFIED', '同じディレクトリの SKILL.md は上書きされる');
}

async function testAidlcTemplate() {
  console.log('\n[Test] --aidlc-template で AI-DLC のテンプレートを生成する');
  await fs.emptyDir(tmpDir);
  run(['--aidlc-template', 'tpl']);

  const out = path.join(tmpDir, 'tpl');
  const space = path.join(out, 'aidlc', 'spaces', 'default');
  assert(!(await fs.pathExists(path.join(tmpDir, '.claude'))), 'アセットのコピーは行わない');
  assert(await fs.pathExists(path.join(out, 'README.md')), 'README.md が生成される');
  assert(await fs.pathExists(path.join(space, 'memory', 'team.md')), 'memory/team.md が生成される');
  assert(await fs.pathExists(path.join(space, 'memory', 'project.md')), 'memory/project.md が生成される');

  const manifest = await fs.readJson(path.join(out, '.aidlc-template.json'));
  const mapping = await fs.readJson(path.join(PROJECT_ROOT, 'lib', 'aidlc-content', 'booster', 'mapping.json'));
  for (const doc of mapping.documents) {
    assert(
      await fs.pathExists(path.join(space, 'knowledge', 'documents', 'booster', doc.file)),
      `ガイド原本がコピーされる: ${doc.file}`,
    );
  }
  for (const agent of Object.keys(manifest.agents)) {
    assert(
      await fs.pathExists(path.join(space, 'knowledge', agent, 'booster-guides.md')),
      `参照ガイドの索引が生成される: ${agent}`,
    );
  }
  const index = await fs.readFile(path.join(space, 'knowledge', 'aidlc-architect-agent', 'booster-guides.md'), 'utf-8');
  assert(index.includes('documents/booster/アーキテクチャ設計ガイド.md'), 'architect の索引がアーキテクチャ設計ガイドを指す');

  const team = await fs.readFile(path.join(space, 'memory', 'team.md'), 'utf-8');
  assert(team.includes('Unit の依存 DAG（2.7）を直す'), 'team.md に Bolt の規律がある');
  assert(/^- \*\*Methodology\*\*: tdd$/m.test(team) && /^- \*\*Ordering\*\*: /m.test(team), 'team.md の Testing Posture に Methodology / Ordering がある');

  const readme = await fs.readFile(path.join(out, 'README.md'), 'utf-8');
  assert(!/\{\{\w+\}\}/.test(readme), 'README に未置換のプレースホルダが残らない');
}

async function testAidlcTemplateOptions() {
  console.log('\n[Test] --aidlc-template のスペース名と上書き確認');
  await fs.emptyDir(tmpDir);
  run(['--aidlc-template', 'tpl', '--space', 'team-a']);
  assert(
    await fs.pathExists(path.join(tmpDir, 'tpl', 'aidlc', 'spaces', 'team-a', 'memory', 'team.md')),
    '--space で指定したスペースに生成される',
  );

  let refused = false;
  try {
    run(['--aidlc-template', 'tpl']);
  } catch (err) {
    refused = err.status === 1;
  }
  assert(refused, '空でない出力先には --force なしで書かない');

  run(['--aidlc-template', 'tpl', '--force']);
  assert(
    await fs.pathExists(path.join(tmpDir, 'tpl', 'aidlc', 'spaces', 'default', 'memory', 'team.md')),
    '--force で空でない出力先に生成できる',
  );
}

async function testAidlcTemplateRejectsUnknownAgent() {
  console.log('\n[Test] 知らない振り分け先は生成前に弾く');
  const { generateTemplate, TemplateError } = require('../lib/aidlc-template');
  const content = path.join(tmpDir, 'content');
  await fs.emptyDir(content);
  await fs.writeFile(path.join(content, 'guide.md'), '# ガイド');
  await fs.writeJson(path.join(content, 'mapping.json'), {
    name: 'sample',
    documents: [{ file: 'guide.md', agents: ['architect'] }],
  });

  let error;
  try {
    generateTemplate({ contentDir: content, outDir: path.join(tmpDir, 'out') });
  } catch (err) {
    error = err;
  }
  assert(error instanceof TemplateError && error.message.includes('architect'), 'フォルダ名が一致しない振り分け先を報告する');
  assert(!(await fs.pathExists(path.join(tmpDir, 'out'))), '検査に失敗したら何も書かない');
}

async function testReleaseTasksLoad() {
  console.log('\n[Test] release.js は deploy:prd の有無にかかわらず読み込める');
  const { Gulp } = require('gulp');
  const { pathToFileURL } = require('url');
  const releaseScript = path.join(TEMPLATE_DIR, 'ops', 'scripts', 'release.js');
  const { default: releaseTasks } = await import(pathToFileURL(releaseScript).href);

  // 展開直後のプロジェクトにはデプロイ用スクリプトが無い
  const withoutDeploy = new Gulp();
  let error;
  try {
    releaseTasks(withoutDeploy);
  } catch (err) {
    error = err;
  }
  assert(!error, `deploy:prd が未定義でも読み込みに失敗しない${error ? `: ${error.message}` : ''}`);
  assert(Boolean(withoutDeploy.task('release:patch')), 'deploy:prd が未定義でも release:patch は登録される');
  assert(!withoutDeploy.task('release:deploy:patch'), 'deploy:prd が未定義なら release:deploy:patch は登録されない');

  const withDeploy = new Gulp();
  withDeploy.task('deploy:prd', (done) => done());
  releaseTasks(withDeploy);
  for (const type of ['patch', 'minor', 'major']) {
    assert(Boolean(withDeploy.task(`release:deploy:${type}`)), `deploy:prd があれば release:deploy:${type} が登録される`);
  }
}

// --- 実行 ---

(async () => {
  try {
    await setup();
    await testInitialSetup();
    await testUpdateOption();
    await testProjectFileSurvivesUpdate();
    await testAidlcTemplate();
    await testAidlcTemplateOptions();
    await testAidlcTemplateRejectsUnknownAgent();
    await testReleaseTasksLoad();
  } catch (err) {
    console.error('\nUnexpected error:', err);
    failed++;
  } finally {
    await teardown();
  }

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  process.exitCode = failed > 0 ? 1 : 0;
})();

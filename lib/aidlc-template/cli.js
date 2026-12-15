#!/usr/bin/env node
'use strict';

// 単独で使うときの入口: node cli.js --content <dir> --out <dir> [--space <name>] [--force]
const path = require('path');
const { generateTemplate, TemplateError } = require('./index');

function parse(argv) {
  const opts = { force: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--force') opts.force = true;
    else if (['--content', '--out', '--space'].includes(a)) opts[a.slice(2)] = argv[++i];
    else throw new TemplateError(`知らない引数です: ${a}`);
  }
  if (!opts.content || !opts.out) throw new TemplateError('--content と --out を指定してください');
  return opts;
}

try {
  const opts = parse(process.argv.slice(2));
  const result = generateTemplate({
    contentDir: path.resolve(opts.content),
    outDir: path.resolve(opts.out),
    space: opts.space,
    force: opts.force,
  });
  console.log(`[aidlc-template] ${result.files.length} 個のファイルを ${result.outDir} に生成しました`);
} catch (err) {
  console.error(`[aidlc-template] ${err instanceof TemplateError ? err.message : err.stack}`);
  process.exitCode = 1;
}

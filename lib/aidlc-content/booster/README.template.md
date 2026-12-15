# AI-DLC テンプレート（{{name}}）

AI-DLC（[aidlc-workflows](https://github.com/awslabs/aidlc-workflows)）を使うプロジェクトの出発点です。
エージェントが読む知識とチームのルールを、{{name}} のガイドから用意してあります。

## 中身

```
aidlc/spaces/{{space}}/
├── memory/
│   ├── team.md        チームのルール（守られなければ差し戻すもの）
│   └── project.md     プロジェクトごとのルール（空）
└── knowledge/
    ├── documents/{{name}}/   ガイドの原本
    ├── aidlc-shared/          全エージェントが読む参照ガイドの索引
    └── aidlc-*-agent/         エージェント別の参照ガイドの索引
```

エージェント別の振り分け:

{{agents}}

## 使い方

1. GitHub でこのリポジトリを「Template repository」に設定します（Settings → General）。
   コマンドなら `gh api -X PATCH repos/<owner>/<repo> -F is_template=true`。
2. 新しいプロジェクトは「Use this template」から作るか、既存のプロジェクトに `aidlc/` をコピーします。
3. そのプロジェクトに AI-DLC を入れ、`/aidlc` を一度動かします。AI-DLC の更新（`aidlc config`）はスペースのルールファイルを残します。
4. ガイドの原本を AI-DLC の文書カタログに登録するには `/aidlc knowledge sync` を実行します。
5. `memory/project.md` にプロジェクト固有の決まりを書き足します。

## 知識を育てる

索引だけでは、エージェントはガイドを必要なときに読みに行くだけです。よく使う判断は、
`knowledge/<エージェント名>/` に 1 テーマ 1 ファイルの短い要約として書き足すと確実に効きます。
booster の `generating-aidlc-template` スキルがこの作業を手伝います。

効いているかは、承認ゲートで「このステージで使っているチームの知識は何？」と聞くと確かめられます。

## 更新

テンプレートを直したら、各プロジェクトへはプルリクエストで反映します。
エージェントの定義（`.claude/agents/aidlc-*`）や AI-DLC 同梱の知識（`.claude/knowledge/`）は編集しないでください。AI-DLC の更新と衝突します。

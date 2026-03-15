# 状況確認 (Status Check)

プロジェクトの実装状況を確認し、`docs/sentinel-curator-dao/STATUS.md` と `docs/sentinel-curator-dao/PROGRESS.md` を現状に合わせて更新してください。

## 手順

1. **コードベースを確認する**
   - **バックエンド** (`backend/`): package.json, src/index.ts。Express や API ルートの有無、.env.example
   - **フロントエンド** (`search-ui/`): package.json, app/layout.tsx, app/page.tsx。検索・提案・投票へのナビや専用ページの有無
   - **データベース**: `compose.yaml` の postgres。`search-ui/prisma/schema.prisma` と `search-ui/prisma/migrations/` の有無・内容
   - **スマートコントラクト** (`contract/`): foundry.toml, src/*.sol。Sentinel Curator 用コントラクト（submitProposal, recordVote 等）の有無、Sepolia/anvil の設定
   - **ルート**: README.md, .gitignore

2. **タスク定義と照合する**
   - `.kiro/specs/sentinel-curator-dao/tasks.md` の Phase 1〜10 と照らし、どの項目が完了・未完了かを判定する。
   - Phase 1: 1.1〜1.5 の各サブタスク
   - Phase 2: 2.1〜2.4（proposals, votes, whitelist/blacklist, rewards のスキーマ・マイグレーション）
   - Phase 3 以降: API・コントラクト・フロント・統合・テスト・デプロイの有無

3. **STATUS.md を更新する**
   - ファイル: `docs/sentinel-curator-dao/STATUS.md`
   - 「最終確認」の日付を今日に更新する。
   - サマリー表（Phase 1/2/3 以降の状態）を実態に合わせる。
   - Phase 1 のタスク別表（1.1〜1.5）の状態・備考を更新する。
   - Phase 2 のテーブル別の状態・備考を更新する。
   - 「次のアクション案」を、現状に即した内容に修正する。

4. **PROGRESS.md を更新する**
   - ファイル: `docs/sentinel-curator-dao/PROGRESS.md`
   - サマリー表の「状態」「進捗」列を、STATUS.md の判定に合わせて更新する。
   - Phase 1 と Phase 2 のチェックリスト（`[ ]` / `[x]`）を実態に合わせる。
   - 必要なら各 Phase の備考を短く追記する。

5. **ユーザーに報告する**
   - 確認結果を 2〜3 文で要約する。
   - 更新したファイル（STATUS.md, PROGRESS.md）と、次に進めるべき Phase またはタスクを明示する。

## 注意

- 実装の有無は、ファイル・ディレクトリの存在と中身（API ルート、コントラクトの関数名、Prisma モデル・マイグレーション）で判断する。
- 推測でチェックを付けない。不明な点は「要確認」などと STATUS に記載する。
- 応答は日本語で行う。

# Phase 3: バックエンド API 実装（詳細タスク）前半

design.md の「コンポーネントとインターフェース」および requirements.md の要件2・3・4 に基づく API 実装です。本ファイルは 3.1〜3.4（提案管理・プロファイリング・投票・コンセンサス）を扱います。

---

## 3.1 提案管理 API

### 3.1.1 POST /api/proposals - 提案作成

- **目的**: ユーザーがURLをステーキング付きで提案する（要件2: URL提案提出メカニズム）。
- **参照**: design.md「提案管理コンポーネント」の POST /api/proposals。
- **実施内容**:
  - リクエストボディ: `{ "url": "https://example.com", "staking_amount": "1000000000000000000" }`。オプションで submitter_address または署名から取得。
  - バリデーション: URL 形式、staking_amount が数値かつ最小額以上（3.1.4 と連携）。
  - 最小ステーキング未満の場合は 400 とエラーコード `INSUFFICIENT_STAKING`（design.md エラーハンドリング）。
  - 処理: 一意の proposal_id（UUID およびオンチェーン用 bytes32 の元）を生成。submitted_at を記録。status を `awaiting_profiling` に設定。DB に保存。オンチェーン記録は Phase 6 で統合。
  - レスポンス: `{ proposal_id, url, status, submitted_at }`（design.md のレスポンス形式）。
- **受け入れ基準（要件2）**: 一意の識別子割り当て、提出タイムスタンプ記録、「プロファイリング待機中」への遷移、不足時は拒否とエラーメッセージ。

### 3.1.2 GET /api/proposals/{id} - 提案取得

- **目的**: 提案の詳細とプロファイリングレポート・投票ラウンド情報を返す（要件7: キュレーターがレビューするため）。
- **参照**: design.md の GET /api/proposals/{proposal_id} レスポンス例。
- **実施内容**:
  - パスパラメータ: proposal_id（UUID または blockchain_id）。
  - 提案が存在しない場合は 404。
  - レスポンスに含める: proposal_id, url, status, submitter_address, staking_amount, submitted_at, finalized_at, classification。status が voting_active 以降なら profiling_report（risk_score, ssl_valid, domain_age_days 等）、voting_round（start_time, end_time）。votes は別エンドポイント（3.3.2）でも可。
- **受け入れ基準（要件7）**: プロファイリングレポート・リスクスコアを提示。

### 3.1.3 GET /api/proposals - 提案一覧取得

- **目的**: 投票インターフェース用にアクティブな提案一覧を返す（要件7: すべてのアクティブな提案を表示）。
- **実施内容**:
  - クエリ: `status`（例: awaiting_profiling, voting_active）、`page`, `limit`（ページネーション）。
  - デフォルトで voting_active を優先表示するなど、フロントの都合に合わせる。
  - 各要素は簡易版（id, url, status, submitted_at, risk_score 程度）。詳細は GET /api/proposals/{id} に任せる。
- **完了条件**: 一覧が取得でき、フロントで「プロファイリングレポート付きのすべてのアクティブな提案」を表示できる。

### 3.1.4 ステーキング検証ロジック

- **目的**: 最小ステーキング額を下回る提案を拒否する（要件2・8、正確性プロパティ2）。
- **実施内容**:
  - 定数または設定で MIN_STAKING_AMOUNT（wei 単位）を定義。
  - POST /api/proposals 受付時に `staking_amount >= MIN_STAKING_AMOUNT` を検証。未満なら 400 と `INSUFFICIENT_STAKING`、details に required / provided を返す（design.md エラーレスポンス例）。
  - トークンはオンチェーンでロックするため、バックエンドは「額の検証」のみ。実際の転送・ロックは Phase 6 でコントラクトと連携。
- **正確性プロパティ2**: 任意の最小要件以下のステーキング額での提出について、提案システムは拒否しエラーを返す。

### 3.1.5 提案状態遷移ロジック

- **目的**: 提案のライフサイクルを一貫して管理する（design.md ステートマシン）。
- **実施内容**:
  - 状態: `awaiting_profiling` → `voting_active` → `consensus_reached` → `finalized`。別途 `inconclusive`（定足数未達等）。
  - 遷移条件: プロファイリング完了時に awaiting_profiling → voting_active。投票ラウンド終了・コンセンサス計算後に voting_active → consensus_reached または inconclusive。分類確定・リスト更新後に consensus_reached → finalized。
  - 不正な遷移（例: finalized から voting_active へ）は拒否。状態は DB の proposals.status で保持し、更新時に前状態をチェック。
- **完了条件**: 各 Phase（プロファイリング、投票、報酬）の実装からこのロジックを呼び出し、一貫した遷移のみが起こる。

---

## 3.2 プロファイリング API

### 3.2.1 SSL 証明書データ収集

- **目的**: 提出URLのSSL証明書情報を取得し、リスク評価に使う（要件3: プロファイリングとレポート生成）。
- **実施内容**:
  - Node の `tls.connect()` またはライブラリで対象ホストの証明書を取得。issuer, expiration, chain の検証結果を取得。
  - design.md のプロファイリングレポート例: `ssl_data: { issuer, expiration, certificate_age_days, chain_valid }`。
  - 接続失敗・タイムアウトはエラーとして記録し、リトライは 3.2.5 で扱う。
- **受け入れ基準（要件3）**: 提案が「プロファイリング待機中」になったとき、SSL証明書データを自動収集する。

### 3.2.2 WHOIS データ収集

- **目的**: ドメインの登録情報を取得し、ドメイン年齢等の指標にする（要件3）。
- **実施内容**:
  - WHOIS クライアント（npm パッケージ）で URL から抽出したドメインを問い合わせ。registration_date, registrar 等を取得。
  - design.md: `whois_data: { domain_age_days, registrar, registration_date }`。
  - レート制限・利用規約に注意。取得失敗時はレポート内で null またはエラー理由を記録。
- **受け入れ基準（要件3）**: SSL とあわせ WHOIS 情報を自動収集する。

### 3.2.3 リスクスコア計算ロジック

- **目的**: 収集指標から 0–100 のリスクスコアを算出する（要件3、design.md）。
- **実施内容**:
  - 入力: ssl_data（有効/無効、残存日数）、whois_data（ドメイン年齢等）。オプションでその他指標。
  - ルール例: 証明書無効で +30、ドメインが新しければ +20 等。重み付けと閾値を設計し、0–100 に正規化。
  - 算出した risk_score を proposals.risk_score およびプロファイリングレポートに保存。
- **受け入れ基準（要件3）**: プロファイリングレポートにリスクスコア（0–100）を割り当てる。

### 3.2.4 プロファイリングレポート生成

- **目的**: キュレーターが参照するレポートオブジェクトを組み立て、提案を「投票準備完了」に移す（要件3）。
- **実施内容**:
  - 3.2.1〜3.2.3 の結果をまとめた JSON を生成（design.md の形式）。proposals テーブルに risk_score を保存。レポート本体は JSON カラムまたは別テーブルに保存。
  - 完了後、提案の status を `voting_active` に更新し、投票ラウンドの start_time / end_time を設定（投票期間は設定値で固定または提案ごと）。
  - キュレーターが「プロファイリングレポート付きで提案を閲覧」できるようにする（3.1.2 のレスポンスに含める）。
- **受け入れ基準（要件3）**: レポート完成時に提案を「投票準備完了」状態に遷移させ、レポートをキュレーターが利用可能にする。

### 3.2.5 エラーハンドリング (リトライロジック)

- **目的**: 外部依存（SSL/WHOIS）の一時障害に対応する。
- **実施内容**:
  - SSL/WHOIS 取得にリトライ（指数バックオフ、最大回数制限）。全リトライ失敗時は提案を「プロファイリング失敗」状態にするか、risk_score をデフォルト（例: 50）にして投票可能にするか方針を決める。
  - タイムアウト・DNS エラーを区別し、ログに記録。クライアントには 503 または 200 で「一部データ欠損」を返すかを定義。
- **完了条件**: 一時的なネットワーク障害時にリトライが動作し、永続的失敗時に明確な状態になる。

---

## 3.3 投票 API

### 3.3.1 POST /api/votes - 投票記録

- **目的**: キュレーターが提案に対してホワイトリスト/ブラックリスト/棄権のいずれかで投票する（要件4・7）。
- **参照**: design.md の POST /api/votes。
- **実施内容**:
  - ボディ: `{ proposal_id, vote: "whitelist"|"blacklist"|"abstain", signature }`。voter_address は署名から復元するか、ボディに含める（署名検証で検証）。
  - 署名検証（3.3.3）、重複投票チェック（3.3.4）、提案が voting_active かつ投票期間内であることを確認。
  - votes テーブルに保存。オンチェーン記録は Phase 6。
  - レスポンス: `{ vote_id, proposal_id, timestamp }`（design.md）。
- **受け入れ基準（要件4）**: 投票・タイムスタンプ・投票者アドレスを記録。要件7: ホワイトリスト/ブラックリスト/棄権の選択を許可する。

### 3.3.2 GET /api/proposals/{id}/votes - 投票一覧取得

- **目的**: 提案ごとの投票分布とコンセンサス状況を返す（要件7: 現在の投票分布を表示）。
- **参照**: design.md の GET /api/proposals/{proposal_id}/votes。
- **実施内容**:
  - レスポンス: total_votes, vote_distribution（whitelist / blacklist / abstain の件数）, consensus（result, confidence）。コンセンサスは投票ラウンド終了前は「未確定」とする。
  - 実装: votes テーブルを proposal_id で集計。コンセンサス結果は 3.4 のロジックと共通化。
- **完了条件**: フロントで「投票提出の確認と現在の投票分布」を表示できる。

### 3.3.3 署名検証ロジック

- **目的**: 投票者が正当なウォレット所有者であることを保証する（design.md エラー 401: 無効な署名）。
- **実施内容**:
  - メッセージ（例: proposal_id + vote + timestamp）のハッシュに対する署名を、voter_address で recover。一致すれば正当。
  - 使用ライブラリ: ethers の verifyMessage 等。署名形式（EIP-191 等）をフロントと統一。
  - 検証失敗時は 401 とエラーメッセージを返す。
- **完了条件**: 不正な署名では投票が記録されず、401 が返る。

### 3.3.4 重複投票チェック

- **目的**: 1提案1投票に制限する（要件4 の整合性）。
- **実施内容**:
  - 投票記録前に、同一 proposal_id かつ同一 voter_address の vote が存在するか確認。存在する場合は 409 Conflict（design.md 競合エラー: 既に投票済み）。
  - DB に UNIQUE(proposal_id, voter_address) を入れていれば、重複挿入でエラーになるため、それを 409 にマッピングしてもよい。
- **完了条件**: 同一アドレスが同じ提案に二重投票できない。

---

## 3.4 コンセンサス計算 API

### 3.4.1 投票ラウンド終了判定

- **目的**: 投票期間が終了したか、定足数に達したかを判定する（要件4）。
- **実施内容**:
  - 各提案の voting_round.end_time と現在時刻を比較。end_time を過ぎていれば「終了」。
  - 定足数: 設計で「定足数未達の場合は結論不可」とあるため、最小投票数（例: N 人以上）を定義し、未達なら結論不可とする。
  - 終了判定はバッチ（cron）または提案取得時に遅延評価で実行。終了していたら 3.4.2 を実行するトリガーにする。
- **受け入れ基準（要件4）**: 投票ラウンドが終了したときにコンセンサス分類を計算する。定足数未達の場合は「結論不可」とマークし、ステーキングを提出者に返す。

### 3.4.2 コンセンサス計算ロジック

- **目的**: 投票分布からホワイトリスト/ブラックリスト/結論不可を決定する（design.md コンセンサスルール）。
- **実施内容**:
  - ルール（design.md）: ホワイトリスト: > 50% 投票。ブラックリスト: > 66% 投票。結論不可: 定足数未達または同点。
  - 棄権は分母に含めるか除外するかを決める。例: 有効投票（whitelist + blacklist）のみで割り、whitelist が過半数なら whitelist、blacklist が 2/3 超なら blacklist、それ以外は結論不可。
  - 結果を proposals.classification に書き、status を consensus_reached または inconclusive に更新。
- **正確性プロパティ3**: 任意の完了した投票ラウンドについて、投票分布としきい値に基づいてコンセンサス分類を計算する。

### 3.4.3 分類結果決定 (ホワイトリスト/ブラックリスト/結論不可)

- **目的**: コンセンサス結果を明確にし、後続の報酬・リスト更新に渡す。
- **実施内容**:
  - 3.4.2 の結果を enum 的に `whitelist` | `blacklist` | `inconclusive` で保存。
  - 結論不可の場合: ステーキング返却フラグを立て、Phase 6 でオンチェーン返却する。報酬分配は行わない。
  - ホワイトリスト/ブラックリストの場合: Phase 3.5 で報酬計算、Phase 6 でリスト更新とオンチェーン記録。
- **完了条件**: 投票ラウンド終了後、提案が正しい classification と status で更新され、後続処理の入力になる。

# ai-oracle

AI オラクル: データ収集・プロファイリング（02-design, 04-tasks A2, A7）。

## 起動

```bash
uv sync && uvicorn main:app --host 0.0.0.0 --port 8002
```

## データ収集パイプライン (A2)

- **SSL コレクター**: 発行者・有効期限・証明書チェーン（最大3回リトライ）
- **WHOIS コレクター**: ドメイン登録日・レジストラ・登録者情報（最大3回リトライ）
- **サーバー挙動コレクター**: レスポンスヘッダー・サーバータイプ・HTTP ステータス（最大3回リトライ）

失敗時は欠落を `data_quality.missing_fields` / `validation_errors` に文書化する。

## プロファイリング実行 API (A7)

proposal-service または Airflow から提案ID単位でプロファイリングをトリガーする。

**POST /api/v1/run-profiling**

```json
{ "proposal_id": "0x...", "url": "https://example.com" }
```

**レスポンス**: `ipfs_hash`, `risk_score`, `anomalies`, `data_sources`, `report`。  
取得した `ipfs_hash` 等で proposal-service の `POST /api/v1/proposals/:id/profiling-report` に付与する。

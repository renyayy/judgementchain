<!-- 出典: .dev/structure.md -->

# フルスタック構築の初期化ガイド

これだけ多層のスタックを一気に立ち上げるのは大変なので、**モノレポ構成**で段階的に進めるのがベストです。以下、レイヤーごとの初期化コマンドと順序を整理します。

---

## 0. モノレポのルート作成

```bash
mkdir my-platform && cd my-platform
git init
```

ディレクトリ構成の方針はこうなります:

```
my-platform/
├── apps/
│   ├── web/              # Nuxt 3
│   ├── gateway/          # Kong / Nginx設定
│   └── airflow/          # DAGs
├── services/
│   ├── user-service/     # ユーザー/認証 (Go (Gin))
│   ├── proposal-service/ # 提案管理 (NestJS / 将来 Bun/Elysia)
│   └── ai-oracle/       # AIオラクル (FastAPI + Celery)
├── contracts/            # Solidity (Foundry)
├── infra/                # Docker Compose, K8s manifests
│   ├── docker-compose.yml
│   └── k8s/
└── packages/             # 共有型定義, proto, ABIなど
```

---

## 1. フロントエンド — Nuxt 3 + Tailwind

```bash
# bunでもnpxでもOK
bunx nuxi@latest init apps/web
cd apps/web
bun add -D tailwindcss @tailwindcss/vite
```

`nuxt.config.ts` に Tailwind の Vite プラグインを追加し、`app.vue` の `<style>` に `@import "tailwindcss"` を記述すれば完了です。Nuxt 3 は Vite ベースなのでホットリロードも高速です。

---

## 2. マイクロサービス — Go (Gin)

```bash
mkdir -p services/user-service && cd services/user-service
go mod init github.com/yourorg/platform/services/user-service
go get github.com/gin-gonic/gin
```

最小の `main.go` を作ります:

```go
package main

import "github.com/gin-gonic/gin"

func main() {
    r := gin.Default()
    r.GET("/health", func(c *gin.Context) {
        c.JSON(200, gin.H{"status": "ok"})
    })
    r.Run(":8081")
}
```

Echo を使いたいサービスがあれば `go get github.com/labstack/echo/v4` に差し替えるだけです。

---

## 3. マイクロサービス — NestJS

```bash
bunx @nestjs/cli new services/proposal-service --package-manager bun
```

NestJS CLIが対話的にセットアップしてくれます。`bun run start:dev` で起動確認できます。

---

## 4. AI Oracle — FastAPI + Celery

```bash
mkdir -p services/ai-oracle && cd services/ai-oracle
python -m venv .venv && source .venv/bin/activate
pip install fastapi uvicorn celery[redis] pydantic
```

```python
# main.py
from fastapi import FastAPI
app = FastAPI()

@app.get("/health")
def health():
    return {"status": "ok"}
```

Celery ワーカーは `celery_app.py` を別途作り、Redis をブローカーに指定します。**Airflow** は Docker イメージで立てるのが最も楽です（後述の docker-compose に含めます）。

---

## 5. スマートコントラクト — Foundry

```bash
cd contracts
curl -L https://foundry.paradigm.xyz | bash
foundryup
forge init . --no-git
```

これで `src/`, `test/`, `script/`, `foundry.toml` が生成されます。`foundry.toml` に Polygon PoS と Arbitrum の RPC を追加しておきましょう:

```toml
[rpc_endpoints]
polygon = "https://polygon-rpc.com"
arbitrum = "https://arb1.arbitrum.io/rpc"
```

---

## 6. データ層 & API Gateway — Docker Compose

すべてのインフラ依存を一発で立ち上げるために `infra/docker-compose.yml` を用意します:

```yaml
version: "3.9"
services:
  postgres:
    image: postgres:16
    environment:
      POSTGRES_PASSWORD: dev
    ports: ["5432:5432"]

  redis:
    image: redis:7-alpine
    ports: ["6379:6379"]

  ipfs:
    image: ipfs/kubo:latest
    ports: ["5001:5001", "8080:8080"]

  kong:
    image: kong:3.6
    environment:
      KONG_DATABASE: "off"
      KONG_DECLARATIVE_CONFIG: /etc/kong/kong.yml
    ports: ["8000:8000", "8443:8443"]
    volumes:
      - ./kong.yml:/etc/kong/kong.yml

  airflow:
    image: apache/airflow:2.9.0
    environment:
      AIRFLOW__CORE__EXECUTOR: CeleryExecutor
      AIRFLOW__CELERY__BROKER_URL: redis://redis:6379/1
    ports: ["8082:8080"]
    depends_on: [redis, postgres]
```

```bash
cd infra && docker compose up -d
```

これで PostgreSQL, Redis, Kubo (IPFS), Kong, Airflow が全部起動します。

---

## 推奨する構築順序

| 順番 | レイヤー | 理由 |
|:---:|---|---|
| **①** | `infra/docker-compose.yml` | DB・Redis・IPFSが無いと他が動かない |
| **②** | `contracts/` (Foundry) | ABI が他サービスのインターフェースになる |
| **③** | Go / NestJS マイクロサービス | ビジネスロジックの核 |
| **④** | `ai-oracle/` (FastAPI + Celery) | サービス間連携がある前提 |
| **⑤** | `apps/web/` (Nuxt 3) | API が揃ってからUIを繋ぐ |
| **⑥** | Kong / Nginx Ingress | 最後にルーティングを整理 |

---

## まとめ

**最初に叩くべきコマンドは `docker compose up -d`** です。PostgreSQL・Redis・IPFSなどのインフラが起きていないと、どのサービスも接続先がなくて開発が止まります。インフラを起動したら、次にFoundryでコントラクトを初期化してABIを確定させ、そこからバックエンド → AI → フロント → ゲートウェイの順に組み立てていくのが最もスムーズです。

各レイヤーの詳細設定（KongのルーティングYAML、Airflow DAGの書き方、Foundryのデプロイスクリプトなど）で掘り下げたい箇所があれば、続けて聞いてください。

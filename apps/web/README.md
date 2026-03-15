# Sentinel Curator DAO — Web (Nuxt)

検索UI・投票UI・提案ポータル用フロントエンドです。

## ホワイトリスト検索

トップページでホワイトリスト検索ができます。検索クエリ・ドメイン・信頼スコアで絞り込み、結果をクリックすると該当URLを新しいタブで開きます。

検索は **Nitro のサーバールート**（`/api/search`）経由で proposal-service にプロキシされます。CORS 不要で、API URL はサーバー側のみで参照します。

**動作確認手順:**

1. proposal-service を起動（`services/proposal-service` で `bun run start:dev`）、Redis にシード済みであること
2. 本アプリを起動（デフォルトでフロントは 3001、バックエンドは 3000 を参照）
   ```bash
   bun run dev
   ```
   Kong 経由にする場合: `NUXT_PUBLIC_API_BASE=http://localhost:8000`
3. ブラウザでトップページを開き「検索」で結果を確認

Look at the [Nuxt documentation](https://nuxt.com/docs/getting-started/introduction) to learn more.

## Setup

Make sure to install dependencies:

```bash
# npm
npm install

# pnpm
pnpm install

# yarn
yarn install

# bun
bun install
```

## Development Server

Start the development server on `http://localhost:3000`:

```bash
# npm
npm run dev

# pnpm
pnpm dev

# yarn
yarn dev

# bun
bun run dev
```

## Production

Build the application for production:

```bash
# npm
npm run build

# pnpm
pnpm build

# yarn
yarn build

# bun
bun run build
```

Locally preview production build:

```bash
# npm
npm run preview

# pnpm
pnpm preview

# yarn
yarn preview

# bun
bun run preview
```

Check out the [deployment documentation](https://nuxt.com/docs/getting-started/deployment) for more information.

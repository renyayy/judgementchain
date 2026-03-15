# @judgementchain/abi

Contracts の ABI を格納するパッケージ。proposal-service 等から参照する。

## 使い方

- **proposal-service (Node/TypeScript)**: `import ProposalRegistryAbi from '@judgementchain/abi/ProposalRegistry.json'` または `require('@judgementchain/abi/ProposalRegistry.json')`
- ワークスペースでは `packages/abi/ProposalRegistry.json` を相対パスまたは workspace プロトコルで参照可能

## ABI の更新（C6）

contracts をビルドしたあと、このパッケージの ABI を更新する:

```bash
# 一括: ビルド → エクスポート（ルートで）
bun run abi:build

# または個別に
cd contracts && forge build
bun run --cwd packages/abi export
```

各 JSON は Foundry の `out/<Contract>.sol/<Contract>.json` の `abi` フィールドのみをエクスポートしたもの。

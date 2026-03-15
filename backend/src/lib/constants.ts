// design.md / Phase 3 タスク準拠

/** 最小ステーキング額 (wei) */
export const MIN_STAKING_AMOUNT = BigInt("1000000000000000000");

/** 投票ラウンド期間（ミリ秒）例: 24時間 */
export const VOTING_ROUND_DURATION_MS = 24 * 60 * 60 * 1000;

/** 定足数: 最小投票数（未達なら inconclusive） */
export const MIN_QUORUM = 1;

/** ホワイトリスト判定: 有効投票の過半数 */
export const WHITELIST_MAJORITY = 0.5;

/** ブラックリスト判定: 有効投票の 2/3 超 */
export const BLACKLIST_SUPERMAJORITY = 2 / 3;

/** 総報酬プール（wei）例 */
export const TOTAL_REWARD_POOL = BigInt("5000000000000000000");

/** 提出者への割合 (0–1)。残りはキュレーターへ */
export const SUBMITTER_REWARD_RATIO = 0.2;

/** プロファイリング リトライ回数 */
export const PROFILING_RETRY_COUNT = 3;

/** プロファイリング タイムアウト (ms) */
export const PROFILING_TIMEOUT_MS = 10000;

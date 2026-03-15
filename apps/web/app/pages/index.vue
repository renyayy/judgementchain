<script setup lang="ts">
import type { SearchResponse, SearchResultItem } from '../../types/search'

const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string

const query = ref('')
const domain = ref('')
const trustScoreMin = ref<number | ''>('')
const trustScoreMax = ref<number | ''>('')

const { data: searchData, pending: searching, error: searchError, execute: runSearch } = await useAsyncData(
  'whitelist-search',
  () => $fetch<SearchResponse>(`${apiBase}/api/v1/search`, {
    query: {
      q: query.value || undefined,
      domain: domain.value || undefined,
      trust_score_min: trustScoreMin.value !== '' ? Number(trustScoreMin.value) : undefined,
      trust_score_max: trustScoreMax.value !== '' ? Number(trustScoreMax.value) : undefined,
      limit: 50,
    },
  }),
  { immediate: false }
)

const results = computed(() => searchData.value?.results ?? [])
const hasError = computed(() => !!searchError.value)
const errorMessage = computed(() => {
  const e = searchError.value
  if (!e) return ''
  if (e.message?.includes('fetch')) return 'API に接続できません。proposal-service が起動しているか、CORS を確認してください。'
  return e.message ?? '検索に失敗しました。'
})
const totalCount = computed(() => searchData.value?.total_count ?? 0)
const queryTimeMs = computed(() => searchData.value?.query_time_ms ?? 0)

function onSubmit() {
  runSearch()
}

function openUrl(item: SearchResultItem) {
  if (item?.url) window.open(item.url, '_blank', 'noopener,noreferrer')
}

function formatDate(iso: string) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleDateString('ja-JP', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}
</script>

<template>
  <div class="mx-auto max-w-4xl px-4 py-10">
    <header class="mb-10">
      <h1 class="text-2xl font-bold text-gray-900">
        ホワイトリスト検索
      </h1>
      <p class="mt-1 text-sm text-gray-500">
        信頼できるURLのみを検索します。結果をクリックすると該当URLへ移動します。
      </p>
    </header>

    <form
      class="mb-8 rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
      @submit.prevent="onSubmit"
    >
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div class="sm:col-span-2">
          <label for="q" class="mb-1 block text-sm font-medium text-gray-700">検索クエリ</label>
          <input
            id="q"
            v-model="query"
            type="text"
            placeholder="ドメインやキーワード"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>
        <div>
          <label for="domain" class="mb-1 block text-sm font-medium text-gray-700">ドメインで絞り込み</label>
          <input
            id="domain"
            v-model="domain"
            type="text"
            placeholder="example.com"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label for="trust_min" class="mb-1 block text-sm font-medium text-gray-700">信頼スコア最小</label>
            <input
              id="trust_min"
              v-model.number="trustScoreMin"
              type="number"
              min="0"
              max="100"
              placeholder="0"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <div>
            <label for="trust_max" class="mb-1 block text-sm font-medium text-gray-700">最大</label>
            <input
              id="trust_max"
              v-model.number="trustScoreMax"
              type="number"
              min="0"
              max="100"
              placeholder="100"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        </div>
      </div>
      <div class="mt-4">
        <button
          type="submit"
          :disabled="searching"
          class="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
        >
          {{ searching ? '検索中…' : '検索' }}
        </button>
      </div>
    </form>

    <div
      v-if="hasError"
      class="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
      role="alert"
    >
      {{ errorMessage }}
    </div>

    <section v-else-if="searchData !== undefined" class="rounded-xl border border-gray-200 bg-white shadow-sm">
      <div class="border-b border-gray-200 px-4 py-3 text-sm text-gray-600">
        件数: {{ totalCount }} 件
        <span v-if="queryTimeMs > 0">（{{ queryTimeMs }} ms）</span>
      </div>
      <ul class="divide-y divide-gray-200">
        <li
          v-for="item in results"
          :key="item.url"
          class="cursor-pointer px-4 py-4 transition hover:bg-gray-50"
          @click="openUrl(item)"
        >
          <div class="flex items-start justify-between gap-4">
            <div class="min-w-0 flex-1">
              <p class="truncate font-medium text-indigo-600">
                {{ item.url }}
              </p>
              <p class="mt-0.5 text-sm text-gray-500">
                {{ item.domain }}
              </p>
            </div>
            <div class="flex shrink-0 gap-6 text-sm text-gray-600">
              <span title="信頼スコア">
                信頼: <strong>{{ item.trust_score }}</strong>
              </span>
              <span title="投票数">
                投票: <strong>{{ item.vote_count }}</strong>
              </span>
              <span title="最終分類日">
                分類日: {{ formatDate(item.last_classified) }}
              </span>
            </div>
          </div>
        </li>
      </ul>
      <p
        v-if="!searching && results.length === 0"
        class="px-4 py-8 text-center text-gray-500"
      >
        該当するURLがありません。検索条件を変えるか、シードデータを投入してください。
      </p>
    </section>

    <p
      v-else-if="!searching && !hasError"
      class="rounded-xl border border-dashed border-gray-300 bg-gray-50/50 px-4 py-8 text-center text-gray-500"
    >
      「検索」ボタンでホワイトリストを検索します。
    </p>
  </div>
</template>

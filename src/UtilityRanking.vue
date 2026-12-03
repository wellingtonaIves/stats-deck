<template>
  <section class="card utility" aria-labelledby="utility-title">
    <header class="utility-head">
      <div>
        <p class="section-kicker">Competitivo Especial</p>
        <h2 id="utility-title">Rankings</h2>
        <p v-if="matches.length">Recorte com {{ matches.length }} partidas do Especial no histórico do Stats Deck.</p>
        <p v-else>Compare o desempenho do grupo nas partidas do Competitivo Especial.</p>
      </div>
      <button type="button" class="view-tab is-active" v-if="allowPilot" :disabled="busy" @click="run">
        {{ busy ? 'Consultando…' : started ? 'Atualizar ranking' : 'Calcular ranking' }}
      </button>
    </header>
    <label v-if="canFilter" class="ranking-size">
      <span>Tamanho do grupo</span>
      <select v-model.number="groupSize">
        <option :value="0">Todos · {{ matches.length }} partidas</option>
        <option v-for="size in groupSizes" :key="size" :value="size">
          {{ size }} jogadores · {{ countBySize[size] }} partidas
        </option>
      </select>
    </label>
    <div v-if="started && (!sharedApi || matches.length)" class="utility-progress" role="status" aria-live="polite">
      <strong>{{ confirmed }}/{{ visibleMatches.length }} partidas confirmadas</strong>
      <span v-if="busy"> · {{ processed }}/{{ matches.length }} verificadas<span v-if="waiting"> · Pausa por limite da Leetify. A consulta retoma sozinha.</span></span>
      <span v-else-if="visibleMatches.length"> · {{ visibleMatches[visibleMatches.length - 1].date }} a {{ visibleMatches[0].date }}</span>
    </div>
    <p v-if="!sharedApi && !allowPilot" role="status">Ranking compartilhado ainda não configurado.</p>
    <p v-if="sharedApi && busy" role="status">Carregando ranking compartilhado…</p>
    <p v-if="sharedApi && !busy && !matches.length && !error" role="status">Ranking aguardando atualização.</p>
    <p v-if="sharedSnapshot" class="utility-unit">Disponível até {{ sharedExpiry }} (Brasília).</p>
    <p v-if="error" class="utility-error" role="alert">{{ error }}</p>
    <p v-if="matches.length && !visibleMatches.length" role="status">Nenhuma partida com exatamente {{ groupSize }} jogadores neste recorte de {{ matches.length }}.</p>
    <template v-if="visibleMatches.length">
      <p>O pódio exige {{ minimum }} partidas com dados na categoria. Dado ausente não vale zero.</p>
      <p class="utility-unit">Passe o mouse sobre um jogador ou use Tab para comparar os valores no mesmo ranking.</p>
      <h3 class="ranking-group">Desempenho</h3>
      <p v-if="sharedSnapshot && !hasDetailRankings" class="utility-unit">Granadeiro, Mira no Lugar, Mão de Vaca, Rei do CT/TR e doubles entram na próxima coleta.</p>
      <p v-if="!performanceBoards.length" class="utility-unit">Os novos pódios entram na próxima atualização compatível do cache.</p>
      <div v-if="performanceBoards.length" class="utility-grid">
        <article v-for="board in performanceBoards" :key="board.id" class="utility-board">
          <h4>{{ board.title }}</h4>
          <p class="utility-unit">{{ board.unit }}<span v-if="board.minBase"> · mín. {{ board.minBase }} {{ board.sampleLabel }}</span></p>
          <p v-if="!board.rows.some(row => row.eligible)">Sem amostra suficiente para pódio.</p>
          <ul class="utility-list">
            <li v-for="row in board.rows" :key="row.name"
              :class="{ 'is-reference': isReference(board, row) }"
              :tabindex="hasValue(row) ? 0 : null"
              @mouseenter="setReference('pointerReference', board, row)"
              @mouseleave="pointerReference = null"
              @focus="setReference('focusReference', board, row)"
              @blur="focusReference = null"
              @keydown.esc="clearReferences">
              <span class="utility-rank">{{ row.rank ? '#' + row.rank : '–' }}</span>
              <span>
                <strong>{{ row.name }}</strong>
                <small v-if="board.minBase && !describeCounts(board.id, row)">{{ row.sample }} {{ board.sampleLabel }}</small>
                <small v-if="describeCounts(board.id, row)">{{ describeCounts(board.id, row) }}</small>
                <small v-if="board.id === 'multi' && row.available">{{ row.fourK }} 4Ks · {{ row.aces }} aces</small>
                <small v-if="board.id === 'multi-2plus' && row.available">{{ row.doubleK }} doubles · {{ row.tripleK }} triples · {{ row.fourK }} 4Ks · {{ row.aces }} aces</small>
              </span>
              <span class="utility-score">
                <strong class="utility-value">{{ formatValue(board, row) }}</strong>
                <small v-if="isReference(board, row)" class="utility-reference">Referência</small>
                <small v-else-if="difference(board, row) !== null" class="utility-diff"
                  :class="{ 'is-ahead': advantage(board, row) > 0, 'is-behind': advantage(board, row) < 0 }">
                  {{ formatDifference(board, row) }}
                </small>
              </span>
            </li>
          </ul>
        </article>
      </div>
      <h3 class="ranking-group">Rei da Utilitária</h3>
      <p v-if="usageBoards.length" class="utility-unit">Fogo Amigo mostra quem mais cegou aliados por flash. Arremessos a cada 100 rounds mostram frequência de uso, não eficácia.</p>
      <p v-else-if="sharedSnapshot" class="utility-unit">As métricas novas aparecem depois da próxima atualização compatível do cache.</p>
      <div class="utility-grid">
        <article v-for="board in visibleUtilityBoards" :key="board.id" class="utility-board">
          <h3>{{ board.title }}</h3>
          <p class="utility-unit">{{ board.unit }}<span v-if="board.minBase"> · mín. {{ board.minBase }} {{ board.sampleLabel }}</span></p>
          <p v-if="!board.rows.some(row => row.eligible)">Sem amostra suficiente para pódio.</p>
          <ul class="utility-list">
            <li v-for="row in board.rows" :key="row.name"
              :class="{ 'is-reference': isReference(board, row) }"
              :tabindex="hasValue(row) ? 0 : null"
              @mouseenter="setReference('pointerReference', board, row)"
              @mouseleave="pointerReference = null"
              @focus="setReference('focusReference', board, row)"
              @blur="focusReference = null"
              @keydown.esc="clearReferences">
              <span class="utility-rank">{{ row.rank ? '#' + row.rank : '–' }}</span>
              <span><strong>{{ row.name }}</strong><small v-if="describeCounts(board.id, row)">{{ describeCounts(board.id, row) }}</small><small v-else-if="board.minBase">{{ format(row.sample) }} {{ board.sampleLabel }}</small></span>
              <span class="utility-score">
                <strong class="utility-value">{{ formatValue(board, row) }}</strong>
                <small v-if="isReference(board, row)" class="utility-reference">Referência</small>
                <small v-else-if="difference(board, row) !== null" class="utility-diff"
                  :class="{ 'is-ahead': advantage(board, row) > 0, 'is-behind': advantage(board, row) < 0 }">
                  {{ formatDifference(board, row) }}
                </small>
              </span>
            </li>
          </ul>
        </article>
      </div>
      <details class="utility-audit">
        <summary>Ver partidas e fontes</summary>
        <ul>
          <li v-for="match in visibleMatches" :key="keyOf(match)">
            {{ match.date }} · {{ match.map }} · {{ match.matchScore }} · {{ status(match) }}
            <a v-if="results[keyOf(match)] && results[keyOf(match)].id"
              :href="sourceLink(results[keyOf(match)].id)" target="_blank" rel="noopener noreferrer">View on Leetify</a>
          </li>
        </ul>
      </details>
      <p class="utility-unit">Os rankings usam os dados da Leetify. Rei do CT e Rei do TR mostram a média do rating da Leetify por partida. O dano de HE é estimado a partir da média por granada; dano de molotov não está disponível na API. {{ sharedApi ? 'Cache compartilhado com validade limitada.' : 'Dados da Leetify não são gravados no Git.' }}</p>
    </template>
    <a href="https://leetify.com/" target="_blank" rel="noopener noreferrer">
      <img class="utility-logo" :src="logo" alt="Data Provided by Leetify">
    </a>
  </section>
</template>

<script>
import { readStats } from './stats';
import { describeCounts } from './ranking-counts.mjs';
import { cleanSnapshot } from './shared-ranking.mjs';
import { rankingEndpoint } from './ranking-endpoint.mjs';

const pages = process.env.VUE_APP_STATS_DECK_PAGES === 'true';
const host = window.location.hostname;
const sharedApi = rankingEndpoint(process.env.VUE_APP_UTILITY_API_URL, host, pages);
const allowPilot = !sharedApi && !pages && ['127.0.0.1', 'localhost'].includes(host);
const isPerformance = board => [...performanceMetrics,...detailPerformanceMetrics].some(metric=>metric.id===board.id);
import { loadLeetifyMatch, matchKey, sourceLink, formatMetric } from './leetify.mjs';
import { latestPremierMatches, discoverPremierLinks, rankUtility, rankingMetrics, performanceMetrics, detailPerformanceMetrics, multikillTotalBoards, usageMetrics, minimumMatches, fetchWithRateLimit, rankingGroupSizes, matchesByGroupSize } from './utility-ranking.mjs';

export default {
  data: () => ({
    sharedApi, allowPilot, sharedSnapshot: null, busy: false, started: false, matches: [], results: {}, error: '', controller: null, waiting: false,
    pointerReference: null, focusReference: null,
    groupSize: 0, groupSizes: rankingGroupSizes, minimum: minimumMatches, logo: process.env.BASE_URL + 'leetify-attribution.png',
  }),
  computed: {
    canFilter() { return !!this.matches.length && !this.busy && (!this.sharedSnapshot || !!this.sharedSnapshot.bySize); },
    visibleMatches() { return matchesByGroupSize(this.matches, this.groupSize); },
    countBySize() {
      return Object.fromEntries(this.groupSizes.map(n => [n,matchesByGroupSize(this.matches,n).length]));
    },
    performanceBoards() { return [...this.boards.filter(isPerformance), ...multikillTotalBoards(this.boards)]; },
    visibleUtilityBoards() { return this.boards.filter(board => !isPerformance(board)); },
    hasDetailRankings() { return this.boards.some(board=>board.id==='multi-2plus'); },
    usageBoards() { return this.boards.filter(board => usageMetrics.some(metric => metric.id === board.id)); },
    sharedExpiry() {
      return this.sharedSnapshot && new Date(this.sharedSnapshot.expiresAt)
        .toLocaleString('pt-BR', {timeZone:'America/Sao_Paulo'});
    },
    processed() { return Object.keys(this.results).length; },
    confirmed() {
      if (this.sharedSnapshot) return this.visibleMatches.filter(match => match.id).length;
      return this.visibleMatches.filter(match => {
        const result = this.results[matchKey(match)];
        return result && result.rows;
      }).length;
    },
    boards() {
      if (this.sharedSnapshot) return this.groupSize && this.sharedSnapshot.bySize
        ? this.sharedSnapshot.bySize[this.groupSize] : this.sharedSnapshot.boards;
      return rankingMetrics.map(metric => ({ ...metric, rows: rankUtility(this.visibleMatches, this.results, metric) }));
    },
  },
  watch: { groupSize() { this.clearReferences(); } },
  mounted() { if (this.sharedApi) this.readShared(); },
  beforeDestroy() {
    if (this.controller) this.controller.abort();
    clearTimeout(this.expiry);
  },
  methods: {
    keyOf: matchKey, sourceLink, format: formatMetric, describeCounts,
    formatValue(board,row) {
      if (!this.hasValue(row)) return '–';
      return (board.signed && row.value > 0 ? '+' : '') + this.format(row.value) + (board.percent ? '%' : board.angle ? '°' : '');
    },
    hasValue(row) { return Number.isFinite(row.value); },
    setReference(source, board, row) {
      this[source] = this.hasValue(row) ? { boardId: board.id, name: row.name } : null;
    },
    clearReferences() {
      this.pointerReference = null;
      this.focusReference = null;
    },
    referenceRow(board) {
      const reference = this.pointerReference || this.focusReference;
      if (!reference || reference.boardId !== board.id) return null;
      return board.rows.find(row => row.name === reference.name && this.hasValue(row)) || null;
    },
    isReference(board, row) { return this.referenceRow(board) === row; },
    difference(board, row) {
      const reference = this.referenceRow(board);
      if (!reference || reference === row || !this.hasValue(row)) return null;
      return Number((row.value - reference.value).toFixed(2));
    },
    advantage(board, row) { return this.difference(board, row) * (board.lowerBetter ? -1 : 1); },
    formatDifference(board, row) {
      const value = this.difference(board, row);
      const sign = value > 0 ? '+' : value < 0 ? '−' : '';
      return sign + this.format(Math.abs(value)) + (board.percent ? ' p.p.' : board.angle ? '°' : '');
    },
    status(match) {
      const result = this.results[matchKey(match)];
      if (!result) return 'Não consultada';
      if (this.sharedApi) return result.id ? 'Partida confirmada' : 'Não incluída no ranking';
      if (!result.rows) return result.reason;
      return result.rows.length + '/' + match.players.length + ' jogadores do grupo com dados';
    },
    async readShared() {
      this.groupSize = 0;
      this.started = this.busy = true;
      const controller = new AbortController();
      this.controller = controller;
      try {
        const response = await fetch(this.sharedApi, {
          cache:'no-store', credentials:'omit', redirect:'error', signal:controller.signal,
        });
        if (!response.ok) throw new Error('Não foi possível carregar o ranking compartilhado.');
        const raw = await response.json();
        if (controller.signal.aborted || raw.state === 'expired') return;
        const snapshot = cleanSnapshot(raw);
        if (!snapshot) throw new Error('O ranking compartilhado voltou em um formato inválido.');
        if (snapshot.expiresAt <= Date.now()) return;
        this.sharedSnapshot = snapshot;
        this.matches = snapshot.matches;
        this.results = Object.fromEntries(this.matches.map(match => [matchKey(match), {id:match.id}]));
        this.expiry = setTimeout(() => {
          this.matches = [];
          this.results = {};
          this.sharedSnapshot = null;
        }, Math.max(0, snapshot.expiresAt-Date.now()));
      } catch (error) {
        if (!controller.signal.aborted) this.error = error.message;
      } finally {
        if (!controller.signal.aborted) this.busy = false;
      }
    },
    async run() {
      if (!this.allowPilot || this.busy) return;
      this.groupSize = 0;
      this.started = this.busy = true;
      this.matches = [];
      this.results = {};
      this.error = '';
      clearTimeout(this.expiry);
      const controller = new AbortController();
      this.controller = controller;
      const signal = controller.signal;
      const request = (url, options) => fetchWithRateLimit(url, options, waiting => {
        if (!signal.aborted) this.waiting = waiting;
      });
      try {
        const reports = await Promise.all([2, 3, 4, 5].map(size => readStats('/match', size)));
        if (signal.aborted) return;
        if (reports.some(report => report.demo)) throw new Error('O ranking ao vivo precisa do histórico real do Especial.');
        const allRows = reports.flatMap(report => report.rows);
        this.matches = latestPremierMatches(allRows);
        const { links, seedId, seedRows } = await discoverPremierLinks(
          this.matches, signal, request, latestPremierMatches(allRows, Infinity));
        for (const { match, id } of links) {
          if (signal.aborted) return;
          const key = matchKey(match);
          if (!id) {
            this.$set(this.results, key, { reason: 'Não encontrada de forma única no histórico público' });
            continue;
          }
          try {
            const rows = id === seedId ? seedRows : await loadLeetifyMatch(id, match, signal, request);
            if (signal.aborted) return;
            this.$set(this.results, key, { id, rows });
          } catch (error) {
            if (signal.aborted) return;
            if (error.code === 'LEETIFY_RATE_LIMIT') throw error;
            this.$set(this.results, key, { id, reason: error.message });
          }
          await new Promise(resolve => setTimeout(resolve, 1200));
        }
      } catch (error) {
        if (!signal.aborted) this.error = error.message;
      } finally {
        if (!signal.aborted) {
          this.busy = false;
          this.expiry = setTimeout(() => {
            this.results = {};
            this.matches = [];
            this.started = false;
            this.error = 'A consulta expirou. Calcule o ranking novamente.';
          }, 30 * 60 * 1000);
        }
      }
    },
  },
};
</script>

<style scoped>
.utility { padding: clamp(16px, 3vw, 30px); }
.utility h2 { margin: 5px 0; }
.utility p { color: #aab3c4; line-height: 1.45; }
.utility-head { display: flex; gap: 16px; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; }
.utility-progress { padding: 12px 14px; border-radius: 10px; background: rgba(117, 198, 168, .12); }
.utility-error { padding: 10px; background: rgba(232, 106, 89, .15); }
.utility-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 244px), 1fr)); gap: 12px; }
.utility-board { padding: 14px; border-radius: 12px; background: rgba(153, 163, 190, .08); min-width: 0; }
.ranking-size { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 14px; }
.ranking-size select { color: #e7ecfa; background: #151c2b; border: 1px solid #4d5b72; border-radius: 8px; padding: 8px 12px; font: inherit; }
.ranking-group { margin: 22px 0 10px; }
.utility-board h3, .utility-board h4 { margin: 0; font-size: 1rem; }
.utility-unit { font-size: .85rem; margin: 6px 0 12px; }
.utility-list { list-style: none; padding: 0; margin: 0; }
.utility-list li { display: grid; grid-template-columns: 28px minmax(0,1fr) auto; gap: 8px; align-items: center; padding: 8px 0; border-bottom: 1px solid rgba(153, 163, 190, .16); overflow-wrap: anywhere; }
.utility-list small { display: block; color: #aab3c4; }
.utility-list li.is-reference { background: rgba(134, 223, 185, .12); box-shadow: inset 3px 0 #86dfb9; border-radius: 5px; }
.utility-list li:focus-visible { outline: 2px solid #86dfb9; outline-offset: 2px; }
.utility-score { text-align: right; line-height: 1.2; }
.utility-score small { white-space: nowrap; }
.utility-score .utility-reference, .utility-score .is-ahead { color: #86dfb9; }
.utility-score .is-behind { color: #ff9d9d; }
.utility-diff { font-variant-numeric: tabular-nums; }
.utility-rank,.utility-value { color: #86dfb9; font-variant-numeric: tabular-nums; }
.utility-audit { margin: 14px 0; }
.utility-audit summary { cursor: pointer; }
.utility-audit li { margin: 8px 0; }
.utility-audit a { color: #ff94b5; font-weight: 700; text-decoration: underline; }
.utility-logo { display: block; margin-top: 12px; width: 220px; max-width: 100%; }
button:disabled { opacity: .65; cursor: wait; }
</style>

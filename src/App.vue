<template>
  <div id="app" class="shell">
    <main class="page">
      <div class="topbar">
        <div class="brand-mark">
          <span class="brand-dot"></span>
          <div>
            <strong>CS Match</strong>
            <span>stats desk</span>
          </div>
        </div>

        <div class="topbar-links" aria-label="Atalhos de seção">
          <span>Resumo</span>
          <span>Dados</span>
          <span>{{ demo ? "Demonstração" : "Somente consulta" }}</span>
        </div>
      </div>

      <header class="hero">
        <div class="hero-copy">
          <p class="eyebrow">CS Match Stats</p>
          <h1>Stats Deck</h1>
          <p>{{ demo ? "Dados fictícios para demonstração." : "Estatísticas de partidas de Counter-Strike 2." }}</p>
        </div>

        <div class="hero-meta">
          <div class="meta-chip">
            <span>Visão atual</span>
            <strong>{{ activeViewLabel }}</strong>
          </div>
          <div v-if="!showSpecial" class="meta-chip">
            <span>Tamanho do grupo</span>
            <strong>{{ (showClutches ? clutchGroup : activeGroupSize) || 'Todos' }}</strong>
          </div>
        </div>
      </header>

      <section v-if="!showSpecial" class="card spotlight-card">
        <div class="section-head">
          <div>
            <p class="section-kicker">Destaques</p>
            <h2>Top 3 da visão atual</h2>
            <p class="section-description">
              Leitura rápida dos registros mais fortes do recorte selecionado.
            </p>
          </div>
          <span class="status-pill">{{ spotlightLabel }}</span>
        </div>

        <div v-if="spotlightItems.length" class="spotlight-grid">
          <article v-for="item in spotlightItems" :key="item.rank" class="spotlight-item">
            <span class="spotlight-rank">#{{ item.rank }}</span>
            <div class="spotlight-copy">
              <strong>{{ item.title }}</strong>
              <p>{{ item.subtitle }}</p>
            </div>
            <strong class="spotlight-value">{{ item.value }}</strong>
          </article>
        </div>

        <p v-else class="state-box">Nenhum destaque disponível ainda.</p>
      </section>

      <section class="card toolbar-card">
        <div class="toolbar-head">
          <div>
            <p class="section-kicker">Consulta</p>
            <h2>Selecionar visão</h2>
          </div>
        </div>

        <div class="view-tabs" role="group" aria-label="Visões de estatística">
          <button
            v-for="view in views"
            :key="view.endpoint"
            type="button"
            class="view-tab"
            :class="{ 'is-active': !showSpecial && currentView.endpoint === view.endpoint }"
            :aria-pressed="!showSpecial && currentView.endpoint === view.endpoint"
            @click="buscarDados(view.endpoint)"
          >
            {{ view.label }}
          </button>
          <button type="button" class="view-tab" :class="{ 'is-active': showUtility }" :aria-pressed="showUtility"
            @click="showUtility = true; showDuel = false; showClutches = false">
            Rankings
          </button>
          <button type="button" class="view-tab" :class="{ 'is-active': showDuel }" :aria-pressed="showDuel"
            @click="showDuel = true; showUtility = false; showClutches = false">
            Duelo
          </button>
          <button type="button" class="view-tab"
            :class="{ 'is-active': showClutches }" :aria-pressed="showClutches"
            @click="showClutches = true; showUtility = false; showDuel = false">
            Clutches
          </button>
        </div>
      </section>

      <UtilityRanking v-if="showUtility" />
      <DuelView v-else-if="showDuel" />
      <ClutchRanking v-else-if="showClutches" :group-size="clutchGroup" @group-size="clutchGroup = $event" />
      <template v-else>
      <section class="card filters-card">
        <div class="filters-grid">
          <label class="field" for="match-filter">
            <span>Filtrar resultados</span>
            <input
              id="match-filter"
              v-model="filtro"
              :placeholder="filterPlaceholder"
              type="text"
            />
          </label>

          <label class="field" for="size-filter">
            <span>Tamanho do grupo</span>
            <div class="select-row">
              <select id="size-filter" v-model.number="activeGroupSize">
                <option v-if="isMapsView" :value="0">Todos os tamanhos</option>
                <option :value="2">2</option>
                <option :value="3">3</option>
                <option :value="4">4</option>
                <option :value="5">5</option>
              </select>
              <span class="field-hint">{{ isMapsView && !mapGroupSize ? 'Grupos de 2 a 5 jogadores' : 'Número exato de jogadores do grupo' }}</span>
            </div>
          </label>

          <label v-if="isRecordsView" class="field" for="record-order">
            <span>Recorde por</span>
            <select id="record-order" :value="endpointAtual" @change="buscarDados($event.target.value)">
              <option value="/match/top-kills">Kills na partida</option>
              <option value="/match/top-kda">KDA na partida</option>
            </select>
          </label>
          <label v-else-if="isTotalKillView" class="field" for="player-order">
            <span>Ordenar jogadores por</span>
            <select id="player-order" v-model="playerOrder">
              <option value="totalKills">Total de kills</option>
              <option value="killsPerMatch">Kills por partida</option>
              <option value="kda">KDA geral</option>
              <option value="matchesCount">Partidas</option>
            </select>
          </label>
          <label v-else-if="isMapsView" class="field" for="map-order">
            <span>Ordenar mapas por</span>
            <select id="map-order" v-model="mapOrder">
              <option value="matchesCount">Partidas</option>
              <option value="winRate">Taxa de vitória</option>
            </select>
          </label>
        </div>

        <div class="stats-grid">
          <article class="stat-card">
            <span>Resultados</span>
            <strong>{{ loading ? '...' : dadosFiltrados.length }}</strong>
          </article>
          <article class="stat-card">
            <span>Fonte</span>
            <strong>{{ demo ? 'Demonstração' : 'Steam' }}</strong>
          </article>
          <article class="stat-card">
            <span>Busca</span>
            <strong>{{ filtro ? 'Ativa' : 'Livre' }}</strong>
          </article>
        </div>
      </section>

      <section class="card results-card">
        <div class="section-head">
          <div>
            <p class="section-kicker">Resultados</p>
            <h2>{{ activeViewLabel }}</h2>
            <p class="section-description">{{ viewDescription }}</p>
          </div>
          <span class="status-pill" :class="{ 'is-loading': loading }">
            {{ loading ? 'Carregando...' : `${dadosFiltrados.length} itens` }}
          </span>
        </div>

        <p v-if="errorMessage" class="inline-feedback error">
          {{ errorMessage }}
        </p>

        <p v-else-if="loading" class="state-box">Carregando dados...</p>

        <p v-else-if="!dadosFiltrados.length" class="state-box empty">
          Nenhum resultado para este filtro.
          <button v-if="filtro" class="text-button" type="button" @click="filtro = ''">
            Limpar filtro
          </button>
        </p>

        <div v-else class="table-wrap">
          <table class="stats-table">
            <thead>
              <tr>
                <th
                  v-for="column in tableColumns"
                  :key="column.key"
                  :class="['col-' + column.align]"
                >
                  {{ column.label }}
                </th>
              </tr>
            </thead>
            <tbody>
              <template v-for="item in displayRows">
                <tr v-if="item.type === 'separator'" :key="item.key" class="match-separator">
                  <td :colspan="tableColumns.length">
                    <span>{{ item.label }}</span>
                  </td>
                </tr>

                <tr v-else :key="item.key" :class="rowClasses(item.row)">
                  <td
                    v-for="column in tableColumns"
                    :key="column.key"
                    :class="['col-' + column.align]"
                  >
                    {{ formatCell(item.row, column.key) }}
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
      </section>
      </template>
    </main>
  </div>
</template>

<script>
import { readStats } from './stats';
import UtilityRanking from './UtilityRanking.vue';
import DuelView from './DuelView.vue';
import ClutchRanking from './ClutchRanking.vue';
import { dateSortValue, isLocalMatchDate } from './match-date.mjs';
export default {
  components: { UtilityRanking, DuelView, ClutchRanking },
  data() {
    return {
      views: [
        {
          label: 'Partidas',
          endpoint: '/match',
          description: 'Visão geral consolidada das partidas.',
        },
        {
          label: 'Recordes',
          endpoint: '/match/top-kills',
          description: 'Melhores atuações em uma única partida. Alterne entre kills e KDA.',
        },
        {
          label: 'Jogadores',
          endpoint: '/match/total-kill',
          description: 'Totais e médias no histórico do grupo. Compare volume de jogo e kills por partida.',
        },
        {
          label: 'Mapas',
          endpoint: '/match/maps',
          description: 'Resultados do grupo por mapa. A taxa de vitória divide as vitórias por todas as partidas, incluindo empates.',
        },
      ],


      dados: [],
      showUtility: false,
      showDuel: false,
      showClutches: false,
      clutchGroup: 0,
      filtro: '',
      tamanhoEstatistica: 5,
      endpointAtual: '/match',
      loading: false,
      demo: true,
      requestVersion: 0,
      playerOrder: 'totalKills',
      mapOrder: 'matchesCount',
      mapGroupSize: 0,

      errorMessage: '',


    };
  },
  mounted() {
    this.buscarDados(this.endpointAtual);
  },
  computed: {
    currentView() {
      const endpoint = this.isRecordsView ? '/match/top-kills' : this.endpointAtual;
      return this.views.find((view) => view.endpoint === endpoint) || this.views[0];
    },
    activeGroupSize: {
      get() { return this.isMapsView ? this.mapGroupSize : this.tamanhoEstatistica; },
      set(value) {
        if (this.isMapsView) this.mapGroupSize = value;
        else this.tamanhoEstatistica = value;
      },
    },
    isRecordsView() {
      return ['/match/top-kills', '/match/top-kda'].includes(this.endpointAtual);
    },
    isDefaultView() {
      return this.endpointAtual === '/match';
    },
    showSpecial() { return this.showUtility || this.showDuel || this.showClutches; },
    activeViewLabel() {
      return this.showClutches ? 'Clutches' : this.showDuel ? 'Duelo' : this.showUtility ? 'Rankings' : this.currentView.label;
    },
    viewDescription() {
      return this.currentView.description;
    },
    spotlightLabel() {
      if (this.isMapsView) {
        return this.mapOrder === 'winRate' ? 'Taxa de vitória' : 'Mapas mais jogados';
      }

      if (this.isTotalKillView) {
        return { totalKills: 'Total de kills', killsPerMatch: 'Kills por partida', kda: 'KDA geral', matchesCount: 'Partidas' }[this.playerOrder];
      }

      if (this.isRecordsView) return this.endpointAtual === '/match/top-kda' ? 'KDA na partida' : 'Kills na partida';
      return 'Desempenho geral';
    },
    isMapsView() {
      return this.endpointAtual === '/match/maps';
    },
    isTotalKillView() {
      return this.endpointAtual === '/match/total-kill';
    },
    filterPlaceholder() {
      return this.isMapsView ? 'Filtrar por mapa...' : 'Filtrar por jogador...';
    },
    dadosFiltrados() {
      const term = this.filtro.toLowerCase();

      if (this.isMapsView) {
        const rows = this.dados.filter((j) => j.map && j.map.toLowerCase().includes(term));
        return this.mapOrder === 'winRate' ? this.sortByMetric(rows, this.mapOrder) : rows;
      }

      const rows = this.dados.filter((j) => j.player && j.player.toLowerCase().includes(term));
      return this.isTotalKillView ? this.sortByMetric(rows, this.playerOrder) : rows;
    },
    displayRows() {
      if (!this.isDefaultView) {
        return this.dadosFiltrados.map((row, index) => ({
          type: 'row',
          key: row.id || `${row.player || row.map || 'row'}-${index}`,
          row,
        }));
      }

      const rows = [];
      const sortedRows = [...this.dadosFiltrados].sort((a, b) => {
        return this.getDateSortValue(b.date) - this.getDateSortValue(a.date);
      });
      let lastGroupKey = '';

      sortedRows.forEach((row, index) => {
        const groupKey = this.getMatchGroupKey(row.date, index);

        if (groupKey !== lastGroupKey) {
          rows.push({
            type: 'separator',
            key: `separator-${groupKey || index}`,
            label: this.formatMatchSeparator(row),
          });
          lastGroupKey = groupKey;
        }

        rows.push({
          type: 'row',
          key: row.id || `${row.player || row.map || 'row'}-${index}`,
          row,
        });
      });

      return rows;
    },
    spotlightItems() {
      const metricKey = this.getSpotlightMetricKey();

      return [...this.dadosFiltrados]
        .map((row, index) => {
          const metric = this.metricValue(row, metricKey);

          return {
            row,
            index,
            metric: Number.isFinite(metric) ? metric : null,
          };
        })
        .filter((entry) => entry.metric !== null)
        .sort((a, b) => b.metric - a.metric)
        .slice(0, 3)
        .map((entry, rankIndex) => ({
          rank: rankIndex + 1,
          title: this.getSpotlightTitle(entry.row, entry.index),
          subtitle: this.getSpotlightSubtitle(entry.row),
          value: metricKey === 'winRate' ? this.formatPercent(entry.metric) : this.formatSpotlightValue(entry.metric),
        }));
    },
    hasKdaColumn() {
      return (
        !this.isMapsView &&
        !this.isTotalKillView &&
        this.dados.some((item) => item.kda !== undefined)
      );
    },
    hasValidPlayersColumn() {
      return !this.isMapsView && this.dados.some((item) => item.validPlayersCount !== undefined);
    },
    hasMatchScoreColumn() {
      return !this.isMapsView && this.dados.some((item) => this.getMatchScore(item) !== '—');
    },
    tableColumns() {
      if (this.isMapsView) {
        return [
          { key: 'map', label: 'Mapa', align: 'left' },
          { key: 'matchesCount', label: 'Partidas', align: 'right' },
          { key: 'victories', label: 'Vitórias', align: 'right' },
          { key: 'defeats', label: 'Derrotas', align: 'right' },
          { key: 'draws', label: 'Empates', align: 'right' },
          { key: 'winRate', label: 'Taxa de vitória', align: 'right' },
        ];
      }

      if (this.isTotalKillView) {
        return [
          { key: 'player', label: 'Jogador', align: 'left' },
          { key: 'totalKills', label: 'Total de kills', align: 'right' },
          { key: 'killsPerMatch', label: 'Kills por partida', align: 'right' },
          { key: 'kda', label: 'KDA geral', align: 'right' },
          { key: 'matchesCount', label: 'Partidas', align: 'right' },
        ];
      }

      const columns = [
        { key: 'player', label: 'Jogador', align: 'left' },
        { key: 'kills', label: 'Kills', align: 'right' },
        { key: 'assists', label: 'Assists', align: 'right' },
        { key: 'deaths', label: 'Deaths', align: 'right' },
      ];

      if (this.hasKdaColumn) {
        columns.push({ key: 'kda', label: 'KDA', align: 'right' });
      }

      columns.push(
        { key: 'score', label: 'Score', align: 'right' },
        { key: 'map', label: 'Mapa', align: 'left' },
        { key: 'date', label: 'Data', align: 'left' }
      );

      if (this.hasMatchScoreColumn) {
        columns.push({ key: 'matchScore', label: 'Placar', align: 'right' });
      } else if (this.hasValidPlayersColumn) {
        columns.push({ key: 'validPlayersCount', label: 'Válidos', align: 'right' });
      }

      return columns;
    },
  },
  watch: {
    tamanhoEstatistica() {
      this.buscarDados(this.endpointAtual);
    },
    mapGroupSize() {
      this.buscarDados(this.endpointAtual);
    },
  },
  methods: {
    normalizeError(error) {
      if (!error) {
        return 'Erro desconhecido.';
      }

      if (error.response && error.response.data) {
        if (typeof error.response.data === 'string') {
          return error.response.data;
        }

        if (error.response.data.message) {
          return error.response.data.message;
        }
      }

      return error.message || String(error);
    },

    async buscarDados(endpoint) {
      this.showUtility = false;
      this.showDuel = false;
      this.showClutches = false;
      this.endpointAtual = endpoint;
      this.loading = true;
      this.errorMessage = '';
      const requestVersion = ++this.requestVersion;
      try {
        const result = await readStats(endpoint, this.activeGroupSize);
        if (requestVersion !== this.requestVersion) return;
        this.dados = result.rows;
        this.demo = result.demo;
      } catch (error) {
        if (requestVersion !== this.requestVersion) return;
        this.dados = [];
        this.errorMessage = `Erro ao carregar estatísticas: ${this.normalizeError(error)}`;
      } finally {
        if (requestVersion === this.requestVersion) this.loading = false;
      }
    },

    formatDate(value) {
      if (isLocalMatchDate(value)) return value;
      if (!value) {
        return '';
      }

      const date = new Date(value);

      if (Number.isNaN(date.getTime())) {
        return value;
      }

      return new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(date);
    },

    metricValue(row, key) {
      let raw = key === 'totalKills' || key === 'killsPerMatch' ? this.getTotalKills(row) : row[key];
      if (key === 'winRate') raw = row.victories;
      const value = raw === null || raw === undefined || raw === '' ? NaN : Number(raw);
      if (!Number.isFinite(value)) return null;
      if (key !== 'killsPerMatch' && key !== 'winRate') return value;
      const count = Number(row.matchesCount);
      return count > 0 ? (key === 'winRate' ? 100 : 1) * value / count : null;
    },

    sortByMetric(rows, key) {
      const score = row => { const value = this.metricValue(row, key); return value === null ? -Infinity : value; };
      return [...rows].sort((a,b) =>
        score(b) - score(a) ||
        (Number(b.matchesCount) || 0) - (Number(a.matchesCount) || 0));
    },

    formatPercent(value) {
      return value === null ? '-' : new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(value) + '%';
    },

    formatCell(row, key) {
      if (key === 'killsPerMatch') {
        const average = this.metricValue(row, key);
        return average === null ? '-' : new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(average);
      }
      if (key === 'winRate') return this.formatPercent(this.metricValue(row, key));
      const value = row && row[key];

      if (value === undefined || value === null || value === '') {
        if (key === 'totalKills') {
          return this.getTotalKills(row);
        }

        if (key === 'matchScore') {
          return this.getMatchScore(row);
        }

        return '—';
      }

      if (key === 'date') {
        return this.formatDate(value);
      }

      return value;
    },

    getMatchGroupKey(value, fallbackIndex) {
      if (isLocalMatchDate(value)) return value;
      if (!value) {
        return `no-date-${fallbackIndex}`;
      }

      const date = new Date(value);

      if (Number.isNaN(date.getTime())) {
        return String(value);
      }

      return this.formatDate(date);
    },

    getDateSortValue: dateSortValue,

    formatMatchSeparator(row) {
      const formatted = this.formatDate(row && row.date);
      const matchScore = this.getMatchScore(row);

      if (formatted && matchScore !== '—') {
        return `Partida - ${formatted} • Placar ${matchScore}`;
      }

      return formatted ? `Partida - ${formatted}` : 'Partida';
    },

    getTotalKills(row) {
      if (!row) {
        return '—';
      }

      const candidate =
        row.totalKills !== undefined && row.totalKills !== null
          ? row.totalKills
          : row.totalKill !== undefined && row.totalKill !== null
            ? row.totalKill
            : row.total_kills !== undefined && row.total_kills !== null
              ? row.total_kills
              : row.kills !== undefined && row.kills !== null
                ? row.kills
                : row.kill !== undefined && row.kill !== null
                  ? row.kill
                  : row.killsCount;

      if (candidate === undefined || candidate === null || candidate === '') {
        return '—';
      }

      return candidate;
    },

    getMatchScore(row) {
      if (!row) {
        return '—';
      }

      const pairs = [
        [row.finalScoreA, row.finalScoreB],
        [row.homeScore, row.awayScore],
        [row.teamAScore, row.teamBScore],
        [row.scoreA, row.scoreB],
        [row.ctScore, row.tScore],
      ];

      for (let i = 0; i < pairs.length; i += 1) {
        const left = pairs[i][0];
        const right = pairs[i][1];

        if (left !== undefined && left !== null && right !== undefined && right !== null) {
          return `${left}-${right}`;
        }
      }

      const flat =
        row.finalScore ||
        row.final_score ||
        row.matchScore ||
        row.match_score ||
        row.scoreFinal ||
        row.score_final;

      if (flat !== undefined && flat !== null && flat !== '') {
        return flat;
      }

      return '—';
    },

    getSpotlightMetricKey() {
      if (this.isMapsView) {
        return this.mapOrder;
      }

      if (this.isTotalKillView) {
        return this.playerOrder;
      }

      if (this.endpointAtual === '/match/top-kda') {
        return 'kda';
      }

      return 'kills';
    },

    getSpotlightTitle(row, fallbackIndex) {
      return row.player || row.map || row.team || `Registro ${fallbackIndex + 1}`;
    },

    getSpotlightSubtitle(row) {
      if (this.isMapsView) {
        return `${row.victories || 0} vitórias, ${row.defeats || 0} derrotas`;
      }

      if (this.isTotalKillView) {
        return `${row.matchesCount || 0} partidas`;
      }

      return `${row.map || 'Sem mapa'} • ${row.matchesCount || row.score || 'sem volume'}`;
    },

    formatSpotlightValue(value) {
      if (value === undefined || value === null) {
        return '—';
      }

      return Number.isInteger(value) ? String(value) : value.toFixed(2);
    },

    rowClasses(row) {
      if (!this.isMapsView) {
        return '';
      }

      const victories = Number(row.victories) || 0;
      const defeats = Number(row.defeats) || 0;

      if (victories > defeats) {
        return 'row-positive';
      }

      if (defeats > victories) {
        return 'row-negative';
      }

      return 'row-neutral';
    },
  },
};
</script>

<style>
* {
  box-sizing: border-box;
}

html,
body {
  min-height: 100%;
}

body {
  margin: 0;
  background:
    radial-gradient(circle at top, rgba(0, 215, 255, 0.16), transparent 32%),
    linear-gradient(180deg, #0b0f14 0%, #05070a 100%);
  color: #e8edf4;
}

button,
input,
select,
textarea {
  font: inherit;
}

#app {
  min-height: 100vh;
  font-family:
    Inter,
    ui-sans-serif,
    system-ui,
    -apple-system,
    BlinkMacSystemFont,
    'Segoe UI',
    sans-serif;
}

.page {
  max-width: 1240px;
  margin: 0 auto;
  padding: 32px 20px 48px;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 22px;
  padding-bottom: 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.09);
}

.brand-mark {
  display: flex;
  align-items: center;
  gap: 12px;
}

.brand-mark strong {
  display: block;
  font-size: 1rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.brand-mark span,
.topbar-links span {
  color: #8f9bad;
  font-size: 0.8rem;
  text-transform: uppercase;
  letter-spacing: 0.14em;
}

.brand-dot {
  width: 12px;
  height: 12px;
  border-radius: 999px;
  background: linear-gradient(180deg, #00e5ff 0%, #00b7ff 100%);
  box-shadow: 0 0 0 6px rgba(0, 215, 255, 0.16);
}

.topbar-links {
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.hero {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(280px, 0.85fr);
  gap: 20px;
  align-items: end;
  margin-bottom: 20px;
}

.hero-copy {
  padding: 8px 2px;
}

.spotlight-card {
  padding: 20px;
  margin-top: 16px;
}

.spotlight-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.spotlight-item {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 12px;
  align-items: center;
  padding: 14px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.spotlight-rank {
  color: #00e5ff;
  font-weight: 700;
}

.spotlight-copy strong {
  display: block;
  font-size: 1rem;
  color: #f5f7fb;
}

.spotlight-copy p {
  margin: 4px 0 0;
  color: #8f9bad;
  font-size: 0.88rem;
  line-height: 1.45;
}

.spotlight-value {
  font-size: 1.05rem;
  color: #f5f7fb;
}

.eyebrow,
.section-kicker {
  margin: 0 0 8px;
  color: #00e5ff;
  text-transform: uppercase;
  letter-spacing: 0.16em;
  font-size: 0.72rem;
  font-weight: 700;
}

.hero h1 {
  margin: 0;
  font-size: clamp(2rem, 4vw, 3.5rem);
  line-height: 0.98;
  max-width: 12ch;
}

.hero-copy p {
  margin: 14px 0 0;
  max-width: 62ch;
  color: #aab4c3;
  line-height: 1.6;
}

.hero-meta {
  display: flex;
  gap: 12px;
  justify-content: flex-end;
  flex-wrap: wrap;
}

.meta-chip {
  min-width: 148px;
  padding: 14px 16px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  background: rgba(16, 22, 31, 0.78);
  backdrop-filter: blur(14px);
}

.meta-chip span,
.stat-card span,
.field-hint,
.section-description {
  color: #8f9bad;
  font-size: 0.92rem;
}

.meta-chip strong,
.stat-card strong {
  display: block;
  margin-top: 6px;
  font-size: 1.05rem;
  color: #f5f7fb;
}

.card {
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 20px;
  background: rgba(13, 18, 25, 0.9);
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.28);
}

.toolbar-card,
.import-card,
.filters-card,
.results-card {
  padding: 20px;
  margin-top: 16px;
}

.toolbar-head,
.section-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.toolbar-head h2,
.section-head h2 {
  margin: 0;
  font-size: 1.25rem;
}

.view-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.view-tab,
.btn,
.text-button {
  border: 0;
  cursor: pointer;
  transition:
    transform 0.18s ease,
    background 0.18s ease,
    color 0.18s ease,
    opacity 0.18s ease;
}

.view-tab {
  padding: 10px 14px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.04);
  color: #b8c2d0;
}

.view-tab:hover,
.btn:hover,
.text-button:hover {
  transform: translateY(-1px);
}

.view-tab.is-active {
  background: linear-gradient(180deg, #00e5ff 0%, #79f4ff 100%);
  color: #11161d;
  font-weight: 700;
}

.btn {
  padding: 10px 14px;
  border-radius: 12px;
}

.btn-primary {
  background: linear-gradient(180deg, #00e5ff 0%, #79f4ff 100%);
  color: #11161d;
  font-weight: 700;
}

.btn-secondary {
  background: rgba(255, 255, 255, 0.06);
  color: #e8edf4;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.filters-grid,
.stats-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.stats-grid {
  margin-top: 18px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.field > span {
  font-size: 0.92rem;
  color: #d7deea;
}

.field input,
.field select,
.field textarea {
  width: 100%;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 14px;
  background: #0e131a;
  color: #f5f7fb;
}

.field input,
.field select {
  min-height: 46px;
  padding: 0 14px;
}

.field textarea {
  min-height: 180px;
  padding: 14px;
  resize: vertical;
}

.field input::placeholder,
.field textarea::placeholder {
  color: #758196;
}

.select-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.stat-card {
  padding: 16px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.status-pill {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 34px;
  padding: 0 12px;
  border-radius: 999px;
  background: rgba(0, 215, 255, 0.14);
  color: #8befff;
  font-size: 0.84rem;
  white-space: nowrap;
}

.status-pill.is-loading {
  background: rgba(255, 255, 255, 0.08);
  color: #d7deea;
}

.import-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 12px;
}

.inline-feedback {
  margin: 12px 0 0;
  color: #bfe8c9;
}

.inline-feedback.error {
  color: #ffb3b3;
}

.state-box {
  margin: 0;
  padding: 18px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.04);
  color: #d7deea;
}

.state-box.empty {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.text-button {
  padding: 0;
  background: transparent;
  color: #00e5ff;
}

.table-wrap {
  overflow-x: auto;
  margin-top: 4px;
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, 0.06);
}

.stats-table {
  width: 100%;
  border-collapse: collapse;
  min-width: 760px;
}

.stats-table thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: #111822;
  color: #dce4ef;
  font-size: 0.8rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
}

.stats-table th,
.stats-table td {
  padding: 14px 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.stats-table tbody tr {
  background: rgba(255, 255, 255, 0.01);
}

.stats-table tbody tr:nth-child(2n) {
  background: rgba(255, 255, 255, 0.03);
}

.stats-table tbody tr:hover {
  background: rgba(0, 215, 255, 0.08);
}

.match-separator td {
  padding: 18px 16px 10px;
  background: transparent !important;
  border-bottom: 0;
}

.match-separator td span {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  color: #00e5ff;
  font-size: 0.8rem;
  text-transform: uppercase;
  letter-spacing: 0.14em;
}

.match-separator td span::before,
.match-separator td span::after {
  content: '';
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, rgba(0, 229, 255, 0.5), rgba(255, 255, 255, 0.08));
}

.match-separator td span::after {
  background: linear-gradient(90deg, rgba(255, 255, 255, 0.08), rgba(0, 229, 255, 0.5));
}

.stats-table tbody tr.row-positive {
  background: rgba(0, 215, 255, 0.1);
}

.stats-table tbody tr.row-positive:hover {
  background: rgba(0, 215, 255, 0.18);
}

.stats-table tbody tr.row-negative {
  background: rgba(239, 83, 80, 0.09);
}

.stats-table tbody tr.row-negative:hover {
  background: rgba(239, 83, 80, 0.16);
}

.stats-table tbody tr.row-neutral {
  background: rgba(255, 255, 255, 0.03);
}

.col-right {
  text-align: right;
}

.col-left {
  text-align: left;
}

.section-description {
  margin: 8px 0 0;
  line-height: 1.5;
}

@media (max-width: 960px) {
  .topbar,
  .hero,
  .filters-grid,
  .stats-grid {
    grid-template-columns: 1fr;
  }

  .toolbar-head,
  .section-head,
  .import-actions {
    flex-direction: column;
    align-items: stretch;
  }

  .topbar {
    flex-direction: column;
    align-items: flex-start;
  }

  .topbar-links {
    justify-content: flex-start;
  }

  .spotlight-grid {
    grid-template-columns: 1fr;
  }

  .status-pill {
    align-self: flex-start;
  }
}

@media (max-width: 640px) {
  .page {
    padding-inline: 14px;
    padding-top: 20px;
  }

  .toolbar-card,
  .import-card,
  .filters-card,
  .results-card {
    padding: 16px;
  }

  .view-tabs {
    gap: 8px;
  }

  .view-tab {
    width: 100%;
  }

  .spotlight-item {
    grid-template-columns: auto 1fr;
  }

  .spotlight-value {
    grid-column: 2;
    justify-self: start;
  }
}
.match-detail-toggle { margin-left: .75rem; }
.stats-table td.match-detail-cell { padding: 0; }
</style>

<template>
  <section class="card clutch-card" aria-labelledby="clutch-title">
    <div class="clutch-head">
      <div>
        <p class="section-kicker">Stats Deck · {{ archive === 'old' ? 'CS:GO histórico' : 'Premier' }}</p>
        <h2 id="clutch-title">Clutches</h2>
        <p class="section-description">Quando só sobrou você. Veja quem virou, perdeu ou saiu vivo.</p>
      </div>
      <span class="status-pill">Fonte: demos do {{ archive === 'old' ? 'CS:GO' : 'CS2' }}</span>
    </div>
    <div class="view-tabs" role="group" aria-label="Base de clutches">
      <button type="button" class="view-tab" :class="{ 'is-active': archive === 'current' }"
        :aria-pressed="archive === 'current'" @click="selectArchive('current')">Atual</button>
      <button type="button" class="view-tab" :class="{ 'is-active': archive === 'old' }"
        :aria-pressed="archive === 'old'" @click="selectArchive('old')">Old</button>
    </div>
    <p v-if="archive === 'old'" class="section-description old-note">Arquivo histórico de CS:GO</p>
    <label class="field clutch-filter">
      <span>Tamanho do grupo</span>
      <select :value="groupSize" @change="$emit('group-size', Number($event.target.value))">
        <option :value="0">Todos os tamanhos</option>
        <option v-for="n in [2,3,4,5]" :key="n" :value="n">{{ n }} jogadores</option>
      </select>
    </label>
    <p v-if="loading" class="state-box" role="status">Carregando as demos…</p>
    <p v-else-if="error" class="state-box" role="alert">{{ error }}</p>
    <p v-else-if="!summary.matchCount" class="state-box" role="status">Sem demos para esse tamanho de grupo. Sem dados não é zero.</p>
    <template v-else>
      <div class="clutch-totals" aria-live="polite">
        <span><strong>{{ summary.matchCount }}</strong> {{ summary.matchCount === 1 ? 'partida com demo' : 'partidas com demo' }}</span>
        <span><strong>{{ summary.playerCount }}</strong> jogadores</span>
        <span><strong>{{ summary.attempts }}</strong> situações de clutch</span>
      </div>
      <div class="clutch-grid">
        <article v-for="board in categories" :key="board.key" class="clutch-board" :class="board.key">
          <div class="clutch-board-head">
            <h3>{{ board.title }}</h3>
            <strong class="clutch-total">{{ summary.totals[board.key] }}</strong>
          </div>
          <ol v-if="summary.boards[board.key].length">
            <li v-for="row in summary.boards[board.key]" :key="row.name" class="clutch-row">
              <span class="clutch-position">#{{ row.place }}</span>
              <div><strong>{{ row.name }}</strong><small>{{ row.matches }} {{ row.matches === 1 ? 'partida' : 'partidas' }}</small></div>
              <span class="clutch-count"><strong>{{ row[board.key] }}</strong> de {{ row.attempts }}</span>
            </li>
          </ol>
          <p v-else class="clutch-empty">Nenhum registro nesse recorte.</p>
        </article>
      </div>
    </template>
    <p class="clutch-note">Um clutch é uma situação de 1 contra 1 ou mais. Conta como vitória se o lado do jogador ganha o round; derrota se perde e o jogador morre; save se perde e o jogador sobrevive. “De” indica todas as situações do jogador no filtro.</p>
  </section>
</template>

<script>
import { summarizeClutches } from './demo-clutches.mjs';

export default {
  props: { groupSize: { type: Number, required: true } },
  data: () => ({
    loading: true, error: '', data: {matches: []}, archive: 'current', requestId: 0,
    categories: [{key:'wins',title:'Mais clutches ganhos'}, {key:'losses',title:'Mais clutches perdidos'}, {key:'saves',title:'Mais saves'}],
  }),
  computed: { summary() { return summarizeClutches(this.data, this.groupSize); } },
  mounted() { this.selectArchive('current'); },
  methods: {
    async selectArchive(archive) {
      const requestId = ++this.requestId;
      this.archive = archive;
      this.loading = true;
      this.error = '';
      this.data = {matches: []};
    try {
      const response = await fetch(new URL(archive === 'old' ? 'data/clutches-old.json' : 'data/clutches.json', document.baseURI), { cache: 'no-store' });
      if (!response.ok) throw new Error('Unable to read local data');
      const data = await response.json();
      summarizeClutches(data);
      if (requestId === this.requestId) this.data = data;
    } catch {
      if (requestId === this.requestId) this.error = 'Não foi possível carregar as estatísticas das demos.';
    } finally {
      if (requestId === this.requestId) this.loading = false;
    }
    },
  },
};
</script>

<style scoped>
.old-note{margin-top:10px;line-height:1.6}.clutch-card{padding:clamp(16px,3vw,26px);margin-top:16px}
.clutch-head,.clutch-board-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
.clutch-head{flex-wrap:wrap}
.clutch-head h2,.clutch-board h3{margin:4px 0}
.clutch-filter{margin:18px 0 14px;max-width:260px}
.clutch-totals{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:18px}
.clutch-totals span{padding:7px 11px;border:1px solid rgba(138,166,198,.25);border-radius:8px}
.clutch-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.clutch-board{border:1px solid rgba(138,166,198,.24);border-top:3px solid var(--clutch-accent);border-radius:12px;padding:12px;background:rgba(105,128,160,.07)}
.wins{--clutch-accent:#55d7a3}.losses{--clutch-accent:#ffa59d}.saves{--clutch-accent:#ffd381}
.clutch-board h3{font-size:1rem}
.clutch-total,.clutch-count strong{color:var(--clutch-accent)}
.clutch-board ol{list-style:none;padding:0;margin:9px 0 0}
.clutch-row{display:grid;grid-template-columns:2em minmax(0,1fr) auto;gap:6px;align-items:center;padding:9px 0;border-top:1px solid rgba(138,166,198,.19);overflow-wrap:anywhere}
.clutch-position,.clutch-row small,.clutch-note,.clutch-empty{opacity:.82}
.clutch-row small{display:block;font-size:.74rem}
.clutch-count{white-space:nowrap}
.clutch-note{margin:16px 0 0;font-size:.86rem;line-height:1.55}
@media(max-width:850px){.clutch-grid{grid-template-columns:1fr}}
</style>
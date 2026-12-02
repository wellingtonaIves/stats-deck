<template>
  <section class="match-detail" aria-label="Detalhes da partida de Competitivo Especial" @keydown.esc="$emit('close')">
    <header class="detail-head">
      <div><p class="section-kicker">Competitivo Especial</p><h3>{{ match.map }} · {{ match.matchScore }}</h3><p>{{ match.date }} · {{ match.players.length }} jogadores do grupo</p></div>
      <button type="button" class="text-button" @click="$emit('close')">Fechar detalhes</button>
    </header>
    <form v-if="!known" class="detail-form" @submit.prevent="openLink">
      <label class="field"><span>Link da partida no Leetify</span>
        <input v-model.trim="link" type="text" placeholder="Cole o link dos detalhes ou o ID" />
      </label>
      <button type="submit" class="btn btn-secondary" :disabled="loading || !link">Consultar</button>
    </form>
    <p v-if="loading" role="status">Consultando o Leetify…</p>
    <p v-if="error" class="inline-feedback error" role="alert">{{ error }}
      <button v-if="known" class="text-button" type="button" @click="load(known)">Tentar novamente</button>
    </p>
    <template v-if="rows.length">
      <div class="detail-attribution">
        <a href="https://leetify.com/" target="_blank" rel="noopener noreferrer"><img :src="badge" alt="Data Provided by Leetify" /></a>
        <a :href="original" target="_blank" rel="noopener noreferrer">View on Leetify</a>
      </div>
      <div class="table-wrap detail-table"><table class="stats-table">
        <thead><tr><th scope="col">Jogador</th><th v-for="f in summary" :key="f[0]" scope="col">{{ f[1] }}</th></tr></thead>
        <tbody><tr v-for="(row,i) in rows" :key="row.name">
          <th scope="row"><button type="button" class="text-button" :aria-pressed="selected === i" @click="selected = i">{{ row.name }}</button></th>
          <td v-for="f in summary" :key="f[0]">{{ format(row[f[0]], f[2]) }}</td>
        </tr></tbody>
      </table></div>
      <label class="field detail-player"><span>Métricas completas do jogador</span>
        <select v-model.number="selected"><option v-for="(row,i) in rows" :key="row.name" :value="i">{{ row.name }}</option></select>
      </label>
      <div class="detail-metrics">
        <section v-for="group in groups" :key="group.title">
          <h4>{{ group.title }}</h4>
          <dl><div v-for="f in group.fields" :key="f[0]"><dt>{{ f[1] }}</dt><dd>{{ format(rows[selected][f[0]], f[2]) }}</dd></div></dl>
        </section>
      </div>
      <p class="detail-note">Clutches: não informados pela API pública. <a :href="original.replace(/details-general$/, 'details-clutches')" target="_blank" rel="noopener noreferrer">Ver clutches no Leetify</a>. Tempo até causar dano não é um teste de reflexo.</p>
    </template>
  </section>
</template>

<script>
import { formatMetric, loadLeetifyMatch, matchKey, metricGroups, parseMatchLink, sourceLink, verifiedLinks } from './leetify.mjs';
export default {
  props: { match: { type: Object, required: true } },
  data() {
    return {
      badge: new URL('leetify-attribution.png', document.baseURI).href,
      link: '', original: '', rows: [], selected: 0, loading: false, error: '',
      groups: metricGroups,
      summary: [
        ['dpr','ADR','integer'],['total_hs_kills','Kills HS'],['accuracy','Precisão','percentage'],
        ['reaction_time','Tempo até dano','time'],['flash_assist','Assist. flash'],
        ['trade_kills_succeed','Trades'],['multi3k','3K'],['multi4k','4K'],['multi5k','5K'],
        ['leetify_rating','Leetify Rating','rating'],
      ],
    };
  },
  computed: { known() { return verifiedLinks[matchKey(this.match)] || ''; } },
  mounted() { if (this.known) this.load(this.known); },
  beforeDestroy() { this._request && this._request.abort(); },
  methods: {
    format: formatMetric,
    openLink() {
      const id = parseMatchLink(this.link);
      if (!id) { this.error = 'Cole um link de partida válido do Leetify ou o ID da partida.'; return; }
      this.load(id);
    },
    async load(id) {
      if (this._request) this._request.abort();
      const request = new AbortController();
      this._request = request;
      const timer = setTimeout(() => request.abort(), 10000);
      this.loading = true;
      this.error = '';
      this.rows = [];
      this.selected = 0;
      try {
        const rows = await loadLeetifyMatch(id, this.match, request.signal);
        if (this._request !== request || request.signal.aborted) return;
        this.rows = rows;
        this.original = sourceLink(id);
      } catch (e) {
        if (this._request === request && !this._isDestroyed && !this._isBeingDestroyed)
          this.error = request.signal.aborted ? 'A consulta demorou demais. Tente novamente.' :
            (e instanceof TypeError ? 'Não consegui acessar o Leetify. Tente novamente.' : e.message);
      } finally {
        clearTimeout(timer);
        if (this._request === request && !this._isDestroyed && !this._isBeingDestroyed) this.loading = false;
      }
    },
  },
};
</script>

<style scoped>
.match-detail { padding: 1rem; background: #121923; color: #e7edf6; white-space: normal; text-align:left }
.detail-head, .detail-attribution, .detail-form { display:flex; align-items:center; justify-content:space-between; gap:1rem; flex-wrap:wrap; margin-bottom:1rem }
.detail-head h3, .detail-head p { margin:0.2rem 0 }
.detail-form { justify-content:flex-start; align-items:end }
.detail-form .field { flex:1 1 18rem }
.detail-attribution { justify-content:flex-start }
.detail-attribution img { display:block; max-width:170px; max-height:40px; object-fit:contain }
.detail-attribution a { color:#ff91ae; text-decoration:underline }
.detail-table, .detail-player { margin-bottom:1rem }
.detail-metrics { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr)); gap:.7rem }
.detail-metrics section { border:1px solid #2d3849; border-radius:.7rem; padding:.7rem }
.detail-metrics h4 { margin:0 0 .5rem }
.detail-metrics dl { margin:0 }
.detail-metrics dl div { display:flex; gap:.7rem; justify-content:space-between; padding:.25rem 0; border-top:1px solid #253143 }
.detail-metrics dd { margin:0; font-variant-numeric:tabular-nums }
.detail-note a { color:#ff91ae; text-decoration:underline }
.detail-note { color:#b8c3d4; margin-bottom:0 }
</style>

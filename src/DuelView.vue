<template>
  <section class="card duel" aria-labelledby="duel-title">
    <p class="section-kicker">Competitivo Especial</p>
    <h2 id="duel-title">Duelo</h2>
    <p>Compare dois jogadores nas mesmas partidas. Uma métrica só usa partidas com dados dos dois.</p>
    <div class="duel-controls">
      <label>Jogador 1
        <select v-model="left">
          <option disabled value="">Selecione</option>
          <option v-for="name in names" :key="name" :value="name" :disabled="name === right">{{ name }}</option>
        </select>
      </label>
      <label>Jogador 2
        <select v-model="right">
          <option disabled value="">Selecione</option>
          <option v-for="name in names" :key="name" :value="name" :disabled="name === left">{{ name }}</option>
        </select>
      </label>
      <label>Tamanho do grupo
        <select v-model.number="size">
          <option :value="0">Todos</option>
          <option v-for="n in sizes" :key="n" :value="n">{{ n }} jogadores</option>
        </select>
      </label>
    </div>
    <p v-if="loading" role="status">Carregando histórico local…</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <template v-if="!loading && left && right">
      <h3>Histórico de partidas</h3>
      <p role="status"><strong>{{ steam.matches.length }}</strong> {{ steam.matches.length === 1 ? 'partida em comum' : 'partidas em comum' }} no histórico do Stats Deck.</p>
      <div v-if="steam.matches.length" class="duel-table-wrap">
        <table class="duel-table" aria-label="Comparação do histórico">
          <thead><tr><th scope="col">Métrica</th><th scope="col">{{ left }}</th><th scope="col">{{ right }}</th><th scope="col">Partidas</th></tr></thead>
          <tbody>
            <tr v-for="row in steam.metrics" :key="row.id">
              <th scope="row">{{ row.title }}</th>
              <td v-for="(value, i) in row.values" :key="i" :class="{ lead: leads(row,i) }">{{ display(value,row) }}</td>
              <td>{{ row.matches }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <details v-if="steam.matches.length" class="duel-sources">
        <summary>Ver partidas em comum</summary>
        <ul><li v-for="m in steam.matches" :key="m.key">{{ m.date }} · {{ m.map }} · {{ m.score }}</li></ul>
      </details>
      <template v-if="localEndpoint">
        <h3>Métricas da Leetify</h3>
        <p v-if="!pairs" class="duel-note">Ainda não há dados de Duelo no cache local. Essas métricas entram na próxima coleta compatível, sem consulta ao abrir esta aba.</p>
        <p v-else-if="!enriched.matches" class="duel-note">Nenhuma partida do par confirmada neste recorte da Leetify.</p>
        <p v-if="enriched.matches">{{ enriched.matches }} partidas em comum confirmadas. O destaque exige ao menos 3 partidas com dados para os dois jogadores, além da amostra mínima da métrica, quando houver.</p>
          <div class="duel-table-wrap">
            <table class="duel-table" aria-label="Comparação com dados da Leetify">
              <thead><tr><th scope="col">Métrica</th><th scope="col">{{ left }}</th><th scope="col">{{ right }}</th><th scope="col">Partidas</th></tr></thead>
              <tbody>
                <tr v-for="row in leetifyRows" :key="row.id">
                  <th scope="row">{{ row.title }}<small>{{ row.unit }}</small></th>
                  <td v-for="(value, i) in row.values" :key="i" :class="{ lead: row.eligible && leads(row,i) }">
                    {{ display(value,row) }}<small v-if="row.counts[i]">{{ describe(row,i) }}</small>
                  </td>
                  <td>{{ row.matches === null ? '–' : row.matches }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <a href="https://leetify.com/" target="_blank" rel="noopener noreferrer"><img class="duel-logo" :src="logo" alt="Data Provided by Leetify"></a>
      </template>
    </template>
  </section>
</template>

<script>
import {readStats} from './stats';
import {buildSteamDuels, steamDuel, duelNick, duelSizes} from './duel.mjs';
import {leetifyDuel,duelLeetifyMetrics,featuredDuelIds} from './duel-leetify.mjs';
import {cleanSnapshot} from './shared-ranking.mjs';
import {describeCounts} from './ranking-counts.mjs';

const fmt = new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2});
const loopback = new Set(['127.0.0.1','localhost']);
function localUrl() {
  try {
    const url = new URL('/ranking',process.env.VUE_APP_UTILITY_API_URL);
    return loopback.has(window.location.hostname) && url.protocol==='http:' &&
      loopback.has(url.hostname) && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}
export default {
  data:()=>({left:'',right:'',size:0,sizes:duelSizes,matches:[],pairs:null,loading:true,error:'',
    logo:process.env.BASE_URL+'leetify-attribution.png',localEndpoint:localUrl()}),
  computed:{
    names() {
      const unique = new Map();
      for (const match of this.matches) for (const [key,row] of match.players) if(!unique.has(key))unique.set(key,row.player);
      for (const pair of this.pairs || []) for (const name of pair.names) if(!unique.has(duelNick(name)))unique.set(duelNick(name),name);
      return [...unique.values()].sort((a,b)=>a.localeCompare(b,'pt-BR'));
    },
    steam(){return steamDuel(this.matches,this.left,this.right,this.size);},
    enriched(){return leetifyDuel(this.pairs||[],this.left,this.right,this.size);},
    leetifyRows(){
      if(this.enriched.matches)return this.enriched.metrics;
      return duelLeetifyMetrics.filter(m=>featuredDuelIds.includes(m.id))
        .map(m=>({...m,matches:null,values:[null,null],counts:[null,null],eligible:false}));
    },
  },
  async mounted() {
    this.controller = new AbortController();
    const {signal} = this.controller;
    if(this.localEndpoint) this.readLocal(signal);
    try {
      const reports=await Promise.all(duelSizes.map(size=>readStats('/match',size)));
      if(signal.aborted)return;
      this.matches=buildSteamDuels(reports.flatMap(r=>r.rows));
      this.selectDefaults();
    } catch {
      if(!signal.aborted)this.error='Não foi possível carregar o histórico de partidas.';
    } finally {
      if(!signal.aborted)this.loading=false;
    }
  },
  beforeDestroy(){if(this.controller)this.controller.abort();clearTimeout(this.expiry);},
  watch:{
    names(names) {
      if(this.left && !names.includes(this.left)) this.left='';
      if(this.right && !names.includes(this.right)) this.right='';
      this.selectDefaults();
    },
  },
  methods:{
    selectDefaults(){
      if(!this.left)this.left=this.names.find(n=>duelNick(n)==='- asx' && n!==this.right)||this.names.find(n=>n!==this.right)||'';
      if(!this.right)this.right=this.names.find(n=>n!==this.left)||'';
    },
    display(value,row) {
      if(value===null)return '–';
      return (row.signed&&value>0?'+':'')+fmt.format(value)+(row.percent?'%':row.angle?'°':'');
    },
    describe(row,i){
      const counts=row.counts[i];
      if(row.id==='he' && counts)return '≈ ' + fmt.format(counts[0]) + ' de dano em ' + fmt.format(counts[1]) + ' rounds';
      return describeCounts(row.id,{available:row.matches,counts});
    },
    leads(row,i){
      const a=row.values[i], b=row.values[1-i];
      return Number.isFinite(a) && Number.isFinite(b) && (row.lowerBetter?a<b:a>b) && this.display(a,row)!==this.display(b,row);
    },
    async readLocal(signal){
      try {
        const r=await fetch(this.localEndpoint,{cache:'no-store',credentials:'omit',redirect:'error',signal});
        if(!r.ok)return;
        const snapshot=cleanSnapshot(await r.json(),{localDuels:true});
        if(signal.aborted || !snapshot || !snapshot.duels || snapshot.expiresAt<=Date.now())return;
        this.pairs=snapshot.duels;
        this.expiry=setTimeout(()=>{this.pairs=null;},snapshot.expiresAt-Date.now());
      } catch { /* Steam comparisons remain available. */ }
    },
  },
};
</script>

<style scoped>
.duel { padding: clamp(16px, 3vw, 30px); }
.duel h2 { margin: 5px 0; }
.duel h3 { margin-top: 22px; }
.duel p,.duel small { color: #aab3c4; }
.duel-controls { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,175px),1fr)); gap: 12px; margin: 18px 0; }
.duel-controls label { display: grid; gap: 6px; min-width: 0; }
.duel-controls select { color: #e7ecfa; background: #151c2b; border: 1px solid #4d5b72; border-radius: 8px; padding: 8px; font: inherit; width: 100%; }
.duel-table-wrap { overflow-x: auto; }
.duel-table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; table-layout: fixed; }
.duel-table td,.duel-table th { padding: 9px 6px; text-align: right; border-bottom: 1px solid rgba(153,163,190,.2); overflow-wrap: anywhere; }
.duel-table th:first-child { width: 35%; text-align: left; }
.duel-table th:last-child { width: 16%; }
.duel-table small { display: block; font-weight: normal; }
.duel-table .lead { color: #86dfb9; background: rgba(117,198,168,.1); font-weight: bold; }
.duel-sources { margin: 14px 0; }
.duel-sources summary { cursor: pointer; }
.duel-logo { width: 220px; max-width: 100%; margin-top: 14px; }
</style>

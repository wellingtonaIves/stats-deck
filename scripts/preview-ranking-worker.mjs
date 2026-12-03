import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import worker from '../worker/index.mjs';

const token = process.env.RANKING_WRITE_TOKEN;
if (!token || token.length < 32) throw new Error('Defina a chave temporária da prévia.');
let entry;
let expiryTimer;
const env = { RANKING_WRITE_TOKEN:token, LOCAL_DUEL_PREVIEW:true, RANKING:{
  async get() { return entry && entry.expiresAt > Date.now() ? entry.data : null; },
  async put(_key, json, options) {
    const expiresAt = options.expiration * 1000;
    entry = { data:JSON.parse(json), expiresAt };
    clearTimeout(expiryTimer);
    expiryTimer = setTimeout(() => { entry = undefined; }, Math.max(0,expiresAt-Date.now()));
    expiryTimer.unref();
  },
}};
createServer(async (req,res) => {
  try {
    const body = req.method === 'PUT' ? Readable.toWeb(req) : undefined;
    const response = await worker.fetch(new Request(new URL(req.url,'http://127.0.0.1:8788'),{
      method:req.method, headers:req.headers, body, ...(body ? {duplex:'half'} : {}),
    }),env);
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.writeHead(500).end();
  }
}).listen(Number(process.env.RANKING_LOCAL_PORT || 8788),'127.0.0.1');

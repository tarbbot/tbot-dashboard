// Whether what the dashboard depends on answers, asked from this browser.
import { api } from './live';

export interface Check {
  name: string;
  what: string;
  run: () => Promise<string>; // what it said
}

const get = async (url: string) => {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Respondeu ${res.status}`);
  return res.json();
};
/** Opens a stream and waits for its first word. */
const stream = (url: string, hello?: object) =>
  new Promise<string>((ok, no) => {
    const ws = new WebSocket(url);
    const end = (f: () => void) => {
      window.clearTimeout(late);
      ws.onclose = null;
      ws.close();
      f();
    };
    const late = window.setTimeout(() => end(() => no(new Error('Não respondeu em 10 segundos'))), 10000);
    ws.onopen = () => hello && ws.send(JSON.stringify(hello));
    ws.onmessage = (m) => {
      const status = JSON.parse(m.data).status;
      end(() => (status && status !== 200 ? no(new Error(`Recusou o pedido: ${status}`)) : ok('Recebendo')));
    };
    ws.onclose = () => end(() => no(new Error('Fechou a conexão')));
  });

export const CHECKS: Check[] = [
  { name: 'Login', what: 'znit.io, que confere o acesso', run: async () => ((await get('/api/session')).user ? 'Sessão válida' : Promise.reject(new Error('Resposta inesperada'))) },
  {
    name: 'API de execução e conta na Binance',
    what: 'Saldos, ordens e histórico',
    run: async () => {
      const s = await api<{ testnet: boolean; demo: boolean }>('execution');
      return s.demo ? 'Conta simulada' : s.testnet ? 'Conta da testnet' : 'Conta real';
    },
  },
  {
    name: 'Avisos da conta',
    what: 'WebSocket de ordens e saldos',
    run: async () => {
      const { url, request } = await api<{ url: string; request: object }>('stream');
      return stream(url, request);
    },
  },
  { name: 'Mercado real', what: 'Preços da Binance, página Mercados', run: () => get('https://data-api.binance.vision/api/v3/ping').then(() => 'Respondendo') },
  { name: 'Mercado real ao vivo', what: 'WebSocket de preços', run: () => stream('wss://data-stream.binance.vision/ws/btcusdt@ticker') },
  { name: 'Mercado da testnet', what: 'Preços usados na página Execução', run: () => get('https://testnet.binance.vision/api/v3/ping').then(() => 'Respondendo') },
];

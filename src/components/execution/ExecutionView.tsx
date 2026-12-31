import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useReveal } from '../../lib/fx';
import { ApiError, Experiment, frameFor, Funds, History, Level, Market, Order, result, Trade, useExecution, useHistory, useMarket } from '../../lib/live';
import KpiCard from '../KpiCard';
import Panel from '../Panel';
import LiveChart, { ChartHandle } from './LiveChart';
import '../../styles/execution.css';

const num = (v: number, d = 2) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const signed = (v: number, d = 2) => `${v > 0 ? '+' : ''}${num(v, d)}`.replace(/^-(0(,0+)?)$/, '$1');
const pct = (v: number, d = 2) => `${signed(v, d)}%`;
const tone = (v: number) => (Math.abs(v) < 0.005 ? 'flat' : v > 0 ? 'up' : 'down');
const clock = (ms: number) => new Date(ms).toLocaleTimeString('pt-BR');
const day = (ms: number) => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
/** The time, with the date when it was not today. */
const when = (ms: number) => (new Date(ms).toDateString() === new Date().toDateString() ? clock(ms) : `${new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${clock(ms)}`);
const span = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}min`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}min`;
  return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`;
};
const SIDE = { buy: 'Compra', sell: 'Venda' };
const held = (f: Funds) => f.free + f.used;

const useNow = () => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  return now;
};

/* ---------- order book ---------- */
const Book: React.FC<{ market: Market | null; orders: Order[] }> = ({ market, orders }) => {
  if (!market?.bids.length || !market.asks.length) return <p className="wait">Esperando o livro de ofertas…</p>;
  const mine = new Set(orders.map((o) => `${o.side}${o.price}`));
  const depth = (rows: Level[]) => {
    let sum = 0;
    return rows.slice(0, 10).map(([price, amount]) => ({ price, amount, sum: (sum += amount) }));
  };
  const asks = depth(market.asks);
  const bids = depth(market.bids);
  const max = Math.max(asks[asks.length - 1].sum, bids[bids.length - 1].sum);
  const spread = asks[0].price - bids[0].price;
  const row = (r: { price: number; amount: number; sum: number }, side: 'buy' | 'sell') => {
    const own = mine.has(side + r.price);
    return (
      <li key={side + r.price} className={`${side} ${own ? 'mine' : ''}`}>
        <i style={{ transform: `scaleX(${r.sum / max})` }} />
        <b>{num(r.price)}</b>
        <span>{num(r.amount, 5)}</span>
        <em>{own ? 'sua ordem' : ''}</em>
      </li>
    );
  };
  return (
    <div className="book">
      <ul aria-label="Vendas">{asks.slice().reverse().map((r) => row(r, 'sell'))}</ul>
      <p className="book-mid">
        <b>{num(spread)}</b> de spread ({num((spread / bids[0].price) * 100, 4)}%)
      </p>
      <ul aria-label="Compras">{bids.map((r) => row(r, 'buy'))}</ul>
    </div>
  );
};

/* ---------- tables ---------- */
const STEP = 50;
interface TableProps {
  label: string;
  head: string[];
  empty: string;
  children: React.ReactNode[];
  /** Where older rows come from. With it, the table draws and fetches more as it is scrolled. */
  older?: Pick<History<unknown>, 'done' | 'loading' | 'failed' | 'more'>;
}
const Table: React.FC<TableProps> = ({ label, head, empty, children, older }) => {
  const box = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(STEP);
  const count = children.length;
  const more = older?.more;
  const waiting = !!older && !older.done && !older.loading && !older.failed;
  const hidden = !!older && count > shown;

  useEffect(() => {
    if (!end.current || (!hidden && !waiting)) return;
    // made again after each load, so a list still too short to scroll keeps asking
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (hidden ? setShown((n) => n + STEP) : more?.()), { root: box.current, rootMargin: '0px 0px 240px 0px' });
    io.observe(end.current);
    return () => io.disconnect();
  }, [hidden, waiting, more, shown, count]);

  if (!count && (!older || older.done)) return <p className="wait">{empty}</p>;
  return (
    <div className="live-table" ref={box} tabIndex={0} role="region" aria-label={label}>
      <table>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{older ? children.slice(0, shown) : children}</tbody>
      </table>
      {older && (
        <div className="table-end" ref={end} role="status">
          {older.failed ? (
            <button type="button" className="btn" onClick={older.more}>
              Não carregou. Tentar de novo
            </button>
          ) : older.done && !hidden ? (
            'Fim do histórico'
          ) : (
            'Carregando…'
          )}
        </div>
      )}
    </div>
  );
};

const MyOrders: React.FC<{ orders: Order[]; price: number; now: number }> = ({ orders, price, now }) => {
  const rows = orders.slice().sort((a, b) => b.price - a.price);
  const firstBuy = rows.findIndex((o) => o.side === 'buy');
  return (
    <Table label="Ordens abertas" head={['Lado', 'Preço', 'Distância', 'Quantidade', 'Executado', 'Idade', 'Robô']} empty="Nenhuma ordem aberta agora.">
      {rows.map((o, i) => (
        <tr key={o.id} className={i === firstBuy && i > 0 ? 'cut' : ''}>
          <td className={o.side}>{SIDE[o.side]}</td>
          <td>{num(o.price)}</td>
          <td>{price ? pct((o.price / price - 1) * 100, 3) : '-'}</td>
          <td>{num(o.amount, 5)}</td>
          <td>{num((o.filled / o.amount) * 100, 0)}%</td>
          <td>{span(now - o.time)}</td>
          <td className="tag" title={o.clientOrderId}>
            {o.clientOrderId}
          </td>
        </tr>
      ))}
    </Table>
  );
};

const Fills: React.FC<{ trades: History<Trade>; since: number }> = ({ trades, since }) => (
  <Table label="Execuções" head={['Hora', 'Lado', 'Preço', 'Quantidade', 'Total', 'Tipo']} empty="Nenhuma execução ainda." older={trades}>
    {trades.rows.map((t) => (
      <tr key={t.id} className={t.time < since ? 'before' : ''} title={t.time < since ? 'Antes deste experimento' : undefined}>
        <td>{when(t.time)}</td>
        <td className={t.side}>{SIDE[t.side]}</td>
        <td>{num(t.price)}</td>
        <td>{num(t.amount, 5)}</td>
        <td>{num(t.cost)}</td>
        <td>{t.maker ? 'maker' : 'taker'}</td>
      </tr>
    ))}
  </Table>
);

const OrderHistory: React.FC<{ orders: History<Order>; open: Order[]; since: number }> = ({ orders, open, since }) => {
  // an order read long ago as open may have closed since: the open list is always current
  const now = new Map(open.map((o) => [o.id, o]));
  const newest = Math.max(0, ...open.map((o) => o.id)); // one placed after that list was read is still open
  return (
    <Table label="Histórico de ordens" head={['Criada', 'Lado', 'Preço', 'Quantidade', 'Executado', 'Situação', 'Robô']} empty="Nenhuma ordem nos últimos 30 dias." older={orders}>
      {orders.rows.map((row) => {
        const o = now.get(row.id) || row;
        const state = now.has(o.id) || (o.open && o.id > newest) ? 'Aberta' : o.open ? 'Fechada' : o.filled >= o.amount ? 'Executada' : o.filled ? 'Executada em parte' : 'Cancelada';
        return (
          <tr key={o.id} className={o.time < since ? 'before' : ''} title={o.time < since ? 'Antes deste experimento' : undefined}>
            <td>{when(o.time)}</td>
            <td className={o.side}>{SIDE[o.side]}</td>
            <td>{num(o.price)}</td>
            <td>{num(o.amount, 5)}</td>
            <td>{num((o.filled / o.amount) * 100, 0)}%</td>
            <td>{state}</td>
            <td className="tag" title={o.clientOrderId}>
              {o.clientOrderId}
            </td>
          </tr>
        );
      })}
    </Table>
  );
};

/** The terminal's event feed, told from what the exchange keeps, so a reload does not empty it. */
const Events: React.FC<{ orders: History<Order>; trades: History<Trade>; since: number }> = ({ orders, trades, since }) => {
  // orders and trades load on their own: only the stretch both cover can be told in order
  const from = Math.max(since, orders.done ? 0 : orders.from, trades.done ? 0 : trades.from);
  const events = useMemo(
    () =>
      [
        ...orders.rows.map((o) => ({ id: `n${o.id}`, at: o.time, side: o.side, what: 'Ordem criada', price: o.price, amount: o.amount })),
        ...orders.rows.filter((o) => !o.open).map((o) => ({ id: `c${o.id}`, at: o.updated, side: o.side, what: o.filled ? 'Ordem executada' : 'Ordem cancelada', price: o.price, amount: o.filled || o.amount })),
        ...trades.rows.map((t) => ({ id: `t${t.id}`, at: t.time, side: t.side, what: 'Execução', price: t.price, amount: t.amount })),
      ]
        .filter((e) => e.at >= from)
        .sort((a, b) => b.at - a.at),
    [orders.rows, trades.rows, from]
  );
  const behind = !orders.done && (trades.done || orders.from >= trades.from) ? orders : trades;
  return (
    <Table
      label="Eventos"
      head={['Hora', 'O que houve', 'Lado', 'Quantidade', 'Preço']}
      empty="Nada aconteceu desde o início deste experimento."
      older={{ done: from <= since, loading: behind.loading, failed: behind.failed, more: behind.more }}
    >
      {events.map((e) => (
        <tr key={e.id}>
          <td>{when(e.at)}</td>
          <td>{e.what}</td>
          <td className={e.side}>{SIDE[e.side]}</td>
          <td>{num(e.amount, 5)}</td>
          <td>{num(e.price)}</td>
        </tr>
      ))}
    </Table>
  );
};

/* ---------- summaries ---------- */
const Facts: React.FC<{ rows: [string, React.ReactNode][] }> = ({ rows }) => (
  <dl className="facts">
    {rows.map(([k, v]) => (
      <div key={k}>
        <dt>{k}</dt>
        <dd>{v}</dd>
      </div>
    ))}
  </dl>
);

const Balance: React.FC<{ name: string; funds: Funds; digits: number }> = ({ name, funds, digits }) => {
  const total = held(funds);
  const share = total ? (funds.used / total) * 100 : 0;
  return (
    <div className="balance">
      <p>
        <b>{name}</b>
        <span>{num(total, digits)}</span>
      </p>
      <div className="meter" aria-hidden="true">
        <i style={{ transform: `scaleX(${share / 100})` }} />
      </div>
      <p className="balance-sub">
        <span>{num(funds.used, digits)} em ordens ({num(share, 0)}%)</span>
        <span>{num(funds.free, digits)} livre</span>
      </p>
    </div>
  );
};

const averages = ({ buy, sell }: Experiment['totals']) => {
  const avgBuy = buy.qty ? buy.cost / buy.qty : 0;
  const avgSell = sell.qty ? sell.cost / sell.qty : 0;
  return { avgBuy, avgSell, captured: avgBuy && avgSell ? (avgSell / avgBuy - 1) * 100 : null };
};

const Session: React.FC<{ e: Experiment; now: number }> = ({ e, now }) => {
  const t = e.totals;
  const { avgBuy, avgSell, captured } = averages(t);
  const fees = Object.entries(t.fees).map(([asset, v]) => `${num(v, v < 1 ? 6 : 2)} ${asset}`);
  return (
    <Facts
      rows={[
        ['Compras executadas', `${t.buy.fills} · ${num(t.buy.cost)}`],
        ['Vendas executadas', `${t.sell.fills} · ${num(t.sell.cost)}`],
        ['Preço médio de compra', avgBuy ? num(avgBuy) : '-'],
        ['Preço médio de venda', avgSell ? num(avgSell) : '-'],
        ['Spread capturado', captured === null ? '-' : <span className={tone(captured * 10)}>{pct(captured, 3)}</span>],
        ['Ordens criadas', t.created],
        ['Executadas / canceladas', `${t.completed} / ${t.cancelled}`],
        ['Maker / taker', `${t.maker} / ${t.taker}`],
        ['Taxas', fees.join(', ') || '-'],
        ['Última execução', t.lastFillAt ? `há ${span(now - t.lastFillAt)}` : '-'],
      ]}
    />
  );
};

const OrdersSummary: React.FC<{ orders: Order[]; price: number }> = ({ orders, price }) => {
  const of = (side: 'buy' | 'sell') => {
    const list = orders.filter((o) => o.side === side);
    const prices = list.map((o) => o.price);
    return { n: list.length, value: list.reduce((s, o) => s + o.price * (o.amount - o.filled), 0), best: list.length ? (side === 'buy' ? Math.max(...prices) : Math.min(...prices)) : 0 };
  };
  const b = of('buy');
  const s = of('sell');
  const best = (p: number) => (p ? `${num(p)}${price ? ` (${pct((p / price - 1) * 100, 3)})` : ''}` : '-');
  return (
    <Facts
      rows={[
        ['Compras abertas', `${b.n} · ${num(b.value)}`],
        ['Vendas abertas', `${s.n} · ${num(s.value)}`],
        ['Compra mais alta', best(b.best)],
        ['Venda mais baixa', best(s.best)],
        ['Distância entre elas', b.best && s.best ? num(s.best - b.best) : '-'],
      ]}
    />
  );
};

/* ---------- experiments ---------- */
const Past: React.FC<{ list: Experiment[]; quote: string }> = ({ list, quote }) => (
  <Table label="Experimentos descartados" head={['Nº', 'Início', 'Duração', `Resultado (${quote})`, 'Mercado', 'Robô', 'Execuções', 'Volume', 'Descartado por']} empty="Nenhum experimento descartado. Quando você descartar um, os números dele ficam guardados aqui.">
    {list.map((e) => {
      const r = e.final && result(e.initial, e.final);
      const value = (v?: number) => (v === undefined ? '-' : <span className={tone(v)}>{signed(v)}</span>);
      return (
        <tr key={e.number}>
          <td>{e.number}</td>
          <td>{day(e.startedAt)}</td>
          <td>{e.endedAt ? span(e.endedAt - e.startedAt) : '-'}</td>
          <td>{value(r?.total)}</td>
          <td>{value(r?.market)}</td>
          <td>{value(r?.bot)}</td>
          <td>{e.totals.buy.fills + e.totals.sell.fills}</td>
          <td>{num(e.totals.buy.cost + e.totals.sell.cost)}</td>
          <td>{e.endedBy || '-'}</td>
        </tr>
      );
    })}
  </Table>
);

const DiscardDialog: React.FC<{ number: number; onConfirm: () => Promise<void>; onClose: () => void }> = ({ number, onConfirm, onClose }) => {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  useEffect(() => ref.current?.showModal(), []);
  const confirm = async () => {
    setBusy(true);
    setFailed('');
    try {
      await onConfirm();
      onClose();
    } catch (e) {
      setBusy(false);
      setFailed(e instanceof ApiError && e.status === 409 ? 'Outra pessoa já abriu um novo experimento. Feche para ver.' : 'Não foi possível descartar. O experimento continua como estava.');
    }
  };
  return (
    <dialog ref={ref} className="ask" aria-labelledby="ask-title" onClose={onClose}>
      <h2 id="ask-title">Descartar o experimento {number}?</h2>
      <p>Os números dele ficam guardados na lista de descartados, e o experimento {number + 1} começa do zero, com o saldo de agora. Isso vale para todos que acompanham esta página.</p>
      <p>O robô continua rodando, e as ordens abertas não são tocadas.</p>
      {failed && <p role="alert" className="down">{failed}</p>}
      <div className="ask-actions">
        <button type="button" className="btn" onClick={() => ref.current?.close()}>
          Voltar
        </button>
        <button type="button" className="btn main-btn" disabled={busy} onClick={confirm}>
          {busy ? 'Descartando…' : 'Descartar e abrir outro'}
        </button>
      </div>
    </dialog>
  );
};

/* ---------- page ---------- */
const problem = (e: ApiError): [string, string] => {
  if (e.status === 401) return ['Sua sessão terminou', 'Entre de novo em znit.io para continuar acompanhando.'];
  if (e.code === 'not-configured') return ['A execução ainda não está conectada', 'Falta configurar o endereço e a chave da API de execução no servidor.'];
  if (e.code === 'exchange') return ['A Binance recusou a consulta', e.message];
  if (e.status === 429) return ['A Binance pediu para esperar', 'Foram consultas demais em pouco tempo. A página tenta de novo sozinha.'];
  return ['Sem resposta do servidor', 'A página tenta de novo sozinha.'];
};

const ExecutionView: React.FC = () => {
  const root = useRef<HTMLDivElement>(null);
  const chart = useRef<ChartHandle>(null);
  const [asking, setAsking] = useState(false);
  const { snap, past, error, discard, retry } = useExecution();
  const orders = useHistory('orders', snap?.orders);
  const trades = useHistory('trades', snap?.trades);
  const now = useNow();
  const e = snap?.experiment;
  const frame = e ? frameFor(e.startedAt) : '1m';
  const market = useMarket(
    snap ? snap.base + snap.quote : undefined,
    !!snap?.testnet,
    frame,
    (c) => chart.current?.setCandles(c),
    (c) => chart.current?.update(c)
  );
  useReveal(root, !!snap);

  if (!snap || !e) {
    const [title, text] = error ? problem(error) : ['', ''];
    return (
      <>
        <header className="page-head">
          <p className="eyebrow">Binance</p>
          <h1>Execução</h1>
        </header>
        <div className="soon live-empty" role="status">
          {error ? (
            <>
              <h2>{title}</h2>
              <p>{text}</p>
              <button type="button" className="btn" onClick={retry}>
                Tentar agora
              </button>
            </>
          ) : (
            <p>Lendo a conta na Binance…</p>
          )}
        </div>
      </>
    );
  }

  const price = market?.last || snap.price;
  const r = result(e.initial, { base: held(snap.balance.base), quote: held(snap.balance.quote), price });
  const moved = (price / e.initial.price - 1) * 100;
  const age = now - snap.at;
  const status = error ? 'down' : age > 20000 || !market?.live ? 'late' : 'up';

  return (
    <div className="view live" ref={root}>
      <header className="page-head live-head">
        <div>
          <p className="eyebrow">
            Binance {snap.testnet ? 'testnet' : 'conta real'} · {snap.base}/{snap.quote}
          </p>
          <h1>Execução</h1>
        </div>
        <div className="live-exp">
          <p>
            <b>Experimento {e.number}</b>
            <span>
              há {span(now - e.startedAt)}, desde {day(e.startedAt)}
            </span>
          </p>
          <button type="button" className="btn" onClick={() => setAsking(true)}>
            Novo experimento
          </button>
        </div>
      </header>

      {snap.demo && (
        <p className="notice demo" role="note">
          <b>Conta simulada.</b> O preço é o da testnet, mas saldo, ordens e resultado são inventados e não batem com o terminal.
        </p>
      )}
      {(snap.reset || snap.syncing || error) && (
        <p className="notice" role="status">
          {error
            ? `${problem(error).join('. ')} Os números são de ${clock(snap.at)}.`
            : snap.reset
            ? 'A Binance zerou a testnet: ordens e execuções antigas sumiram, e o resultado deste experimento não vale mais. Abra um novo.'
            : 'Contando o que aconteceu desde a última visita. Os totais ainda vão subir.'}
        </p>
      )}

      <div className="ticker">
        <span className={`state ${status}`}>
          <i />
          {{ up: 'Ao vivo', late: 'Atrasado', down: 'Sem conexão' }[status]}
        </span>
        <b className="ticker-price">{num(price)}</b>
        {!!market?.last && (
          <>
            <span>
              24h <em className={tone(market.change)}>{pct(market.change)}</em>
            </span>
            <span>
              No experimento <em className={tone(moved)}>{pct(moved)}</em>
            </span>
            <span>
              Máxima <em>{num(market.high)}</em>
            </span>
            <span>
              Mínima <em>{num(market.low)}</em>
            </span>
            <span>
              Volume <em>{num(market.volume)} {snap.base}</em>
            </span>
          </>
        )}
      </div>

      <div className="strip rv">
        <KpiCard label={`Patrimônio${snap.demo ? ' simulado' : ''} (${snap.quote})`} value={num(r.value)} sub={`Começou com ${num(r.start)}`} />
        <KpiCard label="Resultado" value={signed(r.total)} trend={tone(r.total)} sub={pct(r.percent)} />
        <KpiCard label="Efeito do mercado" value={signed(r.market)} trend={tone(r.market)} sub="Só pela variação do preço" />
        <KpiCard label="Efeito do robô" value={signed(r.bot)} trend={tone(r.bot)} sub="Comparado a não operar" />
      </div>

      <div className="grid-main live-main">
        <Panel title={`Preço e ordens, velas de ${frame}`} index={1} legend={[{ name: 'Compras', key: 'up' }, { name: 'Vendas', key: 'down' }, { name: 'Experimento', key: 'band' }]}>
          <LiveChart ref={chart} startedAt={e.startedAt} orders={snap.openOrders} trades={snap.trades} label={`Preço de ${snap.base} com as ordens e execuções do robô. Os mesmos dados estão nas tabelas abaixo.`} />
        </Panel>
        <Panel title="Livro de ofertas" index={2}>
          <Book market={market} orders={snap.openOrders} />
        </Panel>
      </div>

      <div className="grid-three">
        <Panel title="Saldos" index={1}>
          <Balance name={snap.base} funds={snap.balance.base} digits={6} />
          <Balance name={snap.quote} funds={snap.balance.quote} digits={2} />
        </Panel>
        <Panel title="Resumo das ordens" index={2}>
          <OrdersSummary orders={snap.openOrders} price={price} />
        </Panel>
        <Panel title="Neste experimento" index={3} className="in-two">
          <Session e={e} now={now} />
        </Panel>
      </div>

      <Panel title={`Ordens abertas (${snap.openOrders.length})`} index={1}>
        <MyOrders orders={snap.openOrders} price={price} now={now} />
      </Panel>
      <div className="grid-half">
        <Panel title="Execuções" index={1}>
          <Fills trades={trades} since={e.startedAt} />
        </Panel>
        <Panel title="Eventos" index={2}>
          <Events orders={orders} trades={trades} since={e.startedAt} />
        </Panel>
      </div>
      <Panel title="Histórico de ordens" index={1}>
        <OrderHistory orders={orders} open={snap.openOrders} since={e.startedAt} />
      </Panel>
      <Panel title="Experimentos descartados" index={1}>
        <Past list={past} quote={snap.quote} />
      </Panel>

      {asking && <DiscardDialog number={e.number} onConfirm={() => discard(e.number)} onClose={() => setAsking(false)} />}
    </div>
  );
};

export default ExecutionView;

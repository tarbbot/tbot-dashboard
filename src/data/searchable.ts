// What the top search can jump to (ids match the panels in the dashboard view).
export interface Searchable {
  id: string;
  name: string;
  keywords: string[];
}

export const SEARCHABLE: Searchable[] = [
  { id: 'valor-total', name: 'Valor total', keywords: ['valor', 'total', 'patrimonio'] },
  { id: 'lucro-realizado', name: 'Lucro realizado', keywords: ['lucro', 'realizado', 'ganho'] },
  { id: 'ativos', name: 'Ativos', keywords: ['ativos', 'quantidade', 'criptos', 'moedas'] },
  { id: 'performance', name: 'Performance', keywords: ['performance', 'rentabilidade'] },
  { id: 'crescimento', name: 'Crescimento patrimonial', keywords: ['crescimento', 'patrimonial', 'evolucao', 'grafico'] },
  { id: 'setores', name: 'Distribuição por setor', keywords: ['distribuicao', 'setor', 'stablecoin', 'rwa', 'nft', 'defi', 'layer 1', 'pizza'] },
  { id: 'composicao', name: 'Composição da carteira', keywords: ['composicao', 'carteira', 'btc', 'eth', 'usdt', 'sol', 'aneis'] },
  { id: 'capital', name: 'Uso do capital', keywords: ['capital', 'camadas', 'posicoes', 'ordens', 'livre'] },
  { id: 'operacoes', name: 'Resultado das operações', keywords: ['operacoes', 'resultado', 'robos', 'trading'] },
  { id: 'volume', name: 'Volume por ativo', keywords: ['volume', 'ativo', 'movimentado', 'pares'] },
  { id: 'volatilidade', name: 'Volatilidade do BTC', keywords: ['volatilidade', 'banda', 'bollinger', 'preco', 'btc'] },
  { id: 'comparativa', name: 'Performance comparativa', keywords: ['comparativa', 'btc', 'barras'] },
];

export const matches = (item: Searchable, term: string): boolean => {
  const s = term.trim().toLowerCase();
  if (!s) return true;
  return item.name.toLowerCase().includes(s) || item.keywords.some((k) => k.includes(s));
};

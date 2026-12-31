// The exchange does not say what sector a coin belongs to, so this list does. What is not here goes to "Outros".
const LIST: [string, string][] = [
  ['Layer 1', 'BTC WBTC ETH WBETH BETH SOL BNSOL BNB XRP ADA AVAX SUI APT TRX DOT NEAR ATOM LTC BCH ETC ALGO HBAR ICP SEI S INJ XLM NEO EGLD ZEC DASH TIA KAIA XTZ HYPE BERA FLOW TON VET CELO MINA'],
  ['Stablecoins e moedas', 'USDT USDC USD1 USDS USDE TUSD FDUSD XUSD BFUSD RWUSD RLUSD U FRAX EURI USD EUR BRL AED ZAR MXN TRY THB KZT ARS COP IDR JPY'],
  ['RWA e ações', 'XAUT PAXG ONDO PLUME POLYX'],
  ['DeFi', 'AAVE UNI LDO CRV COMP SNX MORPHO PENDLE ENA CAKE SUSHI YFI DYDX JUP RAY GMX 1INCH COW AERO SKY LQTY CVX JST KNC RUNE BNT ORCA EIGEN ETHFI JTO XVS LISTA'],
  ['NFT e jogos', 'IMX AXS SAND MANA GALA ENJ ILV YGG RONIN APE BLUR PIXEL MAGIC ALICE ME SUPER TLM BIGTIME GMT NXPC'],
];
const SECTOR = new Map(LIST.flatMap(([name, coins]) => coins.split(' ').map((c): [string, string] => [c, name])));
const NOT_STOCKS = ['ARB', 'CKB', 'DGB', 'SHIB', 'BB', 'BBB'];

export const sectorOf = (asset: string): string => {
  const known = SECTOR.get(asset);
  if (known) return known;
  // Binance names its tokenized stocks with the ticker and a B: NVDAB, TSLAB
  return /^[A-Z]{2,}B$/.test(asset) && !NOT_STOCKS.includes(asset) ? 'RWA e ações' : 'Outros';
};

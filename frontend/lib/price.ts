// Only ETH (crypto) and Gold (metal) markets are supported
export type Market = 'eth' | 'gold';

const HERMES = 'https://hermes.pyth.network';
const COINGECKO_ETH_URL =
  'https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd';

const PYTH_FEED_IDS: Record<Market, string> = {
  eth: '0xff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace',
  gold: '0x765d2ba906dbc32ca17cc11f5310a89e9ee1f6420508c63861f2f8ba4ee34bb2',
};

async function fetchPythPrice(feedId: string): Promise<number> {
  const res = await fetch(HERMES + '/v2/updates/price/latest?ids%5B%5D=' + feedId);
  if (!res.ok) throw new Error('Pyth failed');
  const data = await res.json();
  const parsed = Array.isArray(data.parsed) ? data.parsed[0] : null;
  const priceObj = parsed?.price;
  if (!priceObj || priceObj.price == null) throw new Error('No price');
  const p = Number(priceObj.price);
  const expo = Number(priceObj.expo ?? 0);
  return p * Math.pow(10, expo);
}

async function fetchCoingeckoEthPrice(): Promise<number> {
  const res = await fetch(COINGECKO_ETH_URL);
  if (!res.ok) throw new Error('Price fetch failed');
  const data = await res.json();
  const eth = data?.ethereum?.usd;
  if (typeof eth !== 'number') throw new Error('No price in response');
  return eth;
}

export async function fetchPrice(market: Market): Promise<number> {
  try {
    return await fetchPythPrice(PYTH_FEED_IDS[market]);
  } catch {
    // Only ETH has CoinGecko fallback
    if (market === 'eth') {
      return fetchCoingeckoEthPrice();
    }
    throw new Error('Price fetch failed');
  }
}

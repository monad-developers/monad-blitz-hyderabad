// Supported markets: ETH & MON (crypto), Gold & Silver (metals), TSLA & GOOGL (stocks)
export type Market = "eth" | "mon" | "gold" | "silver" | "tsla" | "googl";

const HERMES = "https://hermes.pyth.network";
const COINGECKO_ETH_URL =
  "https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd";

const PYTH_FEED_IDS: Record<Market, string> = {
  eth: "0xff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace",
  mon: "0x31491744e2dbf6df7fcf4ac0820d18a609b49076d45066d3568424e62f686cd1",
  gold: "0x765d2ba906dbc32ca17cc11f5310a89e9ee1f6420508c63861f2f8ba4ee34bb2",
  silver: "0xf2fb02c32b055c805e7238d628e5e9dadef274376114eb1f012337cabe93871e",
  tsla: "0x16dad506d7db8da01c87581c87ca897a012a153557d4d578c3b9c9e1bc0632f1",
  googl: "0x5a48c03e9b9cb337801073ed9d166817473697efff0d138874e0f6a33d6d5aa6",
};

async function fetchPythPrice(feedId: string): Promise<number> {
  const res = await fetch(
    HERMES + "/v2/updates/price/latest?ids%5B%5D=" + feedId,
  );
  if (!res.ok) throw new Error("Pyth failed");
  const data = await res.json();
  const parsed = Array.isArray(data.parsed) ? data.parsed[0] : null;
  const priceObj = parsed?.price;
  if (!priceObj || priceObj.price == null) throw new Error("No price");
  const p = Number(priceObj.price);
  const expo = Number(priceObj.expo ?? 0);
  return p * Math.pow(10, expo);
}

async function fetchCoingeckoEthPrice(): Promise<number> {
  const res = await fetch(COINGECKO_ETH_URL);
  if (!res.ok) throw new Error("Price fetch failed");
  const data = await res.json();
  const eth = data?.ethereum?.usd;
  if (typeof eth !== "number") throw new Error("No price in response");
  return eth;
}

export async function fetchPrice(market: Market): Promise<number> {
  try {
    return await fetchPythPrice(PYTH_FEED_IDS[market]);
  } catch {
    // Only ETH has CoinGecko fallback
    if (market === "eth") {
      return fetchCoingeckoEthPrice();
    }
    throw new Error("Price fetch failed");
  }
}

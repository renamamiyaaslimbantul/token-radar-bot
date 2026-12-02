export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface BoardRow {
  slug: string;
  name: string;
  rank: number;
  implied_value_usd: number;
  farm_steps: string[];
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  age_days: number;
  on_watchlist: boolean;
  peer_multiple: number;
  growth_mult: number;
  maturity_mult: number;
  chain_mult: number;
}

export interface LiveTokenRow {
  slug: string;
  name: string;
  symbol: string | null;
  category: string;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  fdv_tvl: number | null;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  watchlist_count: number;
  early_size: number;
  live_size: number;
  category_multiples: Record<string, number>;
  board: BoardRow[];
  live: LiveTokenRow[];
}

export const MODEL = {
  default_multiple: 0.25,
  multiple_min: 0.12,
  multiple_max: 1.5,
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  chain_bonus_per_chain: 0.03,
  chain_bonus_cap: 8,
};

export function parseSnapshot(raw: string): Snapshot {
  const s = JSON.parse(raw) as Snapshot;
  if (!s || !Array.isArray(s.protocols) || !Array.isArray(s.watchlist)) {
    throw new Error('Invalid snapshot.json');
  }
  return s;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function median(nums: number[]): number {
  if (nums.length === 0) return MODEL.default_multiple;
  const s = [...nums].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

function ageDays(listedAt: string | null, asOf: string): number {
  if (!listedAt) return MODEL.unknown_age_days;
  const t0 = Date.parse(listedAt);
  const t1 = Date.parse(asOf);
  if (!Number.isFinite(t0) || !Number.isFinite(t1) || t1 <= t0) return MODEL.unknown_age_days;
  return Math.max(1, Math.round((t1 - t0) / 86_400_000));
}

function gasHint(chains: string[]): string {
  const lowFee = ['Solana', 'Base', 'Arbitrum', 'Optimism', 'Polygon', 'Sui', 'Aptos', 'Hyperliquid', 'Berachain', 'BSC', 'Avalanche', 'Blast', 'Linea', 'Scroll', 'zkSync Era'];
  const primary = chains[0] ?? 'Ethereum';
  if (lowFee.includes(primary)) return `~$0.05-$0.50 gas per tx on ${primary}`;
  if (primary === 'Ethereum') return `~$3-$15 gas per tx on Ethereum mainnet (batch during <15 gwei)`;
  return `~$0.20-$2.00 gas per tx on ${primary}`;
}

function buildFarmSteps(p: SnapshotProtocol, age: number, onWatchlist: boolean): string[] {
  const cat = (p.category ?? 'DeFi').toLowerCase();
  const primary = p.chains[0] ?? 'Ethereum';
  const secondary = p.chains[1] ?? primary;
  const gas = gasHint(p.chains);
  const cap = p.tvl_usd >= 200_000_000 ? '$500-$2,500' : p.tvl_usd >= 50_000_000 ? '$250-$1,000' : '$100-$500';
  const tierNote = onWatchlist ? 'high-TVL watchlist leader' : 'early pre-token radar target';

  if (cat.includes('lending') || cat.includes('cdp') || cat.includes('money')) {
    return [
      `Supply ${cap} in blue-chip collateral (ETH/USDC) to ${p.name} on ${primary} (${gas}).`,
      `Borrow 35-50% LTV in stablecoins and maintain the position for 30-60 days to accrue points/epoch weight.`,
      `Repay and re-loop or diversify across ${secondary} if supported, keeping health factor > 1.8.`,
      `Track ${p.name} governance/snapshot announcements weekly; ${tierNote} (${age}d tracked).`,
    ];
  }
  if (cat.includes('dex') || cat.includes('amm') || cat.includes('swap')) {
    return [
      `Provide ${cap} in concentrated or core-pair LP (e.g. ETH/USDC) on ${p.name} (${primary}, ${gas}).`,
      `Execute 4-8 organic swaps ($100-$500 each) across 2-4 weeks to qualify for both LP and trader tiers.`,
      `Keep LP active for at least 30 days and claim/compound any fee rebates on ${secondary}.`,
      `Monitor ${p.name} epoch snapshots and TVL retention (${p.change_7d !== null ? `${p.change_7d.toFixed(1)}% 7d` : 'steady TVL'}).`,
    ];
  }
  if (cat.includes('perp') || cat.includes('derivatives') || cat.includes('options')) {
    return [
      `Deposit ${cap} USDC margin into ${p.name} on ${primary} (${gas}).`,
      `Generate $10k-$50k in two-sided maker/taker volume over 14-30 days using low-leverage (2-3x) delta-neutral trades.`,
      `Hold an active vault or liquidity-provider share if ${p.name} offers protocol-level HLP/vault yield.`,
      `Maintain weekly activity through TGE announcement; ${tierNote} with ${p.chains.length} chain(s).`,
    ];
  }
  if (cat.includes('restak') || cat.includes('staking') || cat.includes('yield')) {
    return [
      `Deposit ${cap} of ETH/LST or stablecoins into ${p.name} vaults on ${primary} (${gas}).`,
      `Hold the receipt token for 45-90 days without early withdrawal to maximize time-weighted multiplier.`,
      `Check if the receipt token can be used as collateral on ${secondary} money markets for stacked points.`,
      `Verify referral/quest boosts and epoch checkpoints monthly (${age}d protocol history).`,
    ];
  }
  return [
    `Deploy ${cap} into ${p.name}'s core vault or pool on ${primary} (${gas}).`,
    `Maintain active on-chain usage across 3-6 weeks (at least 4 distinct transactions across ${p.chains.slice(0, 2).join(' & ') || primary}).`,
    `Complete any official testnet/guild/points quests tied to your ${primary} wallet.`,
    `Review ${p.name} TVL & 7d growth (${p.change_7d !== null ? `${p.change_7d.toFixed(1)}%` : 'N/A'}) before committing additional capital.`,
  ];
}

export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const watchSet = new Set(snapshot.watchlist);
  const live: LiveTokenRow[] = [];
  const catRatios: Record<string, number[]> = {};

  for (const p of snapshot.protocols) {
    const hasToken = p.gecko_id !== null || p.symbol !== null || p.mcap_usd !== null;
    if (hasToken) {
      const fdvTvl = p.mcap_usd !== null && p.tvl_usd > 0 ? p.mcap_usd / p.tvl_usd : null;
      if (fdvTvl !== null && fdvTvl > 0 && fdvTvl < 20) {
        const cat = p.category ?? 'Other';
        (catRatios[cat] ??= []).push(fdvTvl);
      }
      live.push({
        slug: p.slug,
        name: p.name,
        symbol: p.symbol,
        category: p.category ?? 'Other',
        chains: p.chains,
        tvl_usd: p.tvl_usd,
        mcap_usd: p.mcap_usd,
        change_7d: p.change_7d,
        fdv_tvl: fdvTvl,
      });
    }
  }

  const allRatios = Object.values(catRatios).flat();
  const globalMed = clamp(median(allRatios), MODEL.multiple_min, MODEL.multiple_max);
  const categoryMultiples: Record<string, number> = {};
  for (const [cat, arr] of Object.entries(catRatios)) {
    categoryMultiples[cat] =
      arr.length >= 3 ? clamp(median(arr), MODEL.multiple_min, MODEL.multiple_max) : globalMed;
  }

  const preToken: BoardRow[] = [];
  for (const p of snapshot.protocols) {
    const hasToken = p.gecko_id !== null || p.symbol !== null || p.mcap_usd !== null;
    if (hasToken) continue;

    const cat = p.category ?? 'Other';
    const peerMult = categoryMultiples[cat] ?? globalMed;
    const g = clamp(p.change_7d ?? 0, MODEL.growth_floor, MODEL.growth_cap);
    const growthMult = 1 + (g / 100) * MODEL.growth_weight;
    const age = ageDays(p.listed_at, snapshot.as_of);
    const maturityMult =
      MODEL.maturity_floor + Math.min(age, MODEL.maturity_days) / MODEL.maturity_days * MODEL.maturity_range;
    const chainMult = 1 + Math.min(Math.max(0, p.chains.length - 1), MODEL.chain_bonus_cap) * MODEL.chain_bonus_per_chain;

    const implied = Math.max(
      1,
      Math.round(p.tvl_usd * peerMult * growthMult * maturityMult * chainMult),
    );

    preToken.push({
      slug: p.slug,
      name: p.name,
      rank: 0,
      implied_value_usd: implied,
      farm_steps: buildFarmSteps(p, age, watchSet.has(p.slug)),
      category: cat,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      age_days: age,
      on_watchlist: watchSet.has(p.slug),
      peer_multiple: Number(peerMult.toFixed(3)),
      growth_mult: Number(growthMult.toFixed(3)),
      maturity_mult: Number(maturityMult.toFixed(3)),
      chain_mult: Number(chainMult.toFixed(3)),
    });
  }

  preToken.sort((a, b) => b.implied_value_usd - a.implied_value_usd || b.tvl_usd - a.tvl_usd || a.slug.localeCompare(b.slug));
  for (let i = 0; i < preToken.length; i++) {
    preToken[i]!.rank = i + 1;
  }

  live.sort((a, b) => (b.mcap_usd ?? b.tvl_usd) - (a.mcap_usd ?? a.tvl_usd));

  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    watchlist_count: snapshot.watchlist.length,
    early_size: preToken.length,
    live_size: live.length,
    category_multiples: categoryMultiples,
    board: preToken,
    live,
  };

  return { board: preToken, radar };
}

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `row count ${board.length} out of [100, 4000]`;
  const slugs = new Set(snapshot.protocols.map((p) => p.slug));
  const seen = new Set<string>();
  for (let i = 0; i < board.length; i++) {
    const r = board[i]!;
    if (!slugs.has(r.slug)) return `unknown slug ${r.slug}`;
    if (seen.has(r.slug)) return `duplicate slug ${r.slug}`;
    seen.add(r.slug);
    if (r.rank !== i + 1) return `bad rank ${r.rank} at ${i}`;
    if (i > 0 && r.implied_value_usd > board[i - 1]!.implied_value_usd) return `not sorted at ${i}`;
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `bad farm_steps count at ${r.slug}`;
  }
  for (const w of snapshot.watchlist) {
    if (!seen.has(w)) return `missing watchlist slug ${w}`;
  }
  return null;
}

export function dataScript(radar: RadarData): string {
  return `window.RADAR_DATA = ${JSON.stringify(radar)};\n`;
}

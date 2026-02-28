import { NextResponse } from 'next/server';
import { connectDB, isMongoConnectionError, clearConnectionCache } from '@/lib/db';
import { Trade } from '@/models/Trade';
import { User } from '@/models/User';

export async function GET() {
  try {
    await connectDB();

    const volumeLeaders = await Trade.aggregate([
      {
        $group: {
          _id: '$userAddress',
          totalBetted: { $sum: '$amount' },
          totalBets: { $sum: 1 },
          wins: {
            $sum: { $cond: [{ $eq: ['$won', true] }, 1, 0] },
          },
          totalWinnings: {
            $sum: { $cond: [{ $eq: ['$won', true] }, '$payout', 0] },
          },
          biggestWin: { $max: '$payout' },
        },
      },
      { $sort: { totalBetted: -1 } },
      { $limit: 100 },
    ]);

    const POT_POOL_USD = 50;
    const potPool = POT_POOL_USD;
    const potCurrency = 'USDC';
    const rewardPerPlayer = potPool / 10; // $5 each

    const addresses = volumeLeaders.map((l) => l._id as string);
    const users = await User.find({ address: { $in: addresses } })
      .select('address displayName username totalDeposited deposits')
      .lean();

    type U = {
      address: string;
      displayName?: string;
      username?: string;
      totalDeposited?: number;
      deposits?: Record<string, unknown>;
    };
    const userList = users as unknown as U[];

    const userMap = new Map<
      string,
      { totalDeposited: number; displayName: string | null; username: string | null }
    >(
      userList.map((u) => {
        const stored = u.totalDeposited ?? 0;
        const fromMap =
          u.deposits && typeof u.deposits === 'object'
            ? Object.values(u.deposits).reduce((a: number, b: unknown) => a + Number(b || 0), 0)
            : 0;
        return [
          u.address,
          {
            totalDeposited: stored > 0 ? stored : fromMap,
            displayName: u.displayName ?? null,
            username: u.username ?? null,
          },
        ];
      })
    );

    const board = volumeLeaders.map((l, i) => {
      const addr = l._id as string;
      const u = userMap.get(addr);
      const totalBets = l.totalBets as number;
      const wins = l.wins as number;
      const winRate = totalBets > 0 ? Math.round((wins / totalBets) * 10000) / 100 : 0;
      const rank = i + 1;
      return {
        rank,
        address: addr,
        totalBetted: l.totalBetted as number,
        totalBets,
        wins,
        totalWinnings: l.totalWinnings as number,
        biggestWin: (l.biggestWin as number) ?? 0,
        winRate,
        totalDeposited: u?.totalDeposited ?? 0,
        pfpUrl: null,
        displayName: u?.displayName ?? null,
        username: u?.username ?? null,
        rewardUsd: rank <= 10 ? rewardPerPlayer : 0,
      };
    });

    return NextResponse.json({ leaderboard: board, potPool, potCurrency });
  } catch (e) {
    console.error('GET leaderboard:', e);
    if (isMongoConnectionError(e)) {
      clearConnectionCache();
      return NextResponse.json(
        { error: 'Database temporarily unavailable.' },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: 'Failed to fetch leaderboard' }, { status: 500 });
  }
}

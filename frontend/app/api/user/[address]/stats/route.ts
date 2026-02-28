import { NextRequest, NextResponse } from 'next/server';
import { connectDB, isMongoConnectionError, clearConnectionCache } from '@/lib/db';
import { User } from '@/models/User';
import { Trade } from '@/models/Trade';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ address: string }> }
) {
  try {
    const address = (await params).address?.toLowerCase();
    if (!address) {
      return NextResponse.json({ error: 'address required' }, { status: 400 });
    }
    await connectDB();

    const user = await User.findOne({ address }).lean() as Record<string, unknown> | null;
    const totalDepositedStored = (user?.totalDeposited as number) ?? 0;
    const totalDepositedFromMap =
      user?.deposits && typeof user.deposits === 'object'
        ? Object.values(user.deposits as Record<string, unknown>).reduce((a: number, b: unknown) => a + Number(b || 0), 0)
        : 0;
    const totalDeposited = totalDepositedStored > 0 ? totalDepositedStored : totalDepositedFromMap;

    const stats = await Trade.aggregate([
      { $match: { userAddress: address } },
      {
        $group: {
          _id: null,
          totalBetted: { $sum: '$amount' },
          wins: { $sum: { $cond: ['$won', 1, 0] } },
          losses: { $sum: { $cond: ['$won', 0, 1] } },
          totalTrades: { $sum: 1 },
          totalWon: { $sum: { $cond: ['$won', '$payout', 0] } },
        },
      },
    ]);

    const s = stats[0];
    const totalTrades = s?.totalTrades ?? 0;
    const wins = s?.wins ?? 0;
    const winRate = totalTrades > 0 ? (wins / totalTrades) * 100 : 0;

    const depositsObj = (user?.deposits as Record<string, unknown>) ?? {};
    const deposits = typeof depositsObj === 'object' && depositsObj !== null
      ? Object.entries(depositsObj).map(([txHash, amt]) => ({ txHash, amount: Number(amt) || 0 }))
      : [];
    const withdrawals = (user?.withdrawals as { amount: number; nonce: number; txHash: string | null; status: string; createdAt: string }[]) ?? [];

    return NextResponse.json({
      address,
      balance: (user?.balance as number) ?? 0,
      totalDeposited,
      totalWithdrawn: (user?.totalWithdrawn as number) ?? 0,
      deposits,
      withdrawals,
      totalBetted: s?.totalBetted ?? 0,
      wins,
      losses: s?.losses ?? 0,
      totalTrades,
      totalWon: s?.totalWon ?? 0,
      winRate: Math.round(winRate * 100) / 100,
    });
  } catch (e) {
    console.error('GET user stats:', e);
    if (isMongoConnectionError(e)) {
      clearConnectionCache();
      return NextResponse.json(
        { error: 'Database temporarily unavailable.' },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: 'Failed to fetch user stats' }, { status: 500 });
  }
}

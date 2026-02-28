import { NextRequest, NextResponse } from 'next/server';
import { connectDB, isMongoConnectionError, clearConnectionCache } from '@/lib/db';
import { Trade } from '@/models/Trade';

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

export async function GET(request: NextRequest) {
  try {
    const address = request.nextUrl.searchParams.get('address')?.toLowerCase();
    if (!address) {
      return NextResponse.json({ error: 'address required' }, { status: 400 });
    }
    const limit = Math.min(
      Math.max(1, Number(request.nextUrl.searchParams.get('limit')) || DEFAULT_PAGE_SIZE),
      MAX_PAGE_SIZE
    );
    const skip = Math.max(0, Number(request.nextUrl.searchParams.get('skip')) || 0);

    await connectDB();

    const [trades, total] = await Promise.all([
      Trade.find({ userAddress: address })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Trade.countDocuments({ userAddress: address }),
    ]);

    return NextResponse.json({ trades, total });
  } catch (e) {
    console.error('GET history:', e);
    if (isMongoConnectionError(e)) {
      clearConnectionCache();
      return NextResponse.json(
        { error: 'Database temporarily unavailable.' },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: 'Failed to fetch history' }, { status: 500 });
  }
}

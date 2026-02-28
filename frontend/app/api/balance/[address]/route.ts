import { NextRequest, NextResponse } from 'next/server';
import { connectDB, isMongoConnectionError, clearConnectionCache } from '@/lib/db';
import { User } from '@/models/User';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ address: string }> }
) {
  try {
    const address = (await params).address?.toLowerCase();
    if (!address) {
      return NextResponse.json({ error: 'Address required' }, { status: 400 });
    }
    await connectDB();
    const user = await User.findOne({ address });
    const balance = user ? user.balance : 0;
    const icon = user?.icon ?? null;
    return NextResponse.json({ balance, icon });
  } catch (e) {
    console.error('GET balance:', e);
    if (isMongoConnectionError(e)) {
      clearConnectionCache();
      return NextResponse.json(
        { error: 'Database temporarily unavailable.' },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: 'Failed to fetch balance' }, { status: 500 });
  }
}

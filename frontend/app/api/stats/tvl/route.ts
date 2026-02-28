import { NextResponse } from 'next/server';
import { connectDB, isMongoConnectionError, clearConnectionCache } from '@/lib/db';
import { User } from '@/models/User';

export async function GET() {
  try {
    await connectDB();
    const [result, totalUsers] = await Promise.all([
      User.aggregate([
        { $group: { _id: null, tvl: { $sum: '$totalDeposited' } } },
      ]),
      User.countDocuments(),
    ]);
    const tvl = result[0]?.tvl ?? 0;
    return NextResponse.json({ tvl, totalUsers });
  } catch (e) {
    console.error('GET TVL:', e);
    if (isMongoConnectionError(e)) {
      clearConnectionCache();
      return NextResponse.json(
        { error: 'Database temporarily unavailable.' },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: 'Failed to fetch TVL' }, { status: 500 });
  }
}

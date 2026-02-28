import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { User } from '@/models/User';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userAddress, winAmount, betId } = body;
    const address = (userAddress as string)?.toLowerCase();
    const amount = Number(winAmount);

    if (!address || !(amount > 0)) {
      return NextResponse.json(
        { error: 'Missing or invalid userAddress, winAmount' },
        { status: 400 }
      );
    }

    await connectDB();

    const user = await User.findOneAndUpdate(
      { address },
      { $inc: { balance: amount } },
      { upsert: true, new: true }
    );

    return NextResponse.json({
      success: true,
      newBalance: user.balance,
      winAmount: amount,
      betId,
    });
  } catch (e) {
    console.error('POST win:', e);
    return NextResponse.json({ error: 'Credit failed' }, { status: 500 });
  }
}

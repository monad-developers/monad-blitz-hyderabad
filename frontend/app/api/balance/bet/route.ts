import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { User } from '@/models/User';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userAddress, amount } = body;
    const address = (userAddress as string)?.toLowerCase();
    const betAmount = Number(amount);
    if (!address || !(betAmount > 0)) {
      return NextResponse.json(
        { error: 'Missing or invalid userAddress, amount' },
        { status: 400 }
      );
    }
    await connectDB();
    const user = await User.findOne({ address });
    const realBalance = user ? user.balance : 0;

    if (realBalance < betAmount) {
      return NextResponse.json(
        { error: 'Insufficient balance' },
        { status: 400 }
      );
    }

    const updated = await User.findOneAndUpdate(
      { address, balance: { $gte: betAmount } },
      {
        $inc: { balance: -betAmount },
        $set: { updatedAt: new Date() },
      },
      { new: true }
    );

    if (!updated) {
      return NextResponse.json(
        { error: 'Insufficient balance or user not found' },
        { status: 400 }
      );
    }

    const betId = `box_${Date.now()}_${address.slice(-6)}`;
    return NextResponse.json({
      success: true,
      betId,
      remainingBalance: updated.balance,
    });
  } catch (e) {
    console.error('POST bet:', e);
    return NextResponse.json({ error: 'Bet failed' }, { status: 500 });
  }
}

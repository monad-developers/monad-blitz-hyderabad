import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Trade } from '@/models/Trade';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      betId,
      userAddress,
      amount,
      multiplier,
      cellId,
      priceTop,
      priceBottom,
      roundTimestamp,
      won,
      payout,
      endPrice,
    } = body;
    const address = (userAddress as string)?.toLowerCase();
    if (!address || !betId || amount == null || multiplier == null || !cellId || priceTop == null || priceBottom == null || roundTimestamp == null || typeof won !== 'boolean' || payout == null) {
      return NextResponse.json(
        { error: 'Missing or invalid fields' },
        { status: 400 }
      );
    }
    await connectDB();
    await Trade.create({
      betId,
      userAddress: address,
      amount: Number(amount),
      multiplier: Number(multiplier),
      cellId,
      priceTop: Number(priceTop),
      priceBottom: Number(priceBottom),
      roundTimestamp: Number(roundTimestamp),
      won,
      payout: Number(payout),
      endPrice: endPrice != null ? Number(endPrice) : undefined,
    });
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error('POST save trade:', e);
    return NextResponse.json({ error: 'Save failed' }, { status: 500 });
  }
}

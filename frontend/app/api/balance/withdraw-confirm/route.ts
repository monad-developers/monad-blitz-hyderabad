import { NextRequest, NextResponse } from 'next/server';
import { connectDB, isMongoConnectionError, clearConnectionCache } from '@/lib/db';
import { User } from '@/models/User';
import { createPublicClient, http, defineChain } from 'viem';
import { MONAD_TESTNET_CHAIN_ID } from '@/lib/contract';

const monadTestnet = defineChain({
  id: MONAD_TESTNET_CHAIN_ID,
  name: 'Monad Testnet',
  nativeCurrency: { name: 'MON', symbol: 'MON', decimals: 18 },
  rpcUrls: {
    default: { http: ['https://testnet-rpc.monad.xyz'] },
  },
  blockExplorers: {
    default: { name: 'Monad Explorer', url: 'https://testnet.monadexplorer.com' },
  },
});

const client = createPublicClient({
  chain: monadTestnet,
  transport: http(),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { address: rawAddress, txHash, amount, nonce } = body;
    const address = (rawAddress as string)?.toLowerCase();
    if (!address || !txHash || typeof amount !== 'number' || typeof nonce !== 'number') {
      return NextResponse.json(
        { error: 'Missing address, txHash, amount, or nonce' },
        { status: 400 }
      );
    }

    const receipt = await client.getTransactionReceipt({ hash: txHash as `0x${string}` });
    const success = receipt?.status === 'success';

    await connectDB();

    const user = await User.findOne({ address });
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const withdrawals = (user.withdrawals as { amount: number; nonce: number; txHash: string | null; status: string }[]) ?? [];
    const idx = withdrawals.findIndex(
      (w) => w.nonce === nonce && Math.abs(w.amount - amount) < 1e-12 && w.status === 'pending'
    );
    if (idx === -1) {
      return NextResponse.json({ error: 'No matching pending withdrawal' }, { status: 404 });
    }

    const status = success ? 'confirmed' : 'failed';
    await User.updateOne(
      { address },
      {
        $set: {
          [`withdrawals.${idx}.txHash`]: txHash,
          [`withdrawals.${idx}.status`]: status,
        },
        ...(success ? { $inc: { totalWithdrawn: amount } } : { $inc: { balance: amount } }),
      }
    );

    return NextResponse.json({
      success: true,
      status,
      txHash,
    });
  } catch (e) {
    console.error('POST withdraw-confirm:', e);
    if (isMongoConnectionError(e)) {
      clearConnectionCache();
      return NextResponse.json(
        { error: 'Database temporarily unavailable' },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Confirm failed' },
      { status: 500 }
    );
  }
}

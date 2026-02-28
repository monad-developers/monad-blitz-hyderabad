import { NextRequest, NextResponse } from 'next/server';
import { connectDB, isMongoConnectionError, clearConnectionCache } from '@/lib/db';
import { User } from '@/models/User';
import { createPublicClient, http, encodePacked, keccak256, getAddress, parseEther, defineChain } from 'viem';
import { signMessage } from 'viem/accounts';
import { contractAddress, contractABI, MONAD_TESTNET_CHAIN_ID } from '@/lib/contract';

// Monad Testnet chain definition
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
    const { address: rawAddress, amount } = body;
    const address = (rawAddress as string)?.toLowerCase();
    if (!address || typeof amount !== 'number' || amount <= 0) {
      return NextResponse.json(
        { error: 'Missing or invalid address / amount' },
        { status: 400 }
      );
    }

    const privateKey = process.env.WITHDRAWAL_SIGNER_PRIVATE_KEY as `0x${string}` | undefined;
    if (!privateKey || !privateKey.startsWith('0x')) {
      return NextResponse.json(
        { error: 'Server withdrawal signer not configured' },
        { status: 500 }
      );
    }

    await connectDB();

    const user = await User.findOne({ address }).lean() as { balance: number; withdrawals: { amount: number; nonce: number; status: string }[] } | null;
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }
    const balance = Number(user.balance) ?? 0;
    if (balance < amount) {
      return NextResponse.json({ error: 'Insufficient balance' }, { status: 400 });
    }

    const nonceBigInt = await client.readContract({
      address: contractAddress as `0x${string}`,
      abi: contractABI,
      functionName: 'getUserNonce',
      args: [getAddress(address)],
    }) as bigint;
    const nonce = Number(nonceBigInt);

    // Must match frontend: parseEther(String(amt))
    const amountWei = parseEther(String(amount));
    const messageHash = keccak256(
      encodePacked(
        ['address', 'uint256', 'uint256', 'address', 'uint256'],
        [
          getAddress(address),
          amountWei,
          BigInt(nonce),
          getAddress(contractAddress),
          BigInt(MONAD_TESTNET_CHAIN_ID),
        ]
      )
    );

    const signature = await signMessage({
      message: { raw: messageHash as `0x${string}` },
      privateKey,
    });

    await User.findOneAndUpdate(
      { address },
      {
        $inc: { balance: -amount },
        $push: {
          withdrawals: {
            amount,
            nonce,
            txHash: null,
            status: 'pending',
            createdAt: new Date(),
          },
        },
      }
    );

    return NextResponse.json({
      success: true,
      amount,
      nonce,
      signature,
    });
  } catch (e) {
    console.error('POST withdraw-request:', e);
    if (isMongoConnectionError(e)) {
      clearConnectionCache();
      return NextResponse.json(
        { error: 'Database temporarily unavailable' },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Withdrawal request failed' },
      { status: 500 }
    );
  }
}

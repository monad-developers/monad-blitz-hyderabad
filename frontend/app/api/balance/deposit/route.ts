import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { User } from "@/models/User";
import { createPublicClient, http, formatEther, defineChain } from "viem";
import { contractAddress } from "@/lib/contract";

const TREASURY = contractAddress.toLowerCase();

// Monad Testnet chain definition
const monadTestnet = defineChain({
  id: 10143,
  name: "Monad Testnet",
  nativeCurrency: { name: "MON", symbol: "MON", decimals: 18 },
  rpcUrls: {
    default: { http: ["https://testnet-rpc.monad.xyz"] },
  },
  blockExplorers: {
    default: {
      name: "Monad Explorer",
      url: "https://testnet.monadexplorer.com",
    },
  },
});

const client = createPublicClient({
  chain: monadTestnet,
  transport: http(),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userAddress, txHash } = body;
    const address = (userAddress as string)?.toLowerCase();
    if (!address || !txHash) {
      return NextResponse.json(
        { error: "Missing userAddress or txHash" },
        { status: 400 },
      );
    }

    const receipt = await client.getTransactionReceipt({
      hash: txHash as `0x${string}`,
    });
    if (receipt.status !== "success") {
      return NextResponse.json(
        { error: "Transaction failed on-chain" },
        { status: 400 },
      );
    }

    const tx = await client.getTransaction({ hash: txHash as `0x${string}` });
    const toAddr = tx.to?.toLowerCase();
    if (!toAddr || toAddr !== TREASURY) {
      return NextResponse.json(
        { error: "Transaction not sent to Hylo treasury contract" },
        { status: 400 },
      );
    }
    if (tx.from.toLowerCase() !== address) {
      return NextResponse.json(
        { error: "Transaction sender mismatch" },
        { status: 400 },
      );
    }

    const ethAmount = Number(formatEther(tx.value));
    if (ethAmount <= 0) {
      return NextResponse.json(
        { error: "Zero value transaction" },
        { status: 400 },
      );
    }

    await connectDB();

    const existing = await User.findOne({
      address,
      [`deposits.${txHash}`]: { $exists: true },
    });
    if (existing) {
      return NextResponse.json(
        { error: "Deposit already credited", newBalance: existing.balance },
        { status: 409 },
      );
    }

    const user = await User.findOneAndUpdate(
      { address },
      {
        $inc: { balance: ethAmount, totalDeposited: ethAmount },
        $set: { updatedAt: new Date(), [`deposits.${txHash}`]: ethAmount },
      },
      { upsert: true, new: true },
    );

    return NextResponse.json({
      success: true,
      credited: ethAmount,
      newBalance: user.balance,
    });
  } catch (e: unknown) {
    console.error("POST deposit:", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Deposit failed" },
      { status: 500 },
    );
  }
}

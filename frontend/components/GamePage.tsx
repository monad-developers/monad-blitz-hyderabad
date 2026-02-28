"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import {
  useAccount,
  useDisconnect,
  useWriteContract,
  useReadContract,
  useBalance,
} from "wagmi";
import { parseEther, formatEther } from "viem";
import { useAppKit } from "@reown/appkit/react";

import { useGameStore } from "@/lib/store/gameStore";
import type { Market } from "@/lib/store/gameStore";
import { fetchPrice } from "@/lib/price";
import { contractAddress, contractABI } from "@/lib/contract";
import { BoxChart } from "@/components/BoxChart";
import type { ShareResult } from "@/components/BoxChart";
import {
  Coins,
  Trophy,
  Medal,
  BarChart2,
  Target,
  Gift,
  ScrollText,
  Gamepad2,
  X,
} from "lucide-react";
const MARKET_LABELS: Record<Market, string> = {
  eth: "ETH",
  mon: "MON",
  gold: "GOLD",
  silver: "SILVER",
  tsla: "Tesla",
  googl: "Google",
};

type AssetCategory = "crypto" | "metal" | "stock";
const MIN_BET = 0.00001;

function roundEth(n: number) {
  return Math.round(n * 1e6) / 1e6;
}

type Tab = "game" | "ranks" | "history";

interface Leader {
  rank: number;
  address: string;
  totalWinnings: number;
  wins: number;
  totalBets: number;
  totalBetted: number;
  biggestWin: number;
  winRate: number;
  totalDeposited: number;
  pfpUrl: string | null;
  displayName: string | null;
  username: string | null;
  rewardUsd?: number;
}

/* ─── Chart wrapper with ResizeObserver ─── */
function ChartArea({
  betAmount,
  userAddress,
  onToast,
  onResult,
}: {
  betAmount: string;
  userAddress: string | null;
  onToast: (msg: string) => void;
  onResult?: (r: ShareResult) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 360, h: 300 });
  useEffect(() => {
    if (!ref.current) return;
    const update = () => {
      if (!ref.current) return;
      const { width, height } = ref.current.getBoundingClientRect();
      setSize({ w: Math.max(100, width), h: Math.max(100, height) });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className="flex-1 min-h-0 w-full">
      <BoxChart
        width={size.w}
        height={size.h}
        betAmount={betAmount}
        userAddress={userAddress}
        onToast={onToast}
        onResult={onResult}
      />
    </div>
  );
}

/* ─── Bet panel: amount input, ½ / 2x, presets ─── */
function BetPanel({
  betAmount,
  setBetAmount,
  balance,
  isLoadingBalance,
  hasWallet,
  openDeposit,
}: {
  betAmount: string;
  setBetAmount: (v: string) => void;
  balance: number;
  isLoadingBalance: boolean;
  hasWallet: boolean;
  openDeposit: () => void;
}) {
  const num = parseFloat(betAmount) || 0;
  const noBalance = !hasWallet || balance <= 0;
  const maxBalance = roundEth(balance);
  const canHalf = hasWallet && balance >= MIN_BET && num > MIN_BET;
  const canDouble = hasWallet && balance >= MIN_BET && num > 0 && num < balance;
  const placeholder =
    !hasWallet || noBalance
      ? ""
      : isLoadingBalance
        ? "…"
        : maxBalance.toFixed(6);

  const onHalf = () => {
    if (!canHalf) return;
    const next = Math.max(MIN_BET, roundEth(Math.min(num / 2, balance)));
    setBetAmount(next.toFixed(6));
  };
  const onDouble = () => {
    if (!canDouble) return;
    const next = roundEth(Math.min(num * 2, balance));
    setBetAmount(next.toFixed(6));
  };

  return (
    <div className="shrink-0 bg-[#0E091C] border-t-4 border-black px-3 py-2">
      <div className="flex gap-1.5 items-center flex-wrap">
        {noBalance ? (
          <button
            type="button"
            onClick={openDeposit}
            className="neo-btn bg-[#6E54FF] text-white text-xs font-extrabold px-4 py-1.5 w-20"
          >
            DEPOSIT
          </button>
        ) : (
          <input
            type="number"
            min="0"
            step="0.00001"
            value={betAmount}
            placeholder={placeholder}
            title={`Max balance: ${maxBalance.toFixed(6)} MON`}
            onChange={(e) => setBetAmount(e.target.value)}
            className="neo-input w-20 text-xs !py-1.5"
          />
        )}
        <button
          type="button"
          onClick={onHalf}
          disabled={!canHalf}
          className="neo-btn px-2.5 py-1.5 text-[11px] font-extrabold border-2 border-black bg-[#1B1D21] text-white disabled:opacity-40 disabled:cursor-not-allowed"
        >
          ½
        </button>
        <button
          type="button"
          onClick={onDouble}
          disabled={!canDouble}
          className="neo-btn px-2.5 py-1.5 text-[11px] font-extrabold border-2 border-black bg-[#1B1D21] text-white disabled:opacity-40 disabled:cursor-not-allowed"
        >
          2×
        </button>
        {[0.001, 0.005].map((a) => {
          const allowed = balance >= a;
          return (
            <button
              key={a}
              type="button"
              onClick={() => allowed && setBetAmount(String(a))}
              disabled={!hasWallet || !allowed}
              className={`px-2 py-1.5 text-[10px] font-bold border-2 border-black transition
                ${
                  betAmount === String(a)
                    ? "bg-[#6E54FF] text-white shadow-[2px_2px_0px_#000]"
                    : "bg-[#1B1D21] text-white shadow-[2px_2px_0px_#000]"
                }
                disabled:opacity-40 disabled:cursor-not-allowed`}
            >
              {a}
            </button>
          );
        })}
      </div>
      {(!hasWallet || noBalance) && (
        <div className="flex items-center mt-1">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
            {!hasWallet ? "Connect wallet to play" : "Deposit MON to bet"}
          </p>
        </div>
      )}
    </div>
  );
}

/* ─── Main ─── */
export function GamePage() {
  const { address, isConnected } = useAccount();
  const { data: walletBalanceData } = useBalance({ address });
  const walletBalanceEth =
    walletBalanceData?.value != null
      ? Number(formatEther(walletBalanceData.value))
      : 0;
  const { disconnect } = useDisconnect();
  const { open } = useAppKit();

  const [tab, setTab] = useState<Tab>("game");
  const [betAmount, setBetAmount] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [showDeposit, setShowDeposit] = useState(false);
  const [depositAmount, setDepositAmount] = useState("0.01");
  const [depositPending, setDepositPending] = useState(false);
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawPending, setWithdrawPending] = useState(false);
  const [assetCategory, setAssetCategory] = useState<AssetCategory>("crypto");

  const visibleMarkets: Market[] =
    assetCategory === "crypto"
      ? ["eth", "mon"]
      : assetCategory === "metal"
        ? ["gold", "silver"]
        : ["tsla", "googl"];

  const [leaders, setLeaders] = useState<Leader[]>([]);
  const [loadingLeaders, setLoadingLeaders] = useState(false);
  const [potCurrency, setPotCurrency] = useState<string>("USDC");
  const [historyPage, setHistoryPage] = useState(0);
  const [historyList, setHistoryList] = useState<
    Array<{
      betId: string;
      amount: number;
      multiplier: number;
      won: boolean;
      payout: number;
      createdAt: number;
    }>
  >([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [tvl, setTvl] = useState<number>(0);
  const [totalUsers, setTotalUsers] = useState<number>(0);

  const HISTORY_PAGE_SIZE = 20;

  const balance = useGameStore((s) => s.balance);
  const isLoadingBalance = useGameStore((s) => s.isLoadingBalance);
  const error = useGameStore((s) => s.error);
  const activeBets = useGameStore((s) => s.activeBets);
  const market = useGameStore((s) => s.market);
  const setMarket = useGameStore((s) => s.setMarket);
  const setPrice = useGameStore((s) => s.setPrice);
  const fetchBalance = useGameStore((s) => s.fetchBalance);
  const fetchHistory = useGameStore((s) => s.fetchHistory);
  const clearError = useGameStore((s) => s.clearError);

  const { writeContractAsync } = useWriteContract();

  const { data: contractBalanceWei } = useReadContract({
    address: contractAddress as `0x${string}`,
    abi: contractABI,
    functionName: "getEthBalance",
  });

  const contractBalanceEth =
    contractBalanceWei != null
      ? Number(formatEther(contractBalanceWei as bigint))
      : balance;
  const maxWithdraw = roundEth(Math.min(balance, contractBalanceEth));
  const contractShortfall = balance > 0 && contractBalanceEth < balance;

  /* price feed for selected market */
  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const price = await fetchPrice(market);
        if (!cancelled) setPrice(price);
      } catch {
        /* keep last */
      }
    };
    poll();
    const id = setInterval(poll, 1200);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [market, setPrice]);

  useEffect(() => {
    if (address) {
      fetchBalance(address);
      fetchHistory(address);
    }
  }, [address, fetchBalance, fetchHistory]);

  /* Default bet amount to wallet balance */
  useEffect(() => {
    if (!isLoadingBalance && balance > 0 && betAmount === "") {
      setBetAmount(roundEth(balance).toFixed(6));
    }
  }, [balance, isLoadingBalance, betAmount]);

  /* Protocol TVL + total users */
  useEffect(() => {
    const fetchStats = () =>
      fetch("/api/stats/tvl")
        .then((r) => r.json())
        .then((d) => {
          if (typeof d.tvl === "number") setTvl(d.tvl);
          if (typeof d.totalUsers === "number") setTotalUsers(d.totalUsers);
        })
        .catch(() => {});
    fetchStats();
    const id = setInterval(fetchStats, 30000);
    return () => clearInterval(id);
  }, []);

  /* leaderboard fetch */
  useEffect(() => {
    if (tab !== "ranks") return;
    setLoadingLeaders(true);
    fetch("/api/leaderboard")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.leaderboard)) setLeaders(d.leaderboard);
        if (typeof d.potCurrency === "string") setPotCurrency(d.potCurrency);
      })
      .catch(() => {})
      .finally(() => setLoadingLeaders(false));
  }, [tab]);

  /* history pagination fetch */
  useEffect(() => {
    if (tab !== "history" || !address) return;
    setHistoryLoading(true);
    const skip = historyPage * HISTORY_PAGE_SIZE;
    fetch(
      `/api/trades/history?address=${encodeURIComponent(address)}&limit=${HISTORY_PAGE_SIZE}&skip=${skip}`,
    )
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.trades)) {
          setHistoryList(
            d.trades.map(
              (t: {
                betId: string;
                amount: number;
                multiplier: number;
                won: boolean;
                payout: number;
                createdAt: string;
              }) => ({
                betId: t.betId,
                amount: t.amount,
                multiplier: t.multiplier,
                won: t.won,
                payout: t.payout,
                createdAt: new Date(t.createdAt).getTime(),
              }),
            ),
          );
          setHistoryTotal(
            typeof d.total === "number" ? d.total : d.trades.length,
          );
        }
      })
      .catch(() => {})
      .finally(() => setHistoryLoading(false));
  }, [tab, address, historyPage]);

  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = setTimeout(() => setToast(null), 3000);
  }, []);

  const handleDeposit = async () => {
    if (!address) return;
    const amount = parseFloat(depositAmount);
    if (!(amount > 0)) {
      showToast("Enter valid amount");
      return;
    }
    setDepositPending(true);
    try {
      const hash = await writeContractAsync({
        address: contractAddress as `0x${string}`,
        abi: contractABI,
        functionName: "depositETH",
        value: parseEther(depositAmount),
      });
      showToast("Tx sent, verifying...");
      await new Promise((r) => setTimeout(r, 4000));
      const res = await fetch("/api/balance/deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userAddress: address, txHash: hash }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(`+${data.credited} MON deposited!`);
        fetchBalance(address);
        setShowDeposit(false);
      } else {
        showToast(data.error || "Verification failed");
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "";
      showToast(
        msg.includes("rejected") || msg.includes("denied")
          ? "Tx rejected"
          : "Deposit failed",
      );
    } finally {
      setDepositPending(false);
    }
  };

  const handleWithdraw = async () => {
    if (!address) return;
    const amount = parseFloat(withdrawAmount);
    if (!(amount > 0)) {
      showToast("Enter valid amount");
      return;
    }
    if (balance < amount) {
      showToast("Insufficient balance");
      return;
    }
    setWithdrawPending(true);
    try {
      const res = await fetch("/api/balance/withdraw-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address, amount }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Withdrawal request failed");
        setWithdrawPending(false);
        return;
      }
      const { amount: amt, nonce, signature } = data;
      const hash = await writeContractAsync({
        address: contractAddress as `0x${string}`,
        abi: contractABI,
        functionName: "claimWithdrawal",
        args: [
          parseEther(String(amt)),
          BigInt(nonce),
          signature as `0x${string}`,
        ],
      });
      showToast("Withdrawal tx sent");
      await new Promise((r) => setTimeout(r, 3000));
      const confirmRes = await fetch("/api/balance/withdraw-confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address, txHash: hash, amount: amt, nonce }),
      });
      const confirmData = await confirmRes.json();
      if (confirmRes.ok && confirmData.status === "confirmed") {
        showToast(`Withdrew ${amt} MON`);
        fetchBalance(address);
        setShowWithdraw(false);
        setWithdrawAmount("");
      } else if (confirmData.status === "failed") {
        showToast("Withdrawal tx failed");
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "";
      showToast(
        msg.includes("rejected") || msg.includes("denied")
          ? "Tx rejected"
          : "Withdraw failed",
      );
    } finally {
      setWithdrawPending(false);
    }
  };

  const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

  return (
    <div className="h-screen max-h-screen w-full bg-[#FBFAF9] flex flex-col overflow-hidden select-none">
      {/* ─── HEADER ─── */}
      <header className="shrink-0 bg-[#6E54FF] border-b-4 border-black px-4 py-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h1 className="font-extrabold text-white text-base tracking-tight uppercase">
            Hylo
          </h1>
          <span className="text-[9px] font-bold bg-[#DDD7FE] text-[#6E54FF] px-1.5 py-0.5 rounded uppercase tracking-wider">
            Monad
          </span>
        </div>
        <div className="flex items-center gap-2">
          {isConnected && address ? (
            <button
              type="button"
              onClick={() => disconnect()}
              className="neo-btn bg-white text-[#6E54FF] text-[10px] font-bold px-2.5 py-1"
            >
              {short(address)}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => open()}
              className="neo-btn bg-white text-[#6E54FF] text-[11px] font-bold px-4 py-1.5"
            >
              CONNECT
            </button>
          )}
        </div>
      </header>

      {/* ─── BALANCE + DEPOSIT/WITHDRAW ─── */}
      {isConnected && (
        <div className="shrink-0 bg-[#0E091C] border-b-4 border-black px-3 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="flex items-center gap-1 bg-[#070412] border-2 border-[#85E6FF] px-2 py-0.5 rounded">
              <span className="text-gray-400">
                <Coins className="w-3 h-3" />
              </span>
              <span className="font-extrabold text-[#85E6FF] text-[11px]">
                {isLoadingBalance ? "···" : balance.toFixed(6)}
              </span>
              <span className="text-[8px] font-bold text-gray-400">MON</span>
            </div>
            {/* Protocol TVL pill */}
            <div className="flex items-center gap-1 bg-[#070412] border border-[#6E54FF]/40 px-2 py-0.5 rounded">
              <span className="text-[8px] font-bold text-[#6E54FF]">TVL</span>
              <span className="font-bold text-white text-[10px]">
                {tvl.toFixed(3)}
              </span>
              <span className="text-[8px] text-gray-500">MON</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowDeposit(true)}
              className="neo-btn bg-[#85E6FF] text-black text-[10px] font-bold px-3 py-1"
            >
              DEPOSIT
            </button>
            <button
              type="button"
              onClick={() => setShowWithdraw(true)}
              className="neo-btn bg-[#B9E3F9] text-black text-[10px] font-bold px-3 py-1"
            >
              WITHDRAW
            </button>
          </div>
        </div>
      )}

      {/* ─── ACTIVE BETS ─── */}
      {tab === "game" && activeBets.length > 0 && (
        <div className="shrink-0 bg-[#B9E3F9] border-b-4 border-black px-4 py-1 flex items-center justify-center">
          <span className="font-bold text-black text-[11px] uppercase tracking-wide animate-pulse">
            {activeBets.length} ACTIVE BET{activeBets.length > 1 ? "S" : ""} —
            WAITING
          </span>
        </div>
      )}

      {/* ─── ERROR ─── */}
      {error && (
        <div className="shrink-0 bg-[#FF8EE4] border-b-4 border-black px-4 py-1.5 flex items-center justify-between">
          <span className="text-black text-[11px] font-bold">{error}</span>
          <button
            type="button"
            onClick={clearError}
            className="text-black font-extrabold text-sm flex items-center justify-center auto-cols-auto p-1"
            title="Close error"
            aria-label="Close error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ─── TOAST ─── */}
      {toast && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 pointer-events-none">
          <div className="neo-btn bg-[#0E091C] text-white text-xs font-bold px-4 py-2">
            {toast}
          </div>
        </div>
      )}

      {/* ─── DEPOSIT MODAL ─── */}
      {showDeposit && (
        <div
          className="fixed inset-0 z-40 bg-black/60 flex items-center justify-center p-4"
          onClick={() => !depositPending && setShowDeposit(false)}
        >
          <div
            className="neo-card bg-[#FBFAF9] w-full max-w-xs p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-extrabold text-black text-sm uppercase">
              Deposit MON
            </h2>
            <p className="text-[10px] text-gray-600 font-bold">
              Sends MON to the Hylo contract on Monad Testnet. Balance credited
              after on-chain confirmation.
            </p>
            <p className="text-[10px] font-bold text-black">
              Wallet:{" "}
              <span className="text-[#85E6FF] font-extrabold">
                {walletBalanceData ? walletBalanceEth.toFixed(6) : "···"} MON
              </span>
            </p>
            <div className="flex gap-1.5">
              {([0.2, 0.5, 0.75, 1] as const).map((pct) => {
                const amt = roundEth(walletBalanceEth * pct);
                const isSelected =
                  parseFloat(depositAmount) > 0 &&
                  Math.abs(parseFloat(depositAmount) - amt) < 0.00001;
                return (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setDepositAmount(amt.toFixed(6))}
                    className={`flex-1 py-1.5 text-[10px] font-bold border-2 border-black transition
                      ${isSelected ? "bg-[#6E54FF] text-white shadow-[2px_2px_0px_#000]" : "bg-white text-[#6E54FF] shadow-[2px_2px_0px_#000]"}`}
                  >
                    {pct === 1 ? "Max" : `${pct * 100}%`}
                  </button>
                );
              })}
            </div>
            <input
              type="number"
              min="0"
              step="0.00001"
              placeholder="0"
              value={depositAmount}
              onChange={(e) => setDepositAmount(e.target.value)}
              className="neo-input w-full"
            />
            <button
              type="button"
              disabled={
                depositPending ||
                !(parseFloat(depositAmount) > 0) ||
                parseFloat(depositAmount) > walletBalanceEth
              }
              onClick={handleDeposit}
              className="neo-btn w-full bg-[#85E6FF] text-black text-sm font-extrabold py-2.5 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {depositPending
                ? "CONFIRMING..."
                : `DEPOSIT ${depositAmount} MON`}
            </button>
          </div>
        </div>
      )}

      {/* ─── WITHDRAW MODAL ─── */}
      {showWithdraw && (
        <div
          className="fixed inset-0 z-40 bg-black/60 flex items-center justify-center p-4"
          onClick={() => !withdrawPending && setShowWithdraw(false)}
        >
          <div
            className="neo-card bg-[#FBFAF9] w-full max-w-xs p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-extrabold text-black text-sm uppercase">
              Withdraw MON
            </h2>
            <p className="text-[10px] text-gray-600 font-bold">
              Server signs your withdrawal; you claim on-chain on Monad.
              Balance: {balance.toFixed(6)} MON · Contract:{" "}
              {contractBalanceEth.toFixed(6)} MON
            </p>
            {contractShortfall && (
              <div className="bg-[#FFAE45] border-2 border-black shadow-[2px_2px_0px_#000] px-3 py-2 text-[10px] font-bold text-black">
                You can withdraw up to {maxWithdraw.toFixed(6)} MON right now.
                More available soon.
              </div>
            )}
            <div className="flex gap-1.5">
              {([0.25, 0.5, 0.75, 1] as const).map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() =>
                    setWithdrawAmount(roundEth(maxWithdraw * pct).toFixed(6))
                  }
                  className="flex-1 neo-btn py-1.5 text-[10px] font-bold border-2 border-black bg-white text-black"
                >
                  {pct === 1 ? "Max" : `${pct * 100}%`}
                </button>
              ))}
            </div>
            <input
              type="number"
              min="0"
              step="0.00001"
              placeholder={maxWithdraw.toFixed(6)}
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(e.target.value)}
              className="neo-input w-full"
            />
            <button
              type="button"
              disabled={
                withdrawPending ||
                !(parseFloat(withdrawAmount) > 0) ||
                parseFloat(withdrawAmount) > maxWithdraw
              }
              onClick={handleWithdraw}
              className="neo-btn w-full bg-[#B9E3F9] text-black text-sm font-extrabold py-2.5 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {withdrawPending
                ? "CONFIRMING..."
                : `WITHDRAW ${withdrawAmount || "0"} MON`}
            </button>
          </div>
        </div>
      )}

      {/* ═══════════════ TAB CONTENT ═══════════════ */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {/* ── GAME TAB ── */}
        {tab === "game" && (
          <>
            {/* Asset category + market selector */}
            <div className="shrink-0 border-b-2 border-black/20 bg-[#070412] px-2 py-1.5 flex flex-col gap-1">
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setAssetCategory("crypto");
                    setMarket("eth");
                  }}
                  className={`flex-1 py-1 text-[10px] font-bold uppercase rounded border-2 transition-all ${
                    assetCategory === "crypto"
                      ? "bg-[#6E54FF] text-white border-black shadow-[2px_2px_0px_#000]"
                      : "bg-[#0E091C] text-gray-400 border-black/30 hover:border-[#6E54FF]/50 hover:text-[#6E54FF]"
                  }`}
                >
                  Crypto
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAssetCategory("metal");
                    setMarket("gold");
                  }}
                  className={`flex-1 py-1 text-[10px] font-bold uppercase rounded border-2 transition-all ${
                    assetCategory === "metal"
                      ? "bg-[#6E54FF] text-white border-black shadow-[2px_2px_0px_#000]"
                      : "bg-[#0E091C] text-gray-400 border-black/30 hover:border-[#6E54FF]/50 hover:text-[#6E54FF]"
                  }`}
                >
                  Metals
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAssetCategory("stock");
                    setMarket("tsla");
                  }}
                  className={`flex-1 py-1 text-[10px] font-bold uppercase rounded border-2 transition-all ${
                    assetCategory === "stock"
                      ? "bg-[#6E54FF] text-black border-black shadow-[2px_2px_0px_#000]"
                      : "bg-[#1a1a2e] text-gray-400 border-black/30 hover:border-[##6E54FF]/50 hover:text-[#6E54FF]"
                  }`}
                >
                  Stocks
                </button>
              </div>
              <div className="flex gap-1">
                {visibleMarkets.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMarket(m)}
                    className={`flex-1 py-1.5 px-2 text-[11px] font-bold uppercase rounded border-2 transition-all ${
                      market === m
                        ? "bg-[#6E54FF] text-white border-black shadow-[2px_2px_0px_#000]"
                        : "bg-[#0E091C] text-gray-400 border-black/30 hover:border-[#6E54FF]/50 hover:text-[#6E54FF]"
                    }`}
                  >
                    {MARKET_LABELS[m]}
                  </button>
                ))}
              </div>
            </div>
            <ChartArea
              betAmount={betAmount}
              userAddress={address ?? null}
              onToast={showToast}
            />
            <BetPanel
              betAmount={betAmount}
              setBetAmount={setBetAmount}
              balance={balance}
              isLoadingBalance={isLoadingBalance}
              hasWallet={!!address}
              openDeposit={() => setShowDeposit(true)}
            />
          </>
        )}

        {/* ── RANKS TAB ── */}
        {tab === "ranks" && (
          <div className="flex-1 overflow-y-auto bg-[#070412] px-3 py-3 space-y-3">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-extrabold text-[#DDD7FE] text-sm uppercase tracking-wider">
                  Global Leaderboard
                </h2>
                <p className="text-[9px] text-gray-400 font-bold mt-0.5 uppercase tracking-wide">
                  Ranked by total volume betted
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setLoadingLeaders(true);
                  fetch("/api/leaderboard")
                    .then((r) => r.json())
                    .then((d) => {
                      if (Array.isArray(d.leaderboard))
                        setLeaders(d.leaderboard);
                      if (typeof d.potCurrency === "string")
                        setPotCurrency(d.potCurrency);
                    })
                    .catch(() => {})
                    .finally(() => setLoadingLeaders(false));
                }}
                className="neo-btn bg-[#1B1D21] text-[#DDD7FE] text-[9px] font-bold px-2 py-1"
              >
                ↺ REFRESH
              </button>
            </div>

            {/* Protocol stats */}
            <div className="bg-[#070412] border-2 border-[#6E54FF]/30 px-3 py-2 flex items-center gap-4">
              <span className="text-[9px] font-bold text-[#6E54FF] uppercase tracking-widest">
                Monad Testnet
              </span>
              <span className="text-[9px] font-bold text-gray-400">
                TVL:{" "}
                <span className="text-[#DDD7FE]">{tvl.toFixed(4)} MON</span>
              </span>
              <span className="text-[9px] font-bold text-gray-400">
                Players:{" "}
                <span className="text-[#85E6FF]">
                  {totalUsers.toLocaleString()}
                </span>
              </span>
            </div>

            {/* $50 USDC Prize Pool Banner */}
            <div className="relative overflow-hidden border-4 border-[#6E54FF] shadow-[0_0_20px_#6E54FFaa] bg-linear-to-br from-[#0E091C] via-[#1a0e3e] to-[#0E091C]">
              <div className="bg-[#6E54FF] px-3 py-1 flex items-center justify-between">
                <span className="text-white font-extrabold text-[9px] uppercase tracking-[0.15em] flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5" /> Weekly Prize Pool — Top 10
                  by Volume
                </span>
                <span className="text-white font-bold text-[8px] uppercase tracking-wide">
                  Each winner gets $5
                </span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between">
                <div>
                  <div className="text-[#DDD7FE] font-extrabold text-3xl leading-none tracking-tight">
                    $50
                  </div>
                  <div className="text-[#DDD7FE]/80 font-extrabold text-[10px] mt-0.5 uppercase tracking-wider">
                    {potCurrency} Prize Pool
                  </div>
                  <p className="text-gray-300 text-[9px] font-bold mt-1.5">
                    Bet more volume → climb higher → earn rewards
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <div className="flex flex-col items-end gap-1">
                    <div className="bg-[#FFD700] text-black font-extrabold text-xs px-2.5 py-1 border-2 border-black shadow-[2px_2px_0px_#000] flex items-center gap-1">
                      <Medal className="w-3.5 h-3.5" /> $5 {potCurrency}
                    </div>
                    <div className="bg-[#C0C0C0] text-black font-extrabold text-xs px-2.5 py-1 border-2 border-black shadow-[2px_2px_0px_#000] flex items-center gap-1">
                      <Medal className="w-3.5 h-3.5" /> $5 {potCurrency}
                    </div>
                    <div className="bg-[#CD7F32] text-black font-extrabold text-xs px-2.5 py-1 border-2 border-black shadow-[2px_2px_0px_#000] flex items-center gap-1">
                      <Medal className="w-3.5 h-3.5" /> $5 {potCurrency}
                    </div>
                    <div className="bg-[#1B1D21] text-[#DDD7FE] font-bold text-[9px] px-2 py-0.5 border border-black">
                      #4–10 · $5 each
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {loadingLeaders ? (
              <div className="flex items-center justify-center py-10">
                <span className="neo-btn bg-[#6E54FF] text-white text-xs font-bold px-4 py-2 animate-pulse pointer-events-none">
                  LOADING...
                </span>
              </div>
            ) : leaders.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 gap-2">
                <Trophy className="w-8 h-8 text-[#FFD700]" />
                <span className="text-gray-500 font-bold text-xs uppercase">
                  No trades yet. Be the first!
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                {leaders.map((l) => {
                  const isMe =
                    address &&
                    l.address.toLowerCase() === address.toLowerCase();
                  const isTop10 = l.rank <= 10;
                  const rankIcon =
                    l.rank === 1 ? (
                      <Medal className="w-4 h-4" />
                    ) : l.rank === 2 ? (
                      <Medal className="w-4 h-4" />
                    ) : l.rank === 3 ? (
                      <Medal className="w-4 h-4" />
                    ) : null;
                  const name = l.displayName || l.username || short(l.address);

                  return (
                    <div
                      key={l.address}
                      className={`border-2 shadow-[3px_3px_0px_#000] px-3 py-2.5 ${
                        isMe
                          ? "bg-[#1a0e3e] border-[#6E54FF] shadow-[3px_3px_0px_#6E54FF]"
                          : isTop10
                            ? "bg-[#160b32] border-[#6E54FF]/40"
                            : "bg-[#160b32] border-black"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-8 h-8 flex items-center justify-center shrink-0 border-2 border-black font-extrabold text-xs ${
                            l.rank === 1
                              ? "bg-[#FFD700] text-black"
                              : l.rank === 2
                                ? "bg-[#C0C0C0] text-black"
                                : l.rank === 3
                                  ? "bg-[#CD7F32] text-black"
                                  : "bg-[#1B1D21] text-[#DDD7FE]"
                          }`}
                        >
                          {rankIcon ?? `#${l.rank}`}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-white text-[11px] font-extrabold truncate">
                              {name}
                            </span>
                            {isMe && (
                              <span className="bg-[#85E6FF] text-black text-[7px] font-extrabold px-1 py-0 border border-black">
                                YOU
                              </span>
                            )}
                            {isTop10 && (
                              <span className="bg-[#6E54FF] text-white text-[7px] font-extrabold px-1 py-0 border border-black">
                                TOP 10
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-x-2.5 gap-y-0.5 mt-0.5 flex-wrap">
                            <span className="text-[#85E6FF] text-[9px] font-extrabold flex items-center gap-1">
                              <BarChart2 className="w-3 h-3" />{" "}
                              {l.totalBetted.toFixed(4)} MON
                            </span>
                            <span className="text-[#85E6FF] text-[9px] font-bold">
                              {l.winRate.toFixed(1)}% win
                            </span>
                            <span className="text-gray-400 text-[9px] font-bold">
                              {l.wins}W/{l.totalBets - l.wins}L
                            </span>
                            {l.biggestWin > 0 && (
                              <span className="text-[#DDD7FE] text-[9px] font-bold flex items-center gap-1">
                                <Target className="w-3 h-3" />{" "}
                                {l.biggestWin.toFixed(4)}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          {isTop10 && (l.rewardUsd ?? 0) > 0 ? (
                            <>
                              <div className="bg-[#6E54FF] text-white font-extrabold text-[10px] px-1.5 py-0.5 border border-black leading-none flex items-center gap-1">
                                <Gift className="w-3 h-3" /> $
                                {(l.rewardUsd ?? 0).toFixed(0)} {potCurrency}
                              </div>
                              <div className="text-[8px] text-[#DDD7FE]/70 font-bold mt-0.5">
                                REWARD
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="text-[#85E6FF] font-extrabold text-[10px] leading-none">
                                {l.totalWinnings.toFixed(4)}
                              </div>
                              <div className="text-[8px] text-gray-500 font-bold">
                                MON WON
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── HISTORY TAB ── */}
        {tab === "history" && (
          <div className="flex-1 flex flex-col overflow-hidden bg-[#070412]">
            <div className="shrink-0 px-3 py-2 flex items-center justify-between border-b-2 border-black/20">
              <h2 className="font-extrabold text-[#DDD7FE] text-sm uppercase">
                Trade History
              </h2>
              {historyTotal > 0 && (
                <span className="text-[10px] font-bold text-gray-400">
                  {historyTotal} total
                </span>
              )}
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-3">
              {!address ? (
                <div className="flex flex-col items-center justify-center py-10 gap-2">
                  <span className="text-gray-500 font-bold text-xs uppercase">
                    Connect wallet to see history
                  </span>
                </div>
              ) : historyLoading ? (
                <div className="flex items-center justify-center py-10">
                  <span className="neo-btn bg-[#6E54FF] text-white text-xs font-bold px-4 py-2 animate-pulse pointer-events-none">
                    LOADING...
                  </span>
                </div>
              ) : historyList.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 gap-2">
                  <ScrollText className="w-8 h-8 text-gray-400" />
                  <span className="text-gray-500 font-bold text-xs uppercase">
                    No trades yet
                  </span>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {historyList.map((h) => (
                    <div
                      key={h.betId}
                      className="flex items-center justify-between bg-[#160b32] border-2 border-black shadow-[3px_3px_0px_#000] px-3 py-2"
                    >
                      <div
                        className={`neo-badge text-[10px] font-extrabold px-2 py-0.5
                        ${h.won ? "bg-[#85E6FF] text-black" : "bg-[#FF8EE4] text-black"}`}
                      >
                        {h.won ? "WIN" : "LOSS"}
                      </div>
                      <span className="text-white text-[10px] font-bold">
                        {h.amount} × {h.multiplier.toFixed(1)}x
                      </span>
                      <span
                        className={`text-[10px] font-extrabold ${h.won ? "text-[#85E6FF]" : "text-[#FF8EE4]"}`}
                      >
                        {h.won
                          ? `+${h.payout.toFixed(6)}`
                          : `-${h.amount.toFixed(6)}`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {/* Pagination */}
            {address && historyTotal > 0 && !historyLoading && (
              <div className="shrink-0 border-t-4 border-black bg-[#0E091C] px-3 py-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setHistoryPage((p) => Math.max(0, p - 1))}
                  disabled={historyPage === 0}
                  className="neo-btn bg-[#6E54FF] text-white text-[10px] font-bold px-3 py-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  ← PREV
                </button>
                <span className="text-[10px] font-bold text-white shrink-0">
                  Page {historyPage + 1} of{" "}
                  {Math.max(1, Math.ceil(historyTotal / HISTORY_PAGE_SIZE))}
                </span>
                <button
                  type="button"
                  onClick={() => setHistoryPage((p) => p + 1)}
                  disabled={
                    (historyPage + 1) * HISTORY_PAGE_SIZE >= historyTotal
                  }
                  className="neo-btn bg-[#6E54FF] text-white text-[10px] font-bold px-3 py-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  NEXT →
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ═══════════════ BOTTOM TAB BAR ═══════════════ */}
      <nav className="shrink-0 bg-[#6E54FF] border-t-4 border-black flex items-stretch">
        <TabBtn
          active={tab === "game"}
          label="GAME"
          icon={<Gamepad2 className="w-5 h-5" />}
          onClick={() => setTab("game")}
        />
        <div className="w-[3px] bg-black" />
        <TabBtn
          active={tab === "ranks"}
          label="RANKS"
          icon={<Trophy className="w-5 h-5" />}
          onClick={() => setTab("ranks")}
        />
        <div className="w-[3px] bg-black" />
        <TabBtn
          active={tab === "history"}
          label="HISTORY"
          icon={<ScrollText className="w-5 h-5" />}
          onClick={() => setTab("history")}
        />
      </nav>
    </div>
  );
}

function TabBtn({
  active,
  label,
  icon,
  onClick,
}: {
  active: boolean;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex-1 flex flex-col items-center justify-center py-2 transition-all
        ${
          active
            ? "bg-[#0E091C] text-[#DDD7FE]"
            : "bg-[#6E54FF] text-white hover:bg-[#5a44ee] active:bg-[#4a38da]"
        }`}
    >
      <span className="flex items-center justify-center mb-0.5">{icon}</span>
      <span className="text-[9px] font-extrabold uppercase tracking-wider mt-0.5">
        {label}
      </span>
    </button>
  );
}

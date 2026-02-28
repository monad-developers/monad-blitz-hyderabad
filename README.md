# Hylo: Speculative Prediction Market on Monad

Hylo is a speculative, high-frequency prediction market built natively for the Monad Testnet. It reimagines how users interact with financial data by turning classic asset price charts into an interactive, rapid-execution trading arena.

## Overview

Traditional financial markets and derivatives platforms often present a steep learning curve, relying on complex order books and intimidating interfaces. Hylo strips away this complexity, replacing standard trading mechanics with an intuitive "Box Chart" interface. Users predict the future trajectory of assets by targeting specific price bands at precise future timestamps, receiving instant feedback and payouts based on their accuracy.

By abstracting away the friction of standard trading platforms, Hylo delivers a highly engaging, low-latency speculative experience tailored for the next generation of on-chain consumers.

## Supported Markets

Hylo supports a diverse range of assets, bridging traditional finance and decentralized markets. Real-time, ultra-fast price feeds are powered primarily by the **Pyth Network** oracle infrastructure.

- **Crypto:** Ethereum (ETH), Monad (MON)
- **Metals:** Gold (XAU), Silver (XAG)
- **Stocks:** Tesla (TSLA), Alphabet / Google (GOOGL)

## Core Features & Functionality

- **Dynamic Multipliers:** Payout algorithms automatically adjust multipliers up to 10x based on the market's current volatility, distance from the strike price, and time-to-resolution, presenting a highly strategic alternative to standard binary options.
- **Web2 Speed, Web3 Security:** User deposits and withdrawals are executed on-chain via the Hylo Treasury smart contract on Monad. However, the high-frequency gameplay loop—predicting, resolving, and updating balances—occurs off-chain.
- **Cryptographic Settlement:** When a user is ready to realize their winnings, they request a withdrawal. The internal ledger provisions a cryptographically signed ECDSA payload. The user then submits this signature on-chain to claim their MON.
- **Live Leaderboards & History:** Persistent tracking of user performance, total winnings, win rates, and global network TVL.

## Architectural Design Choices

Developing Hylo required extensive experimentation with real-time data visualization and hybrid state reconciliation to solve for consumer latency.

- **High-Fidelity Rendering:** Sustaining a 60fps chart rendering alongside live WebSocket price feeds required abandoning standard effect-heavy React DOM updates. Instead, we built a custom visualization engine leveraging **D3.js** and optimized `requestAnimationFrame` loops for derived state painting.
- **Instant Off-Chain Resolution:** Fully on-chain options platforms frequently suffer from network delays, high fees, and unresponsive UX. Managing the ledger of active positions off-chain with **Zustand** meant building a state engine capable of instantly resolving user interactions against real-time Pyth price data.
- **Streamlined Smart Contracts:** We engineered a custom Treasury contract utilizing ECDSA signature verification. This approach ensures the platform remains non-custodial in settlement, yet feels fully synchronous and instantaneous in execution during active trading.

## Infrastructure & Stack

- **Network:** Monad Testnet
- **Oracles:** Pyth Network, CoinGecko (fallback)
- **Frontend:** Next.js, React, Zustand, Tailwind CSS, Wagmi, Viem, D3.js
- **Backend / Database:** Next.js Serverless Routes, MongoDB ledger
- **Smart Contract:** Solidity implementation handling verifiable ECDSA claims

## Local Development

To run the client application locally:

1. Clone the repository
2. Install dependencies: `pnpm install`
3. Configure your `.env` variables for the Monad Testnet RPC, MongoDB URI, and the deployed Treasury contract address.
4. Run the development server: `pnpm dev`

Navigate to `http://localhost:3000` to interact with the local instance. Connecting a Monad-compatible wallet is required to interface with the contract.

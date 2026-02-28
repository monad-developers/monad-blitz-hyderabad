import mongoose from 'mongoose';

const tradeSchema = new mongoose.Schema(
  {
    betId: { type: String, required: true },
    userAddress: { type: String, required: true, lowercase: true },
    amount: { type: Number, required: true },
    multiplier: { type: Number, required: true },
    cellId: { type: String, required: true },
    priceTop: { type: Number, required: true },
    priceBottom: { type: Number, required: true },
    roundTimestamp: { type: Number, required: true },
    won: { type: Boolean, required: true },
    payout: { type: Number, required: true },
    endPrice: { type: Number },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

tradeSchema.index({ userAddress: 1, createdAt: -1 });

export const Trade = mongoose.models.Trade || mongoose.model('Trade', tradeSchema);

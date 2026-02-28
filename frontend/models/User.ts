import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    address: { type: String, required: true, unique: true, lowercase: true },
    balance: { type: Number, required: true, default: 0, min: 0 },
    icon: { type: String, default: null },
    deposits: { type: mongoose.Schema.Types.Mixed, default: {} },
    totalDeposited: { type: Number, default: 0, min: 0 },
    totalWithdrawn: { type: Number, default: 0, min: 0 },
    withdrawals: {
      type: [{
        amount: { type: Number, required: true },
        nonce: { type: Number, required: true },
        txHash: { type: String, default: null },
        status: { type: String, enum: ['pending', 'confirmed', 'failed'], default: 'pending' },
        createdAt: { type: Date, default: Date.now },
      }],
      default: [],
    },
  },
  { timestamps: true }
);

export const User = mongoose.models.User || mongoose.model('User', userSchema);

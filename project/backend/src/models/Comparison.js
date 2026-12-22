import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    owner: { type: String, required: true },
    repo: { type: String, required: true },
    issueNumber: { type: Number, required: true },
    recommended: { type: Number, default: null },
    recommendationReason: { type: String, default: '' },
    results: { type: mongoose.Schema.Types.Mixed, required: true }
  },
  { timestamps: true }
);

schema.index({ owner: 1, repo: 1, createdAt: -1 });

export default mongoose.model('Comparison', schema);

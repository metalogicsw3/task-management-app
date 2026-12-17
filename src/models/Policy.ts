import mongoose from 'mongoose';

export type PolicyCategory =
  | 'HR'
  | 'Attendance'
  | 'Leave'
  | 'Code of Conduct'
  | 'IT & Security'
  | 'Finance'
  | 'General'
  | string;

export interface IPolicy {
  _id: string;
  title: string;
  category: PolicyCategory;
  content: string;          // rich text / markdown
  isActive: boolean;
  effectiveDate: Date;
  version: string;          // e.g. "1.0", "2.1"
  createdBy: mongoose.Types.ObjectId;
  updatedBy: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const policySchema = new mongoose.Schema(
  {
    title:         { type: String, required: true, trim: true },
    category:      { type: String, required: true, trim: true, default: 'General' },
    content:       { type: String, required: true },
    isActive:      { type: Boolean, default: true },
    effectiveDate: { type: Date, default: Date.now },
    version:       { type: String, default: '1.0', trim: true },
    createdBy:     { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy:     { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

policySchema.index({ category: 1, isActive: 1 });
policySchema.index({ title: 'text', content: 'text' });

const Policy =
  mongoose.models.Policy || mongoose.model<IPolicy>('Policy', policySchema);

export default Policy;

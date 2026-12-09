import mongoose from 'mongoose';

export interface IEmployeeProfile {
  _id: string;
  userId: mongoose.Types.ObjectId; // ref: User
  employeeId: string; // human-readable, e.g. "EMP-001"
  monthlySalary: number; // PKR
  designation: string;
  department: string;
  joiningDate: Date;
  isActive: boolean;
  /**
   * Warnings issued for unauthorized absences.
   */
  warnings: Array<{
    date: Date;
    reason: string;
    issuedBy: mongoose.Types.ObjectId; // ref: User (admin)
  }>;
  createdAt: Date;
  updatedAt: Date;
}

const warningSchema = new mongoose.Schema(
  {
    date: { type: Date, required: true },
    reason: { type: String, required: true, trim: true },
    issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { _id: true }
);

const employeeProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    employeeId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    monthlySalary: { type: Number, required: true, min: 0, default: 0 },
    designation: { type: String, default: '', trim: true },
    department: { type: String, default: '', trim: true },
    joiningDate: { type: Date, default: Date.now },
    isActive: { type: Boolean, default: true },
    warnings: { type: [warningSchema], default: [] },
  },
  { timestamps: true }
);

// userId index is implicit from unique:true on the field definition
employeeProfileSchema.index({ isActive: 1 });

const EmployeeProfile =
  mongoose.models.EmployeeProfile ||
  mongoose.model<IEmployeeProfile>('EmployeeProfile', employeeProfileSchema);

export default EmployeeProfile;

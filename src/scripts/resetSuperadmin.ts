import { connectDB } from '../config/db';
import { User } from '../models/User';
import bcrypt from 'bcryptjs';

async function resetSuperAdminPassword() {
  await connectDB();
  const superadmin = await User.findOne({ role: 'superadmin' });
  if (superadmin) {
    superadmin.password = await bcrypt.hash('AppSalon2026!', 10);
    superadmin.verified = true;
    superadmin.isActive = true;
    await superadmin.save();
    console.log('SuperAdmin password reset to AppSalon2026! for email:', superadmin.email);
  } else {
    console.log('No superadmin found');
  }
  process.exit(0);
}

resetSuperAdminPassword().catch(console.error);

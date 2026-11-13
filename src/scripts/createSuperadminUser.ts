import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User } from '../models/User';
import { connectDB } from '../config/db';

const createSuperadmin = async () => {
  await connectDB();
  const hashedPassword = await bcrypt.hash('superadmin123', 12);

  const filter = {
    $or: [{ name: 'superadmin' }, { email: 'superadmin@appsalon.com' }],
  };

  let user = await User.findOne(filter);
  if (user) {
    user.name = 'superadmin';
    user.email = 'superadmin@appsalon.com';
    user.password = hashedPassword;
    user.role = 'superadmin';
    user.twoFactorEnabled = false;
    user.verified = true;
    user.isActive = true;
    await user.save();
    console.log('Superadmin user updated:', user.name, user.email);
  } else {
    user = await User.create({
      name: 'superadmin',
      email: 'superadmin@appsalon.com',
      phone: '+5215500000001',
      password: hashedPassword,
      role: 'superadmin',
      twoFactorEnabled: false,
      twoFactorMethod: 'email',
      verified: true,
      isActive: true,
    });
    console.log('Superadmin user created:', user.name, user.email);
  }

  await mongoose.disconnect();
  process.exit(0);
};

createSuperadmin().catch((err) => {
  console.error(err);
  process.exit(1);
});

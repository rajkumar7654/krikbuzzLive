import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import getUserModel from '../models/User.js';

const JWT_SECRET = process.env.JWT_SECRET || 'fallback-secret-key';

export async function hashPassword(password) {
  return await bcrypt.hash(password, 10);
}

export async function comparePassword(password, hash) {
  return await bcrypt.compare(password, hash);
}

export function generateToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (error) {
    return null;
  }
}

export async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL || 'admin@krikbuzz.com';
  const password = process.env.ADMIN_PASSWORD || 'admin123';
  const name = process.env.ADMIN_NAME || 'Admin';

  const User = getUserModel();
  const existing = await User.findOne({ where: { email } });
  if (existing) {
    return;
  }

  const hashedPassword = await hashPassword(password);
  await User.create({
    email,
    password: hashedPassword,
    name,
    role: 'admin'
  });
  console.log('Admin user seeded');
}

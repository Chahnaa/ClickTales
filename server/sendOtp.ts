import 'dotenv/config';
import crypto from 'node:crypto';
import express, { type Request, type Response } from 'express';
import nodemailer from 'nodemailer';
import bodyParser from 'body-parser';

const app = express();
const port = 4000;

// The browser reaches this server through the Vite proxy, so CORS stays off
app.use(bodyParser.json());

// webauthn.ts (passkeys) is unfinished: it lets anyone add a passkey to any email,
// so it stays switched off until it requires a signed-in user.

// Email settings come from .env. Without them, login codes are shown in this terminal.
const emailConfigured = Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: Number(process.env.SMTP_PORT) || 587,
  secure: process.env.SMTP_SECURE === 'true',
  auth: emailConfigured ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
});

// Basic email format validation
function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

// Simple rate limiting: max 5 requests per email per hour
const rateLimitStore = new Map<string, { count: number; resetTime: number }>();

function checkRateLimit(email: string): boolean {
  const now = Date.now();
  const key = email.toLowerCase();
  const windowMs = 60 * 60 * 1000; // 1 hour
  const maxRequests = 5;

  const record = rateLimitStore.get(key);
  if (!record || now > record.resetTime) {
    rateLimitStore.set(key, { count: 1, resetTime: now + windowMs });
    return true;
  }

  if (record.count >= maxRequests) {
    return false;
  }

  record.count++;
  return true;
}

import bcrypt from 'bcrypt'
import { getUserByEmail, createUser, storeOTP, verifyOTP, deleteOTPs } from './db'

interface User {
  id: number
  email: string
  password_hash: string
  name?: string
  username?: string
  role: string
}

app.post('/register', async (req: Request, res: Response) => {
  const { email, password, name, username } = req.body
  if (!email || !password) {
    return res.status(400).json({ success: false, error: 'Email and password are required' })
  }

  const existingUser = getUserByEmail(email)
  if (existingUser) {
    return res.status(409).json({ success: false, error: 'User already exists' })
  }

  try {
    const passwordHash = await bcrypt.hash(password, 10)
    createUser(email, passwordHash, name, username)
    return res.json({ success: true })
  } catch (err) {
    console.error('User registration error:', err)
    return res.status(500).json({ success: false, error: 'Failed to register user' })
  }
})

app.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body
    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'Email and password are required' })
    }

    const user = getUserByEmail(email) as User | undefined
    if (!user) {
      return res.status(401).json({ success: false, error: 'Invalid email or password' })
    }

    const passwordMatch = await bcrypt.compare(password, user.password_hash)
    if (!passwordMatch) {
      return res.status(401).json({ success: false, error: 'Invalid email or password' })
    }

    // For simplicity, no JWT or session management here
    return res.json({ success: true, user: { id: user.id, email: user.email, name: user.name, username: user.username, role: user.role } })
  } catch (error) {
    console.error('Login error:', error)
    return res.status(500).json({ success: false, error: 'Internal server error' })
  }
})

// Stop guessing: five wrong codes cancel the current one
const maxAttempts = 5;
const failedAttempts = new Map<string, number>();

app.post('/send-otp', async (req: Request, res: Response) => {
  const email = String(req.body?.email ?? '').toLowerCase().trim();

  if (!email) {
    return res.status(400).json({ success: false, error: 'Email is required' });
  }

  if (!isValidEmail(email)) {
    return res.status(400).json({ success: false, error: 'Invalid email format' });
  }

  if (!checkRateLimit(email)) {
    return res.status(429).json({ success: false, error: 'Too many OTP requests. Please try again later.' });
  }

  // The code is created here, never in the browser
  const otpCode = crypto.randomInt(100000, 1000000).toString();
  try {
    storeOTP(email, otpCode)
    failedAttempts.delete(email)
  } catch (err) {
    console.error('Failed to store OTP:', err)
    return res.status(500).json({ success: false, error: 'Failed to store OTP' })
  }

  if (!emailConfigured) {
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({ success: false, error: 'Email is not set up on the server' });
    }
    console.log(`Login code for ${email}: ${otpCode}`);
    return res.json({ success: true });
  }

  try {
    const mailOptions = {
      from: `"ClickTales" <${process.env.SMTP_USER}>`,
      to: email,
      subject: 'Your ClickTales OTP Code',
      text: `Dear User,\n\nYour OTP code is: ${otpCode}\n\nPlease use this code to complete your verification. This code is valid for a limited time.\n\n\nThank you for choosing ClickTales.\n\nBest regards,\nThe ClickTales Team`,
      html: `
        <p>Dear User,</p>
        <p>Your OTP code is: <strong>${otpCode}</strong></p>
        <p>Please use this code to complete your verification. This code is valid for a limited time.</p>
        <br/>
        <p>Thank you for choosing ClickTales.</p>
        <p>Best regards,<br/>The ClickTales Team</p>
      `
    };

    await transporter.sendMail(mailOptions);

    res.json({ success: true });
  } catch (err) {
    console.error('OTP send error:', err);
    res.status(500).json({ success: false, error: 'Failed to send OTP email' });
  }
});

app.post('/verify-otp', async (req: Request, res: Response) => {
  const email = String(req.body?.email ?? '').toLowerCase().trim();
  const code = String(req.body?.code ?? '').trim();

  if (!email || !code) {
    return res.status(400).json({ success: false, error: 'Email and OTP code are required' });
  }

  if (!isValidEmail(email)) {
    return res.status(400).json({ success: false, error: 'Invalid email format' });
  }

  try {
    const isValid = verifyOTP(email, code);
    
    if (isValid) {
      failedAttempts.delete(email);
      res.json({ success: true });
    } else {
      const attempts = (failedAttempts.get(email) ?? 0) + 1;
      failedAttempts.set(email, attempts);
      if (attempts >= maxAttempts) deleteOTPs(email);
      res.status(400).json({ success: false, error: 'Invalid or expired OTP code' });
    }
  } catch (err) {
    console.error('OTP verification error:', err);
    res.status(500).json({ success: false, error: 'Failed to verify OTP' });
  }
});

// Error handling middleware
app.use((err: any, req: Request, res: Response, next: any) => {
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ success: false, error: 'Invalid JSON in request body' });
  }
  next(err);
});

app.use((err: any, req: Request, res: Response, next: any) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ success: false, error: 'Internal server error' });
});

if (process.env.NODE_ENV !== 'test') {
  app.listen(port, '127.0.0.1', () => {
    console.log(`Login server listening at http://localhost:${port}`);
    if (!emailConfigured) console.log('Email is not set up: login codes will appear here.');
  });
}

export default app;

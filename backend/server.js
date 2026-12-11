import dns from 'dns';

// Force Google DNS for SRV records only on local Windows environments where ISP DNS can fail SRV lookups
if (process.platform === 'win32') {
  dns.setServers(['8.8.8.8', '8.8.4.4']);
}

import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

import authRoutes from './routes/authRoutes.js';
import vendorRoutes from './routes/vendorRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import serviceRoutes from './routes/serviceRoutes.js';
import adminRoutes from './routes/adminRoutes.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Return 503 immediately on API routes if MongoDB is not connected
app.use('/api', (req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      message: 'Database is currently unavailable. Please check the MongoDB connection.',
    });
  }
  next();
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/vendors', vendorRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/admin', adminRoutes);

let retryTimer = null;
let lastDbError = null;

app.get('/', (req, res) => {
  const connected = mongoose.connection.readyState === 1;
  res.json({
    status: 'EventHub API is running...',
    database: connected ? 'connected' : 'disconnected',
    ...(connected || !lastDbError ? {} : { databaseError: lastDbError }),
  });
});

// Database connection & Server Start
const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 15000,
      heartbeatFrequencyMS: 30000,
      connectTimeoutMS: 15000,
    });
    lastDbError = null;
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    lastDbError = error.message;
    console.error(`Database Connection Error: ${error.message}`);

    if (error.message.includes('Could not connect to any servers') || error.message.includes('MongooseServerSelectionError')) {
      console.warn('IMPORTANT: This often means your IP address is not whitelisted in MongoDB Atlas.');
      console.warn('Please visit: https://www.mongodb.com/docs/atlas/security-whitelist/ to check your whitelist.');
    }

    console.log('Retrying in 10 seconds...');
    clearTimeout(retryTimer);
    retryTimer = setTimeout(connectDB, 10000);
  }
};

app.listen(PORT, () => {
  console.log(`Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
  connectDB();
});

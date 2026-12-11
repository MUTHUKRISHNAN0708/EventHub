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

mongoose.set('bufferCommands', false);

const sanitizeDbError = (message = 'Unknown database error') =>
  String(message).replace(/mongodb(\+srv)?:\/\/[^@\s]+@/gi, 'mongodb$1://***:***@');

let retryTimer = null;
let lastDbError = null;
let connectionPromise = null;
let listenersAttached = false;

const scheduleReconnect = () => {
  if (retryTimer) return;
  console.log('Retrying MongoDB connection in 10 seconds...');
  retryTimer = setTimeout(() => {
    retryTimer = null;
    connectDB();
  }, 10000);
};

const attachConnectionListeners = () => {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on('connected', () => {
    lastDbError = null;
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    console.log(`MongoDB Connected: ${mongoose.connection.host}`);
  });

  mongoose.connection.on('error', (err) => {
    lastDbError = sanitizeDbError(err?.message);
    console.error(`MongoDB Runtime Error: ${lastDbError}`);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('MongoDB Disconnected.');
    scheduleReconnect();
  });
};

const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (connectionPromise) {
    return connectionPromise;
  }

  const mongoUri = process.env.MONGO_URI?.trim();
  if (!mongoUri) {
    lastDbError = 'MONGO_URI environment variable is not configured.';
    console.error(`Database Configuration Error: ${lastDbError}`);
    return null;
  }

  attachConnectionListeners();

  connectionPromise = (async () => {
    try {
      const conn = await mongoose.connect(mongoUri, {
        serverSelectionTimeoutMS: 15000,
        heartbeatFrequencyMS: 30000,
        connectTimeoutMS: 15000,
        maxPoolSize: 10,
      });
      lastDbError = null;
      return conn;
    } catch (error) {
      lastDbError = sanitizeDbError(error?.message);
      console.error(`Database Connection Error: ${lastDbError}`);

      if (
        lastDbError.includes('Could not connect to any servers') ||
        lastDbError.includes('MongooseServerSelectionError')
      ) {
        console.warn('IMPORTANT: Verify MongoDB Atlas cluster status and Network Access whitelist (0.0.0.0/0 for Render).');
      }

      scheduleReconnect();
      return null;
    } finally {
      connectionPromise = null;
    }
  })();

  return connectionPromise;
};

// Middleware
app.use(cors());
app.use(express.json());

// Ensure database is connected before executing database-dependent API routes
app.use('/api', async (req, res, next) => {
  if (mongoose.connection.readyState !== 1 && connectionPromise) {
    await Promise.race([
      connectionPromise,
      new Promise((resolve) => setTimeout(resolve, 5000)),
    ]);
  }

  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      message: 'Database is currently unavailable. Please check the MongoDB connection.',
    });
  }

  return next();
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/vendors', vendorRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/admin', adminRoutes);

app.get('/', (req, res) => {
  const connected = mongoose.connection.readyState === 1;
  res.json({
    status: 'EventHub API is running...',
    database: connected ? 'connected' : 'disconnected',
    ...(connected || !lastDbError ? {} : { databaseError: lastDbError }),
  });
});

app.listen(PORT, () => {
  console.log(`Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
  connectDB();
});

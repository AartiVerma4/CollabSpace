import mongoose from 'mongoose';

export const connectDB = async () => {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.warn('⚠️  MONGODB_URI not set — running in DEMO mode (in-memory, no persistence)');
    process.env.DEMO_MODE = 'true';
    return;
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 8000,   // fail fast instead of 30s
      connectTimeoutMS: 8000,
      socketTimeoutMS: 20000,
    });
    console.log(`✅ MongoDB Connected: ${mongoose.connection.host}`);
  } catch (error) {
    console.error(`❌ MongoDB Connection Error: ${error.message}`);
    console.warn('⚠️  Falling back to DEMO mode (in-memory, no persistence)');
    process.env.DEMO_MODE = 'true';
  }
};

import mongoose from 'mongoose';

const cached = globalThis._mongooseCache || { conn: null, promise: null };
globalThis._mongooseCache = cached;

/**
 * Connect to MongoDB instance using connection URI from environment variables.
 * Reuses cached connections across warm serverless invocations.
 */
export const connectDB = async () => {
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/tripmate';

  if (!cached.promise) {
    cached.promise = mongoose.connect(mongoUri).then((conn) => {
      console.log(
        `[MongoDB] Connected successfully to host: ${conn.connection.host}, database: ${conn.connection.name}`
      );
      return conn;
    });
  }

  try {
    cached.conn = await cached.promise;
    return cached.conn;
  } catch (error) {
    cached.promise = null;
    console.error(`[MongoDB] Connection error: ${error.message}`);
    throw error;
  }
};

import serverless from 'serverless-http';
import app from '../../src/app.js';
import { connectDB } from '../../src/config/db.js';

const expressHandler = serverless(app);

let connectionPromise;

export const handler = async (event, context) => {
  try {
    if (!connectionPromise) {
      connectionPromise = connectDB(process.env.MONGODB_URI)
        .catch((error) => {
          connectionPromise = undefined;
          throw error;
        });
    }

    await connectionPromise;

    return await expressHandler(event, context);
  } catch (error) {
    console.error('Backend error:', error.message);

    return {
      statusCode: 503,
      body: JSON.stringify({
        error: 'Backend service unavailable'
      })
    };
  }
};
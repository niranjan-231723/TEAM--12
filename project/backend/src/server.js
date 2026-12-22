import 'dotenv/config';
import app from './app.js';
import { connectDB } from './config/db.js';

try {
  await connectDB(process.env.MONGODB_URI);
  const port = Number(process.env.PORT || 5000);
  const host = process.env.HOST || '127.0.0.1';
  app.listen(port, host, () => console.log(`Backend listening at http://${host}:${port}`));
} catch (err) {
  console.error('Startup failed:', err.message);
  process.exit(1);
}

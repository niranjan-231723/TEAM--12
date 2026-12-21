import 'dotenv/config';
import app from './app.js';
import { connectDB } from './config/db.js';
try {
  await connectDB(process.env.MONGODB_URI);
  const port=Number(process.env.PORT || 5000);
  app.listen(port,'127.0.0.1',()=>console.log(`Backend listening at http://127.0.0.1:${port}`));
} catch (err) { console.error('Startup failed:',err.message); process.exit(1); }

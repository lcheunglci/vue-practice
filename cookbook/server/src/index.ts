import express from 'express';
import cors from 'cors';
import recipesRouter from './routes/recipes';
import tagsRouter from './routes/tags';

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use('/api/recipes', recipesRouter);
app.use('/api/tags', tagsRouter);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 404 handler for unknown API routes
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Centralized error handler (4-param signature is required by Express)
app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('[server] Unhandled error:', err);
  const statusCode = typeof err?.status === 'number' ? err.status : 500;
  res.status(statusCode).json({ error: err.message || 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

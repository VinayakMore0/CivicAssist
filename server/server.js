const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const helmet = require('helmet');
const mongoSanitize = require('express-mongo-sanitize');
const rateLimit = require('express-rate-limit');
const { errorHandler, notFound } = require('./middleware/errorMiddleware');
const connectDB = require('./config/db');

dotenv.config();

const app = express();

app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_URL || "http://localhost:5173" }));
app.use(express.json()); // parse the body FIRST
app.use(mongoSanitize()); // then sanitize it (it was running before the body existed)

// General API limit
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: {
    message:
      "Too many requests from this IP, please try again after 15 minutes",
  },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api", apiLimiter);

// Strict limit for login, register and password reset
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { message: "Too many attempts, please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api/auth/login", authLimiter);
app.use("/api/auth/register", authLimiter);
app.use("/api/auth/forgot", authLimiter);

app.use(express.json());

const PORT = process.env.PORT || 5000;

// Connect DB
connectDB();

// Routes
// ... existing code ...
app.use('/api/auth', require('./routes/auth'));
app.use('/api/issues', require('./routes/issues'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api/ai', require('./routes/ai'));
app.use("/api/triage", require("./routes/triage"));
app.use('/api/upload', require('./routes/upload')); // Add this line
// Nested comments route
app.use('/api/issues/:issueId/comments', require('./routes/comments'));
app.use('/api/issues/:issueId/evidence', require('./routes/evidence'));
app.use('/api/issues/:issueId/activity', require('./routes/activity'));
// ... existing code ...


app.get('/', (req, res) => res.send({ ok: true, message: 'Civic-Assist API' }));

const path = require('path');

// Serve frontend build (for production)
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../client/dist')));

  app.get('*', (req, res) => {
    res.sendFile(path.resolve(__dirname, '../client', 'dist', 'index.html'));
  });
}



// Handle unhandled routes
app.use(notFound);
// Centralized Error Handler
app.use(errorHandler);

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

const broken = ;
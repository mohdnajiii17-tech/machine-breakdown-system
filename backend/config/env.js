import dotenv from 'dotenv';

// Load .env before any module reads process.env (JWT secrets, CORS, DB URL).
dotenv.config();

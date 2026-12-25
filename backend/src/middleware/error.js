import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';

export const notFound = (req, res) => {
  res.status(404).json({ error: 'Route not found' });
};

export const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'File is larger than the 15 MB limit' });
    }
    return res.status(400).json({ error: err.message });
  }

  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      error: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
  }

  if (err?.code === '23505') {
    return res.status(409).json({ error: 'That record already exists' });
  }

  console.error(err);
  return res.status(500).json({ error: 'Something went wrong on the server' });
};

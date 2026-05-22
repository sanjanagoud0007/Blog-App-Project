import dotenv from 'dotenv'
dotenv.config()

import express from 'express'
import mongoose from 'mongoose'
import cookieParser from 'cookie-parser'
import cors from 'cors'

import { userRoute } from './APIs/UserAPI.js'
import { authorRoute } from './APIs/AuthorAPI.js'
import { adminRoute } from './APIs/AdminAPI.js'
import { commonRouter } from './APIs/CommonAPI.js'

const app = express()

// ================= CORS =================

const allowedOrigins = (
  process.env.CORS_ORIGINS ||
  process.env.CLIENT_ORIGIN ||
  'http://localhost:5173'
)
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean)

if (process.env.TRUST_PROXY === 'true') {
  app.set('trust proxy', 1)
}

app.use(
  cors({
    origin: function (origin, callback) {
      // allow requests with no origin
      // like mobile apps or postman
      if (!origin) return callback(null, true)

      if (allowedOrigins.includes(origin)) {
        return callback(null, true)
      }

      return callback(
        new Error(`CORS blocked for origin: ${origin}`),
        false
      )
    },
    credentials: true,
  })
)

// ================= MIDDLEWARE =================

app.use(express.json())
app.use(cookieParser())

// ================= HEALTH ROUTE =================

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
  })
})

// ================= API ROUTES =================

app.use('/users', userRoute)
app.use('/authors', authorRoute)
app.use('/admins', adminRoute)
app.use('/common', commonRouter)

// ================= INVALID ROUTE =================

app.use((req, res) => {
  res.status(404).json({
    message: `${req.url} is invalid path`,
  })
})

// ================= GLOBAL ERROR HANDLER =================

app.use((err, req, res, next) => {
  console.error('Error name:', err.name)
  console.error('Error code:', err.code)
  console.error('Full error:', err)

  // mongoose validation error
  if (err.name === 'ValidationError') {
    return res.status(400).json({
      message: 'Validation error',
      error: err.message,
    })
  }

  // mongoose cast error
  if (err.name === 'CastError') {
    return res.status(400).json({
      message: 'Invalid data format',
      error: err.message,
    })
  }

  // strict mode error
  if (err.name === 'StrictModeError') {
    return res.status(400).json({
      message: 'Strict mode error',
      error: err.message,
    })
  }

  // duplicate key error
  const errCode =
    err.code ??
    err.cause?.code ??
    err.errorResponse?.code

  const keyValue =
    err.keyValue ??
    err.cause?.keyValue ??
    err.errorResponse?.keyValue

  if (errCode === 11000) {
    const field = Object.keys(keyValue)[0]
    const value = keyValue[field]

    return res.status(409).json({
      message: `${field} "${value}" already exists`,
    })
  }

  // custom errors
  if (err.status) {
    return res.status(err.status).json({
      message: err.message,
    })
  }

  // default server error
  res.status(500).json({
    message: 'Server side error',
  })
})

// ================= DATABASE CONNECTION =================

async function connectDB() {
  try {
    const mongoURI = process.env.MONGO_URI

    if (!mongoURI) {
      throw new Error('MONGO_URI missing in environment variables')
    }

    console.log('Connecting to MongoDB...')

    await mongoose.connect(mongoURI)

    console.log('MongoDB connected successfully')

    const port = process.env.PORT || 5000

    app.listen(port, () => {
      console.log(`Server running on port ${port}`)
    })
  } catch (err) {
    console.error('DB connection failed')
    console.error(err.message)
    process.exit(1)
  }
}

connectDB()
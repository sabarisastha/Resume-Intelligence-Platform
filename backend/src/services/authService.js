
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../config/db.js';
import config from '../config/index.js';


/*
AUTH SERVICE FLOW:

REGISTER:
1. Receive user details from authController.
2. Check whether email already exists.
3. If email exists -> return error 409.
4. Hash the password using bcrypt.
5. Insert user details into PostgreSQL.
6. Generate JWT token.
7. Return user and token.

LOGIN:
1. Receive email and password from authController.
2. Find user using email.
3. If user doesn't exist -> return error 401.
4. Compare entered password with stored password hash.
5. If password is incorrect -> return error 401.
6. Generate JWT token.
7. Return user details and token.

PROFILE:
1. Receive user ID from authController.
2. Find user using ID.
3. If user doesn't exist -> return error 404.
4. Return user profile.

JWT GENERATION:
1. Receive user ID and email.
2. Sign the data using JWT secret.
3. Apply token expiration.
4. Return generated token.

DATABASE:
config/db.js

JWT CONFIGURATION:
config/index.js

NEXT FILE:
authController.js
*/


// Generate JWT token
function generateToken(user) {
    return jwt.sign(
        { id: user.id, email: user.email },
        config.jwt.secret,
        { expiresIn: config.jwt.expiresIn }
    );
}

// Register new user
export async function registerUser(userData) {

    const {
        email, password, full_name,
        phone, linkedin_url, github_url, portfolio_url
    } = userData;

    // Check whether email already exists
    const check = await pool.query(
        'SELECT id FROM users WHERE email = $1',
        [email]
    );

    if (check.rows.length > 0) {
        const error = new Error('Email already registered');
        error.status = 409;
        throw error;
    }

    // Encrypt password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Insert new user into database
    const result = await pool.query(
        `INSERT INTO users
        (email, password_hash, full_name, phone, linkedin_url, github_url, portfolio_url)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id, email, full_name, phone, linkedin_url, github_url, portfolio_url, created_at`,
        [
            email,
            hashedPassword,
            full_name,
            phone || null,
            linkedin_url || null,
            github_url || null,
            portfolio_url || null
        ]
    );

    const user = result.rows[0];

    return {
        user,
        token: generateToken(user)
    };
}

// Login existing user
export async function loginUser(email, password) {

    // Find user by email
    const result = await pool.query(
        `SELECT id, email, password_hash, full_name, phone,
         linkedin_url, github_url, portfolio_url
         FROM users WHERE email = $1`,
        [email]
    );

    if (result.rows.length === 0) {
        const error = new Error('Invalid email or password');
        error.status = 401;
        throw error;
    }

    const user = result.rows[0];

    // Check password
    const isPasswordCorrect = await bcrypt.compare(
        password,
        user.password_hash
    );

    if (!isPasswordCorrect) {
        const error = new Error('Invalid email or password');
        error.status = 401;
        throw error;
    }

    // Remove password hash before sending user data
    delete user.password_hash;

    return {
        user,
        token: generateToken(user)
    };
}

// Get logged-in user's profile
export async function getUserProfile(userId) {

    const result = await pool.query(
        `SELECT id, email, full_name, phone, linkedin_url,
         github_url, portfolio_url, created_at
         FROM users WHERE id = $1`,
        [userId]
    );

    if (result.rows.length === 0) {
        const error = new Error('User not found');
        error.status = 404;
        throw error;
    }

    return result.rows[0];
}

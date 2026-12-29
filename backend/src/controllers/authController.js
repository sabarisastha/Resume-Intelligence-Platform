
import * as authService from '../services/authService.js';

/*
AUTH CONTROLLER FLOW:

REGISTER:
1. Receive registration details from req.body.
2. Validate required fields.
3. Check password length.
4. Call authService.registerUser().
5. Return user and token with status 201.

NEXT FILE:
services/authService.js

LOGIN:
1. Receive email and password from req.body.
2. Validate required fields.
3. Call authService.loginUser().
4. Return user and token.

NEXT FILE:
services/authService.js

PROFILE:
1. Receive authenticated user ID from req.user.id.
2. Call authService.getUserProfile().
3. Return user profile.

NEXT FILE:
services/authService.js

ERROR HANDLING:
1. Catch service errors.
2. Return the error status and message.
3. Use status 500 if no status is provided.

REQUEST ENTRY:
authRoutes.js
*/

// Register user
export async function register(req, res) {

    try {
        const { email, password, full_name } = req.body;

        // Check required fields
        if (!email || !password || !full_name) {
            return res.status(400).json({
                message: 'Email, password, and full name are required'
            });
        }

        // Check password length
        if (password.length < 6) {
            return res.status(400).json({
                message: 'Password must be at least 6 characters'
            });
        }

        const result = await authService.registerUser(req.body);

        res.status(201).json(result);

    } catch (error) {
        console.error('[AuthController] register:', error.message);
        res.status(error.status || 500).json({
            message: error.message
        });
    }
}

// Login user
export async function login(req, res) {

    try {
        const { email, password } = req.body;

        // Check required fields
        if (!email || !password) {
            return res.status(400).json({
                message: 'Email and password are required'
            });
        }

        const result = await authService.loginUser(email, password);

        res.json(result);

    } catch (error) {
        console.error('[AuthController] login:', error.message);
        res.status(error.status || 500).json({
            message: error.message
        });
    }
}

// Get logged-in user's profile
export async function getProfile(req, res) {

    try {
        const user = await authService.getUserProfile(req.user.id);

        res.json(user);

    } catch (error) {
        console.error('[AuthController] getProfile:', error.message);
        res.status(error.status || 500).json({
            message: error.message
        });
    }
}

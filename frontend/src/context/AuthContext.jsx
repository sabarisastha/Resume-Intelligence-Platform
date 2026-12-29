
import React, { createContext, useState, useEffect, useContext } from 'react';
import api from '../api/axios';


/*
AUTHENTICATION FLOW:

1. Application starts -> AuthProvider runs.
2. Check localStorage for an existing token.
3. If token exists -> call GET /auth/profile.
4. If profile is valid -> store user details.
5. If token is invalid -> remove token and logout user.
6. If server/network fails -> mark authentication as unavailable.

LOGIN:
1. login(email, password) is called.
2. Send POST /auth/login.
3. Receive user and token.
4. Store token in localStorage.
5. Update user state.

REGISTER:
1. register(userData) is called.
2. Send POST /auth/register.
3. Receive user and token.
4. Store token in localStorage.
5. Update user state.

LOGOUT:
1. Remove token from localStorage.
2. Clear user state.

NEXT FILE:
Frontend -> api/axios.js
Backend -> authRoutes.js
*/


const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(
    Boolean(localStorage.getItem('token'))
  );
  const [authUnavailable, setAuthUnavailable] = useState(false);

  // Restore existing session
  const restoreSession = async () => {

    const token = localStorage.getItem('token');

    if (!token) {
      setLoading(false);
      return;
    }

    try {
      const response = await api.get('/auth/profile');

      setUser(response.data);
      setAuthUnavailable(false);
    }
    catch (error) {

      if ([401, 403].includes(error.response?.status)) {

        localStorage.removeItem('token');
        setUser(null);
        setAuthUnavailable(false);

      } else {
        setAuthUnavailable(true);
      }
    }
    finally {
      setLoading(false);
    }
  };

  // Check session when application starts
  useEffect(() => {
    restoreSession();
  }, []);

  // Retry profile request
  const retryProfile = () => {
    setLoading(true);
    return restoreSession();
  };

  // Login
  const login = async (email, password) => {

    const response = await api.post('/auth/login', {
      email,
      password
    });

    localStorage.setItem('token', response.data.token);
    setUser(response.data.user);
    setAuthUnavailable(false);

    return response.data;
  };

  // Register
  const register = async (userData) => {

    const response = await api.post('/auth/register', userData);

    localStorage.setItem('token', response.data.token);
    setUser(response.data.user);
    setAuthUnavailable(false);

    return response.data;
  };

  // Logout
  const logout = () => {

    localStorage.removeItem('token');
    setUser(null);
    setAuthUnavailable(false);
  };

  return (
    <AuthContext.Provider value={{
      user,
      login,
      register,
      logout,
      loading,
      authUnavailable,
      retryProfile
    }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

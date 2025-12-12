import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

export const useSocket = () => {
  const context = useContext(SocketContext);
  return context;
};

export const SocketProvider = ({ children }) => {
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [liveMatches, setLiveMatches] = useState([]);
  const { user } = useAuth();

  useEffect(() => {
    // Socket.io is optional - we'll use polling for real-time updates instead
    // This can be enhanced with actual Socket.io server later
    setConnected(true);
    
    return () => {
      if (socket) {
        socket.disconnect();
      }
    };
  }, [user]);

  const subscribeToMatch = useCallback((matchId) => {
    if (socket && connected) {
      socket.emit('join_match', { match_id: matchId });
    }
  }, [socket, connected]);

  const unsubscribeFromMatch = useCallback((matchId) => {
    if (socket && connected) {
      socket.emit('leave_match', { match_id: matchId });
    }
  }, [socket, connected]);

  const value = {
    socket,
    connected,
    liveMatches,
    setLiveMatches,
    subscribeToMatch,
    unsubscribeFromMatch
  };

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
};

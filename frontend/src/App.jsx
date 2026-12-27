import { useState, useEffect, useRef } from 'react';
import { Circle, Users, MessageSquare, Trophy, Zap, Mic, LogIn, UserPlus } from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
const WS_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:3000/ws';

function App() {
  const [matchId, setMatchId] = useState('demo');
  const [score, setScore] = useState(null);
  const [balls, setBalls] = useState([]);
  const [chat, setChat] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [commentary, setCommentary] = useState('');
  const [connected, setConnected] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [showLogin, setShowLogin] = useState(false);
  const [showSignup, setShowSignup] = useState(false);
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('token'));
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [signupForm, setSignupForm] = useState({ email: '', password: '', name: '' });
  const [matchInfo, setMatchInfo] = useState(null);
  const [currentBatter, setCurrentBatter] = useState(null);
  const [currentBowler, setCurrentBowler] = useState(null);
  const [partnership, setPartnership] = useState(null);
  const [battingOrder, setBattingOrder] = useState([]);
  const [bowlingOrder, setBowlingOrder] = useState([]);
  const [striker, setStriker] = useState(null);
  const [nonStriker, setNonStriker] = useState(null);
  const [predictionBucket, setPredictionBucket] = useState('');
  const [predictionMade, setPredictionMade] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [stats, setStats] = useState(null);
  const [ws, setWs] = useState(null);
  const [ballAnimation, setBallAnimation] = useState(null);
  const [voiceEnabled, setVoiceEnabled] = useState(localStorage.getItem('voiceEnabled') === 'true');
  const [chatHistory, setChatHistory] = useState([]);
  const chatEndRef = useRef(null);
  const wsRef = useRef(null);
  const reconnectTimeoutRef = useRef(null);
  const heartbeatIntervalRef = useRef(null);
  const reconnectAttemptsRef = useRef(0);

  // Auto-scroll chat to bottom when new messages arrive
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory]);

  // WebSocket connection with proper reconnection
  const connectWebSocket = () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    const websocket = new WebSocket(`${WS_URL}?matchId=${matchId}`);
    wsRef.current = websocket;

    websocket.onopen = () => {
      setConnected(true);
      reconnectAttemptsRef.current = 0;
      console.log('WebSocket connected');
      setChat([]);
      setChatHistory([]);
    };

    websocket.onmessage = (event) => {
      const data = JSON.parse(event.data);

      if (data.type === 'ball') {
        setScore(data.score);
        setBalls(prev => [...prev.slice(-19), data]);
        if (data.commentary) {
          setCommentary(data.commentary);
        }
        setCurrentBatter(data.batter);
        setCurrentBowler(data.bowler);
        setStriker(data.batter);
        setNonStriker(data.nonStriker);
        playBallSound(data);
      }

      if (data.type === 'match') {
        setMatchInfo(data.match);
        if (data.match?.state) {
          setBattingOrder(data.match.state.battingOrder || []);
          if (data.match.state.bowlingSquad) {
            const eligibleBowlers = [...data.match.state.bowlingSquad.bowlers, ...data.match.state.bowlingSquad.allRounders];
            setBowlingOrder(eligibleBowlers || []);
          }
          setScore(data.match.state.score);
        }
      }

      if (data.type === 'chat') {
        setChat(prev => [...prev.slice(-49), data]);
        setChatHistory(prev => [...prev.slice(-49), data]);
      }

      if (data.type === 'chat_cleared') {
        setChat([]);
        setChatHistory([]);
      }

      if (data.type === 'leaderboard') {
        setLeaderboard(data.leaderboard);
      }

      if (data.type === 'ping') {
        websocket.send(JSON.stringify({ type: 'pong' }));
      }
    };

    websocket.onclose = () => {
      setConnected(false);
      console.log('WebSocket disconnected');
      
      // Attempt to reconnect with exponential backoff
      if (reconnectAttemptsRef.current < 10) {
        const delay = Math.min(1000 * Math.pow(2, reconnectAttemptsRef.current), 30000);
        reconnectAttemptsRef.current++;
        
        reconnectTimeoutRef.current = setTimeout(() => {
          console.log(`Reconnecting... attempt ${reconnectAttemptsRef.current}`);
          connectWebSocket();
        }, delay);
      }
    };

    websocket.onerror = (error) => {
      console.error('WebSocket error:', error);
    };

    setWs(websocket);
  };

  useEffect(() => {
    connectWebSocket();

    // Heartbeat to keep connection alive
    heartbeatIntervalRef.current = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'ping' }));
      }
    }, 30000);

    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (heartbeatIntervalRef.current) {
        clearInterval(heartbeatIntervalRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [matchId]);

  useEffect(() => {
    if (token) {
      fetch(`${API_URL.replace('/api', '')}/api/auth/me`, {
        headers: { 'Authorization': `Bearer ${token}` }
      })
        .then(res => res.json())
        .then(data => setUser(data.user))
        .catch(() => {});
    }
  }, [token]);

  useEffect(() => {
    const fetchLeaderboard = async () => {
      try {
        const res = await fetch(`${API_URL}/matches/${matchId}/leaderboard`);
        const data = await res.json();
        setLeaderboard(data.leaderboard || []);
      } catch (error) {
        console.error('Leaderboard error:', error);
      }
    };
    fetchLeaderboard();
    const interval = setInterval(fetchLeaderboard, 10000);
    return () => clearInterval(interval);
  }, [matchId]);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await fetch(`${API_URL}/matches/${matchId}/stats`);
        const data = await res.json();
        setStats(data);
      } catch (error) {
        console.error('Stats error:', error);
      }
    };
    fetchStats();
    const interval = setInterval(fetchStats, 10000);
    return () => clearInterval(interval);
  }, [matchId]);

  useEffect(() => {
    const fetchMatchInfo = async () => {
      try {
        const res = await fetch(`${API_URL}/matches/${matchId}`);
        const data = await res.json();
        console.log('Match info:', data);
        if (data.match) {
          setMatchInfo(data.match);
          if (data.match.state) {
            setBattingOrder(data.match.state.battingOrder || []);
            if (data.match.state.bowlingSquad) {
              const eligibleBowlers = [...data.match.state.bowlingSquad.bowlers, ...data.match.state.bowlingSquad.allRounders];
              setBowlingOrder(eligibleBowlers || []);
            }
            setScore(data.match.state.score);
          }
        }
      } catch (error) {
        console.error('Match info error:', error);
      }
    };
    fetchMatchInfo();
    const interval = setInterval(fetchMatchInfo, 5000);
    return () => clearInterval(interval);
  }, [matchId]);

  useEffect(() => {
    const fetchChatHistory = async () => {
      try {
        const res = await fetch(`${API_URL}/matches/${matchId}/chat`);
        const data = await res.json();
        if (data.messages) {
          setChat(data.messages);
        }
      } catch (error) {
        console.error('Chat history error:', error);
      }
    };
    fetchChatHistory();
  }, [matchId]);

  const startListening = () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      alert('Speech recognition not supported in this browser');
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onresult = (event) => {
      const text = event.results[0][0].transcript;
      setTranscript(text);
      setIsListening(false);
      
      // Send as chat message
      sendChatMessage(text);
    };

    recognition.onerror = () => {
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognition.start();
  };

  const sendChatMessage = (text) => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      const message = {
        type: 'chat',
        text: text,
        userId: user?.id || null,
        userName: user?.name || 'Guest',
        timestamp: new Date().toISOString()
      };
      ws.send(JSON.stringify(message));
      // Add to local chat immediately for better UX
      setChat(prev => [...prev.slice(-49), message]);
      setChatHistory(prev => [...prev.slice(-49), message]);
    } else {
      alert('Not connected to server');
    }
  };

  const enableVoice = () => {
    console.log('Enable voice clicked');
    if ('speechSynthesis' in window) {
      console.log('Speech synthesis supported');
      // Cancel any existing speech
      speechSynthesis.cancel();
      
      // Try to get voices first
      const voices = speechSynthesis.getVoices();
      console.log('Available voices:', voices.length);
      
      // Set voice enabled immediately and save to localStorage
      setVoiceEnabled(true);
      localStorage.setItem('voiceEnabled', 'true');
      
      // Test speech synthesis immediately
      const test = new SpeechSynthesisUtterance('Voice commentary enabled');
      test.volume = 1.0;
      test.rate = 1.0; // Normal speed
      test.pitch = 1.0;
      test.lang = 'en-US';
      
      // Try to use a specific voice
      if (voices.length > 0) {
        const englishVoice = voices.find(v => v.lang.includes('en'));
        if (englishVoice) {
          test.voice = englishVoice;
          console.log('Using voice:', englishVoice.name);
        }
      }
      
      test.onstart = () => {
        console.log('Speech started successfully');
      };
      
      test.onend = () => {
        console.log('Speech ended');
      };
      
      test.onerror = (e) => {
        console.error('Speech error:', e.error, e.message);
      };
      
      speechSynthesis.speak(test);
      alert('Voice commentary enabled! Now you will hear commentary for each ball.');
    } else {
      console.error('Speech synthesis not supported');
      alert('Speech synthesis not supported in this browser');
    }
  };

  const playBallSound = (ballData) => {
    // Check voice from localStorage for persistence
    const isVoiceEnabled = localStorage.getItem('voiceEnabled') === 'true';
    console.log('playBallSound called, localStorage voiceEnabled:', localStorage.getItem('voiceEnabled'), 'isVoiceEnabled:', isVoiceEnabled, 'ballData:', ballData);
    
    let announcement = '';
    
    if (ballData.wicket) {
      announcement = 'Wicket';
      setBallAnimation('wicket');
    } else if (ballData.extra === 'no-ball') {
      announcement = 'No ball';
      setBallAnimation('no-ball');
    } else if (ballData.extra === 'wide') {
      announcement = 'Wide';
      setBallAnimation('wide');
    } else if (ballData.runs === 6) {
      announcement = 'Six';
      setBallAnimation('six');
    } else if (ballData.runs === 4) {
      announcement = 'Four';
      setBallAnimation('four');
    } else if (ballData.runs === 1) {
      announcement = 'One';
      setBallAnimation('one');
    } else if (ballData.runs === 2) {
      announcement = 'Two';
      setBallAnimation('two');
    } else if (ballData.runs === 3) {
      announcement = 'Three';
      setBallAnimation('three');
    } else if (ballData.runs === 5) {
      announcement = 'Five';
      setBallAnimation('five');
    } else {
      announcement = 'Dot ball';
      setBallAnimation('dot');
    }
    
    // Speak immediately if voice is enabled
    if (isVoiceEnabled && 'speechSynthesis' in window) {
      console.log('Speaking immediately:', announcement);
      
      // Cancel previous speech to avoid backlog
      speechSynthesis.cancel();
      
      const utterance = new SpeechSynthesisUtterance(announcement);
      utterance.volume = 1.0;
      utterance.rate = 1.0; // Normal speed (1x)
      utterance.pitch = 1.0;
      utterance.lang = 'en-US';
      
      utterance.onerror = (e) => {
        console.error('Speech error:', e);
      };
      
      speechSynthesis.speak(utterance);
    } else {
      console.log('Voice not enabled');
    }
    
    // Clear animation after 2 seconds
    setTimeout(() => setBallAnimation(null), 2000);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_URL.replace('/api', '')}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loginForm)
      });
      const data = await res.json();
      if (res.ok && data.token) {
        setToken(data.token);
        setUser(data.user);
        localStorage.setItem('token', data.token);
        setShowLogin(false);
        alert('Login successful!');
      } else {
        alert(data.error || 'Login failed');
      }
    } catch (error) {
      console.error('Login error:', error);
      alert('Login failed. Please try again.');
    }
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_URL.replace('/api', '')}/api/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(signupForm)
      });
      const data = await res.json();
      if (res.ok && data.token) {
        setToken(data.token);
        setUser(data.user);
        localStorage.setItem('token', data.token);
        setShowSignup(false);
        alert('Signup successful!');
      } else {
        alert(data.error || 'Signup failed');
      }
    } catch (error) {
      console.error('Signup error:', error);
      alert('Signup failed. Please try again.');
    }
  };

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('token');
  };

  const handlePrediction = async (e) => {
    e.preventDefault();
    if (!token || !predictionBucket) {
      alert('Please login and select a prediction bucket');
      return;
    }

    try {
      const currentOver = score ? Math.floor(parseFloat(score.overs)) : 0;
      const currentInnings = matchInfo?.state?.innings || 1;

      console.log('Submitting prediction:', { currentOver, currentInnings, predictionBucket });

      const res = await fetch(`${API_URL}/matches/${matchId}/predictions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          innings: currentInnings,
          over: currentOver + 1,
          bucket: predictionBucket
        })
      });
      
      const data = await res.json();
      console.log('Prediction response:', data);
      
      if (res.ok) {
        setPredictionMade(true);
        setPredictionBucket('');
        alert('Prediction submitted successfully!');
      } else {
        alert(data.error || 'Prediction failed');
      }
    } catch (error) {
      console.error('Prediction error:', error);
      alert('Prediction failed. Please try again.');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-900 via-green-800 to-emerald-900 text-white">
      <header className="bg-black/30 backdrop-blur-sm border-b border-white/10">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Circle className="w-8 h-8 text-yellow-400" />
            <h1 className="text-2xl font-bold">Krikbuzz Live</h1>
          </div>
          <div className="flex items-center gap-4">
            <div className={`flex items-center gap-2 ${connected ? 'text-green-400' : 'text-red-400'}`}>
              <div className={`w-2 h-2 rounded-full ${connected ? 'bg-green-400' : 'bg-red-400'} animate-pulse`} />
              {connected ? 'Live' : 'Disconnected'}
            </div>
            {!voiceEnabled && (
              <button
                onClick={enableVoice}
                className="flex items-center gap-2 px-3 py-1 bg-blue-500 hover:bg-blue-600 rounded-lg text-sm transition"
              >
                🔊 Enable Voice
              </button>
            )}
            {voiceEnabled && (
              <button
                onClick={() => {
                  setVoiceEnabled(false);
                  localStorage.setItem('voiceEnabled', 'false');
                }}
                className="flex items-center gap-2 px-3 py-1 bg-red-500 hover:bg-red-600 rounded-lg text-sm transition"
              >
                🔇 Disable Voice
              </button>
            )}
            {user ? (
              <div className="flex items-center gap-3">
                <span className="text-sm">{user.name}</span>
                <button onClick={handleLogout} className="text-sm bg-red-500 hover:bg-red-600 px-3 py-1 rounded-lg transition">
                  Logout
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button onClick={() => setShowLogin(true)} className="flex items-center gap-1 text-sm bg-blue-500 hover:bg-blue-600 px-3 py-1 rounded-lg transition">
                  <LogIn className="w-4 h-4" />
                  Login
                </button>
                <button onClick={() => setShowSignup(true)} className="flex items-center gap-1 text-sm bg-green-500 hover:bg-green-600 px-3 py-1 rounded-lg transition">
                  <UserPlus className="w-4 h-4" />
                  Signup
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-gradient-to-br from-indigo-900/50 via-purple-900/50 to-pink-900/50 backdrop-blur-sm rounded-2xl p-6 border border-purple-500/30 shadow-2xl shadow-purple-500/20 relative overflow-hidden">
              {ballAnimation && (
                <div className={`absolute inset-0 flex items-center justify-center z-10 ${
                  ballAnimation === 'six' ? 'bg-yellow-500/40' :
                  ballAnimation === 'four' ? 'bg-green-500/40' :
                  ballAnimation === 'wicket' ? 'bg-red-500/40' :
                  ballAnimation === 'no-ball' ? 'bg-orange-500/40' :
                  ballAnimation === 'wide' ? 'bg-purple-500/40' :
                  'bg-blue-500/40'
                } animate-pulse backdrop-blur-sm`}>
                  <div className={`text-9xl font-bold drop-shadow-2xl ${
                    ballAnimation === 'six' ? 'text-yellow-400' :
                    ballAnimation === 'four' ? 'text-green-400' :
                    ballAnimation === 'wicket' ? 'text-red-400' :
                    ballAnimation === 'no-ball' ? 'text-orange-400' :
                    ballAnimation === 'wide' ? 'text-purple-400' :
                    'text-blue-400'
                  } animate-bounce`}>
                    {ballAnimation === 'six' ? '🎆 6' :
                     ballAnimation === 'four' ? '🎯 4' :
                     ballAnimation === 'wicket' ? '🔴 W' :
                     ballAnimation === 'no-ball' ? '⚠️ NB' :
                     ballAnimation === 'wide' ? '↔️ WD' :
                     ballAnimation === 'dot' ? '•' :
                     ballAnimation.toUpperCase()}
                  </div>
                </div>
              )}
              
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-semibold">Live Score</h2>
                  {matchInfo?.state?.matchStatus && (
                    <span className={`text-xs px-2 py-1 rounded ${
                      matchInfo.state.matchStatus === 'Live' ? 'bg-green-500/30 text-green-300' :
                      matchInfo.state.matchStatus === 'Completed' ? 'bg-blue-500/30 text-blue-300' :
                      matchInfo.state.matchStatus === 'Tie' ? 'bg-yellow-500/30 text-yellow-300' :
                      'bg-gray-500/30 text-gray-300'
                    }`}>
                      {matchInfo.state.matchStatus}
                    </span>
                  )}
                </div>
                <Zap className="w-5 h-5 text-yellow-400 animate-pulse" />
              </div>

              {matchInfo?.state?.winner && (
                <div className="text-center mb-4">
                  <div className="text-2xl font-bold text-yellow-400">
                    {matchInfo.state.winner} Won!
                  </div>
                </div>
              )}

              {matchInfo && matchInfo.state ? (
                <div className="space-y-4">
                  <div className="flex justify-between items-center bg-white/5 rounded-lg p-4">
                    <div className={`text-center flex-1 ${matchInfo.state.battingTeam === matchInfo.teams.team1 ? 'bg-green-500/20 rounded-lg p-2' : ''}`}>
                      <div className="text-lg font-bold">{matchInfo.teams.team1}</div>
                      <div className="text-sm text-gray-400">{matchInfo.state.battingTeam === matchInfo.teams.team1 ? 'Batting' : 'Bowling'}</div>
                    </div>
                    <div className="text-3xl font-bold text-yellow-400">VS</div>
                    <div className={`text-center flex-1 ${matchInfo.state.battingTeam === matchInfo.teams.team2 ? 'bg-green-500/20 rounded-lg p-2' : ''}`}>
                      <div className="text-lg font-bold">{matchInfo.teams.team2}</div>
                      <div className="text-sm text-gray-400">{matchInfo.state.battingTeam === matchInfo.teams.team2 ? 'Batting' : 'Bowling'}</div>
                    </div>
                  </div>

                  {score ? (
                    <div className="text-center">
                      <div className="text-6xl font-bold mb-2">
                        {score.runs}/{score.wickets}
                      </div>
                      <div className="text-2xl text-green-300 mb-4">
                        {score.overs} overs
                      </div>
                      {score.target && (
                        <div className="text-xl text-yellow-300 mb-4">
                          Target: {score.target}
                        </div>
                      )}
                      <div className="text-lg text-gray-300">
                        Run Rate: {score.runRate}
                      </div>
                    </div>
                  ) : (
                    <div className="text-center text-gray-400">Loading score...</div>
                  )}

                  {currentBatter && currentBowler && (
                    <div className="space-y-3 mt-4">
                      <div className="bg-white/5 rounded-lg p-4">
                        <div className="text-sm text-gray-400 mb-2">Batting Pair</div>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="bg-green-500/20 rounded-lg p-3 border border-green-500/30">
                            <div className="text-xs text-green-300 mb-1">🏏 Striker</div>
                            <div className="font-semibold">{striker || currentBatter}</div>
                          </div>
                          <div className="bg-blue-500/20 rounded-lg p-3 border border-blue-500/30">
                            <div className="text-xs text-blue-300 mb-1">Non-Striker</div>
                            <div className="font-semibold">{nonStriker || 'Waiting'}</div>
                          </div>
                        </div>
                      </div>
                      <div className="bg-white/5 rounded-lg p-3">
                        <div className="text-sm text-gray-400 mb-1">Current Bowler</div>
                        <div className="font-semibold text-yellow-400">🎯 {currentBowler}</div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center text-gray-400">Loading match info...</div>
              )}
            </div>

            <div className="bg-gradient-to-br from-blue-800/50 to-indigo-900/50 backdrop-blur-sm rounded-2xl p-4 md:p-6 border border-blue-500/30 shadow-lg shadow-blue-500/10">
              <h2 className="text-lg md:text-xl font-semibold mb-4 text-blue-300">Commentary</h2>
              {commentary ? (
                <p className="text-base md:text-lg text-gray-200 leading-relaxed">{commentary}</p>
              ) : (
                <p className="text-gray-400 text-sm md:text-base">Ball-by-ball commentary will appear here...</p>
              )}
            </div>

            <div className="bg-gradient-to-br from-indigo-800/50 to-blue-900/50 backdrop-blur-sm rounded-2xl p-4 md:p-6 border border-indigo-500/30 shadow-lg shadow-indigo-500/10">
              <h2 className="text-lg md:text-xl font-semibold mb-4 text-indigo-300">Recent Balls</h2>
              <div className="space-y-2 max-h-40 md:max-h-64 overflow-y-auto">
                {balls.map((ball, i) => (
                  <div key={i} className={`flex items-center justify-between rounded-lg p-2 md:p-3 ${ball.wicket ? 'bg-red-500/20 border border-red-500/30' : ball.runs === 6 ? 'bg-yellow-500/20 border border-yellow-500/30' : ball.runs === 4 ? 'bg-blue-500/20 border border-blue-500/30' : 'bg-white/5'}`}>
                    <span className="text-xs md:text-sm text-gray-300">
                      {ball.over}.{ball.ball}
                    </span>
                    <span className={`font-semibold text-sm md:text-base ${ball.runs === 6 ? 'text-yellow-400' : ball.runs === 4 ? 'text-blue-400' : ball.wicket ? 'text-red-400' : 'text-white'}`}>
                      {ball.runs} {ball.wicket && '🔴'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {battingOrder.length > 0 && (
              <div className="bg-gradient-to-br from-blue-900/50 to-indigo-900/50 backdrop-blur-sm rounded-2xl p-4 md:p-6 border border-blue-500/30 shadow-lg shadow-blue-500/10">
                <h2 className="text-lg md:text-xl font-semibold mb-4 text-blue-300">Batting Order ({matchInfo?.state?.battingTeam})</h2>
                <div className="space-y-2">
                  {battingOrder.map((player, i) => {
                    const playerStats = stats?.batsmanStats?.[player] || { runs: 0, balls: 0, fours: 0, sixes: 0 };
                    const isCurrentBatter = currentBatter === player;
                    const hasBatted = matchInfo?.state?.batters?.includes(player);
                    return (
                      <div key={i} className={`flex items-center justify-between rounded-lg p-2 md:p-3 ${isCurrentBatter ? 'bg-amber-500/30 border border-amber-500/50' : hasBatted ? 'bg-white/5' : 'bg-white/10'}`}>
                        <div className="flex-1">
                          <div className="flex items-center gap-1 md:gap-2">
                            <span className="text-xs md:text-sm font-semibold">#{i + 1}</span>
                            <span className="text-xs md:text-sm">{player}</span>
                            {isCurrentBatter && <span className="text-xs bg-amber-500 px-1 md:px-2 py-0.5 rounded-full text-black">🏏</span>}
                            {hasBatted && !isCurrentBatter && <span className="text-xs bg-gray-500/30 px-1 md:px-2 py-0.5 rounded-full">Out</span>}
                          </div>
                          <div className="flex gap-2 md:gap-3 mt-1 text-xs text-gray-300">
                            <span>{playerStats.runs}r</span>
                            <span>({playerStats.balls}b)</span>
                            <span>{playerStats.fours}x4</span>
                            <span>{playerStats.sixes}x6</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {bowlingOrder.length > 0 && (
              <div className="bg-gradient-to-br from-indigo-900/50 to-purple-900/50 backdrop-blur-sm rounded-2xl p-4 md:p-6 border border-indigo-500/30 shadow-lg shadow-indigo-500/10">
                <h2 className="text-lg md:text-xl font-semibold mb-4 text-indigo-300">Bowling Order ({matchInfo?.state?.bowlingTeam})</h2>
                <div className="space-y-2">
                  {bowlingOrder.map((player, i) => {
                    const bowlerStats = stats?.bowlerStats?.[player] || { overs: 0, runs: 0, wickets: 0 };
                    const isCurrentBowler = currentBowler === player;
                    return (
                      <div key={i} className={`flex items-center justify-between rounded-lg p-2 md:p-3 ${isCurrentBowler ? 'bg-cyan-500/30 border border-cyan-500/50' : 'bg-white/5'}`}>
                        <div className="flex-1">
                          <div className="flex items-center gap-1 md:gap-2">
                            <span className="text-xs md:text-sm font-semibold">#{i + 1}</span>
                            <span className="text-xs md:text-sm">{player}</span>
                            {isCurrentBowler && <span className="text-xs bg-cyan-500 px-1 md:px-2 py-0.5 rounded-full text-black">🎯</span>}
                          </div>
                          <div className="flex gap-2 md:gap-3 mt-1 text-xs text-gray-300">
                            <span>{bowlerStats.overs.toFixed(1)}o</span>
                            <span>{bowlerStats.runs}r</span>
                            <span>{bowlerStats.wickets}w</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {stats?.overStats && stats.overStats.length > 0 && (
              <div className="bg-gradient-to-br from-slate-800/50 to-gray-800/50 backdrop-blur-sm rounded-2xl p-4 md:p-6 border border-slate-500/30 shadow-lg shadow-slate-500/10">
                <h2 className="text-lg md:text-xl font-semibold mb-4 text-slate-300">Over-wise Runs</h2>
                <div className="space-y-2 max-h-48 md:max-h-64 overflow-y-auto">
                  {stats.overStats.map((over, i) => (
                    <div key={i} className="flex items-center justify-between bg-white/5 rounded-lg p-2 md:p-3 hover:bg-white/10 transition-colors">
                      <div className="flex items-center gap-1 md:gap-2">
                        <span className={`text-xs px-1 md:px-2 py-1 rounded ${over.innings === 1 ? 'bg-blue-500/30 text-blue-300' : 'bg-indigo-500/30 text-indigo-300'}`}>
                          I{over.innings}
                        </span>
                        <span className="text-xs md:text-sm text-gray-300">O{over.over}</span>
                      </div>
                      <div className="flex items-center gap-1 md:gap-2">
                        <span className="font-semibold text-white text-sm md:text-base">{over.runs}r</span>
                        {over.wickets > 0 && (
                          <span className="text-xs bg-red-500 px-1 md:px-2 py-0.5 rounded-full">{over.wickets}w</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {stats && (
              <div className="bg-gradient-to-br from-blue-800/50 to-cyan-900/50 backdrop-blur-sm rounded-2xl p-4 md:p-6 border border-blue-500/30 shadow-lg shadow-blue-500/10">
                <h2 className="text-lg md:text-xl font-semibold mb-4 text-blue-300">All Players Stats</h2>
                
                <div className="mb-4 md:mb-6">
                  <h3 className="text-base md:text-lg font-semibold mb-2 md:mb-3 text-blue-300">India</h3>
                  <div className="space-y-2 max-h-40 md:max-h-64 overflow-y-auto">
                    {Object.entries(stats.batsmanStats).map(([name, stat]) => {
                      const isIndiaPlayer = name.includes('Rohit') || name.includes('Virat') || name.includes('Shubman') || name.includes('KL') || name.includes('Shreyas') || name.includes('Hardik') || name.includes('Ravindra') || name.includes('Rishabh') || name.includes('Jasprit') || name.includes('Mohammed') || name.includes('Kuldeep');
                      if (!isIndiaPlayer) return null;
                      const bowlerStats = stats.bowlerStats?.[name] || { overs: 0, runs: 0, wickets: 0 };
                      return (
                        <div key={name} className="bg-white/5 rounded-lg p-2 md:p-3 hover:bg-white/10 transition-colors">
                          <div className="flex items-center justify-between mb-1 md:mb-2">
                            <div className="font-semibold text-xs md:text-sm">{name}</div>
                            <div className="flex gap-1 md:gap-2 text-xs">
                              {stat.runs > 0 && <span className="bg-blue-500/30 text-blue-300 px-1 md:px-2 py-0.5 rounded">Bat</span>}
                              {bowlerStats.overs > 0 && <span className="bg-indigo-500/30 text-indigo-300 px-1 md:px-2 py-0.5 rounded">Bowl</span>}
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-1 md:gap-2 text-xs text-gray-300">
                            {stat.runs > 0 && (
                              <div>
                                <span className="text-gray-400">Bat:</span> {stat.runs}r ({stat.balls}b) | {stat.fours}x4 | {stat.sixes}x6
                              </div>
                            )}
                            {bowlerStats.overs > 0 && (
                              <div>
                                <span className="text-gray-400">Bowl:</span> {bowlerStats.overs.toFixed(1)}o | {bowlerStats.runs}r | {bowlerStats.wickets}w
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <h3 className="text-base md:text-lg font-semibold mb-2 md:mb-3 text-indigo-300">Australia</h3>
                  <div className="space-y-2 max-h-40 md:max-h-64 overflow-y-auto">
                    {Object.entries(stats.batsmanStats).map(([name, stat]) => {
                      const isAustraliaPlayer = name.includes('David') || name.includes('Steve') || name.includes('Marnus') || name.includes('Travis') || name.includes('Marcus') || name.includes('Glenn') || name.includes('Mitchell') || name.includes('Alex') || name.includes('Pat') || name.includes('Josh');
                      if (!isAustraliaPlayer) return null;
                      const bowlerStats = stats.bowlerStats?.[name] || { overs: 0, runs: 0, wickets: 0 };
                      return (
                        <div key={name} className="bg-white/5 rounded-lg p-2 md:p-3 hover:bg-white/10 transition-colors">
                          <div className="flex items-center justify-between mb-1 md:mb-2">
                            <div className="font-semibold text-xs md:text-sm">{name}</div>
                            <div className="flex gap-1 md:gap-2 text-xs">
                              {stat.runs > 0 && <span className="bg-blue-500/30 text-blue-300 px-1 md:px-2 py-0.5 rounded">Bat</span>}
                              {bowlerStats.overs > 0 && <span className="bg-indigo-500/30 text-indigo-300 px-1 md:px-2 py-0.5 rounded">Bowl</span>}
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-1 md:gap-2 text-xs text-gray-300">
                            {stat.runs > 0 && (
                              <div>
                                <span className="text-gray-400">Bat:</span> {stat.runs}r ({stat.balls}b) | {stat.fours}x4 | {stat.sixes}x6
                              </div>
                            )}
                            {bowlerStats.overs > 0 && (
                              <div>
                                <span className="text-gray-400">Bowl:</span> {bowlerStats.overs.toFixed(1)}o | {bowlerStats.runs}r | {bowlerStats.wickets}w
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-4 md:space-y-6">
            <div className="bg-gradient-to-br from-blue-900/50 to-indigo-900/50 backdrop-blur-sm rounded-2xl p-4 md:p-6 border border-blue-500/30 shadow-lg shadow-blue-500/10">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 md:w-5 h-4 md:h-5 text-yellow-400" />
                  <h2 className="text-lg md:text-xl font-semibold text-yellow-300">Leaderboard</h2>
                </div>
                <button 
                  onClick={() => setShowStats(!showStats)}
                  className="text-xs md:text-sm text-blue-400 hover:text-blue-300 transition"
                >
                  {showStats ? 'Hide Stats' : 'Show Stats'}
                </button>
              </div>
              <div className="space-y-2">
                {leaderboard.length > 0 ? (
                  leaderboard.map((entry, i) => (
                    <div key={i} className={`flex items-center justify-between rounded-lg p-2 md:p-3 ${i === 0 ? 'bg-yellow-500/30 border border-yellow-500/50' : i === 1 ? 'bg-gray-400/30 border border-gray-400/50' : i === 2 ? 'bg-orange-600/30 border border-orange-600/50' : 'bg-white/5'}`}>
                      <div className="flex items-center gap-1 md:gap-2">
                        <span className={`text-xs md:text-sm font-bold ${i === 0 ? 'text-yellow-400' : i === 1 ? 'text-gray-300' : i === 2 ? 'text-orange-400' : 'text-gray-400'}`}>#{entry.rank}</span>
                        <span className="text-xs md:text-sm">{entry.name}</span>
                      </div>
                      <span className="font-semibold text-yellow-400 text-sm md:text-base">{entry.points} pts</span>
                    </div>
                  ))
                ) : (
                  <p className="text-gray-400 text-xs md:text-sm">No predictions yet. Make predictions to appear on leaderboard!</p>
                )}
              </div>
            </div>

            {showStats && stats && (
              <div className="bg-gradient-to-br from-indigo-900/50 to-purple-900/50 backdrop-blur-sm rounded-2xl p-4 md:p-6 border border-indigo-500/30 shadow-lg shadow-indigo-500/10">
                <h2 className="text-lg md:text-xl font-semibold mb-4 text-indigo-300">Match Statistics</h2>
                
                <div className="mb-4 md:mb-6">
                  <h3 className="text-base md:text-lg font-semibold mb-2 md:mb-3 text-blue-300">Over-wise Runs</h3>
                  <div className="space-y-2 max-h-32 md:max-h-48 overflow-y-auto">
                    {stats.overStats.map((over, i) => (
                      <div key={i} className="flex items-center justify-between bg-white/5 rounded-lg p-2 md:p-3 hover:bg-white/10 transition-colors">
                        <span className="text-xs md:text-sm text-gray-300">
                          I{over.innings} - O{over.over}
                        </span>
                        <span className="font-semibold text-sm md:text-base">
                          {over.runs}r {over.wickets > 0 && `(${over.wickets}w)`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mb-4 md:mb-6">
                  <h3 className="text-base md:text-lg font-semibold mb-2 md:mb-3 text-indigo-300">Batsman Stats</h3>
                  <div className="space-y-2 max-h-32 md:max-h-48 overflow-y-auto">
                    {Object.entries(stats.batsmanStats).map(([name, stat]) => (
                      <div key={name} className="bg-white/5 rounded-lg p-2 md:p-3 hover:bg-white/10 transition-colors">
                        <div className="font-semibold mb-1 text-xs md:text-sm">{name}</div>
                        <div className="text-xs md:text-sm text-gray-300">
                          {stat.runs}r ({stat.balls}b) | {stat.fours}x4 | {stat.sixes}x6
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-base md:text-lg font-semibold mb-2 md:mb-3 text-blue-300">Bowler Stats</h3>
                  <div className="space-y-2 max-h-32 md:max-h-48 overflow-y-auto">
                    {Object.entries(stats.bowlerStats).map(([name, stat]) => (
                      <div key={name} className="bg-white/5 rounded-lg p-2 md:p-3 hover:bg-white/10 transition-colors">
                        <div className="font-semibold mb-1 text-xs md:text-sm">{name}</div>
                        <div className="text-xs md:text-sm text-gray-300">
                          {stat.overs.toFixed(1)}o | {stat.runs}r | {stat.wickets}w
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="bg-gradient-to-br from-blue-900/50 to-cyan-900/50 backdrop-blur-sm rounded-2xl p-4 md:p-6 border border-blue-500/30 shadow-lg shadow-blue-500/10">
              <h2 className="text-lg md:text-xl font-semibold mb-4 text-blue-300">Predict Next Over</h2>
              {user ? (
                predictionMade ? (
                  <p className="text-blue-400 text-xs md:text-sm mb-3">Prediction submitted for this over!</p>
                ) : (
                  <form onSubmit={handlePrediction} className="space-y-3">
                    <select
                      value={predictionBucket}
                      onChange={(e) => setPredictionBucket(e.target.value)}
                      className="w-full bg-gray-800 rounded-lg px-2 md:px-3 py-2 text-white outline-none focus:ring-2 focus:ring-blue-500 border border-gray-600 text-sm"
                      required
                      style={{ backgroundColor: '#1f2937', color: 'white' }}
                    >
                      <option value="" style={{ backgroundColor: '#1f2937', color: '#9ca3af' }}>Select runs bucket</option>
                      <option value="0-5" style={{ backgroundColor: '#1f2937', color: 'white' }}>0-5 runs</option>
                      <option value="6-10" style={{ backgroundColor: '#1f2937', color: 'white' }}>6-10 runs</option>
                      <option value="11+" style={{ backgroundColor: '#1f2937', color: 'white' }}>11+ runs</option>
                    </select>
                    <button type="submit" className="w-full bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-600 hover:to-indigo-600 py-2 rounded-lg transition font-semibold text-sm md:text-base">
                      Submit Prediction
                    </button>
                  </form>
                )
              ) : (
                <p className="text-gray-400 text-xs md:text-sm">Login to make predictions</p>
              )}
            </div>

            <div className="bg-gradient-to-br from-slate-800/50 to-gray-800/50 backdrop-blur-sm rounded-2xl p-4 md:p-6 border border-slate-500/30 shadow-lg shadow-slate-500/10">
              <div className="flex items-center gap-2 mb-4">
                <MessageSquare className="w-4 md:w-5 h-4 md:h-5 text-blue-400" />
                <h2 className="text-lg md:text-xl font-semibold text-blue-300">Live Chat</h2>
              </div>
              <div className="space-y-2 max-h-64 overflow-y-auto mb-4">
                {chatHistory.map((msg, i) => (
                  <div key={i} className={`rounded-lg p-3 ${msg.userName === user?.name ? 'bg-blue-500/20 border border-blue-500/30' : 'bg-white/5'}`}>
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`text-sm font-semibold ${msg.userName === user?.name ? 'text-blue-300' : 'text-green-300'}`}>{msg.userName}</span>
                      {msg.timestamp && (
                        <span className="text-xs text-gray-500">
                          {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      )}
                    </div>
                    <span className="text-sm text-white">{msg.text}</span>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Type a message..."
                  className="flex-1 bg-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-400 outline-none focus:ring-2 focus:ring-blue-500"
                  onKeyPress={(e) => {
                    if (e.key === 'Enter' && chatInput.trim()) {
                      sendChatMessage(chatInput);
                      setChatInput('');
                    }
                  }}
                />
                <button
                  onClick={() => {
                    if (chatInput.trim()) {
                      sendChatMessage(chatInput);
                      setChatInput('');
                    }
                  }}
                  className="bg-blue-500 hover:bg-blue-600 px-4 py-2 rounded-lg text-sm transition"
                >
                  Send
                </button>
                <button
                  onClick={startListening}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg ${isListening ? 'bg-red-500 animate-pulse' : 'bg-gray-600 hover:bg-gray-700'} transition`}
                >
                  <Mic className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>

      {showLogin && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-gray-800 rounded-2xl p-6 w-full max-w-md mx-4">
            <h2 className="text-xl font-bold mb-4">Login</h2>
            <form onSubmit={handleLogin} className="space-y-4">
              <input
                type="email"
                placeholder="Email"
                value={loginForm.email}
                onChange={(e) => setLoginForm({...loginForm, email: e.target.value})}
                className="w-full bg-gray-700 rounded-lg px-4 py-2 text-white outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
              <input
                type="password"
                placeholder="Password"
                value={loginForm.password}
                onChange={(e) => setLoginForm({...loginForm, password: e.target.value})}
                className="w-full bg-gray-700 rounded-lg px-4 py-2 text-white outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
              <div className="flex gap-2">
                <button type="submit" className="flex-1 bg-blue-500 hover:bg-blue-600 py-2 rounded-lg transition">
                  Login
                </button>
                <button type="button" onClick={() => setShowLogin(false)} className="flex-1 bg-gray-600 hover:bg-gray-700 py-2 rounded-lg transition">
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showSignup && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-gray-800 rounded-2xl p-6 w-full max-w-md mx-4">
            <h2 className="text-xl font-bold mb-4">Sign Up</h2>
            <form onSubmit={handleSignup} className="space-y-4">
              <input
                type="text"
                placeholder="Name"
                value={signupForm.name}
                onChange={(e) => setSignupForm({...signupForm, name: e.target.value})}
                className="w-full bg-gray-700 rounded-lg px-4 py-2 text-white outline-none focus:ring-2 focus:ring-green-500"
                required
              />
              <input
                type="email"
                placeholder="Email"
                value={signupForm.email}
                onChange={(e) => setSignupForm({...signupForm, email: e.target.value})}
                className="w-full bg-gray-700 rounded-lg px-4 py-2 text-white outline-none focus:ring-2 focus:ring-green-500"
                required
              />
              <input
                type="password"
                placeholder="Password"
                value={signupForm.password}
                onChange={(e) => setSignupForm({...signupForm, password: e.target.value})}
                className="w-full bg-gray-700 rounded-lg px-4 py-2 text-white outline-none focus:ring-2 focus:ring-green-500"
                required
              />
              <div className="flex gap-2">
                <button type="submit" className="flex-1 bg-green-500 hover:bg-green-600 py-2 rounded-lg transition">
                  Sign Up
                </button>
                <button type="button" onClick={() => setShowSignup(false)} className="flex-1 bg-gray-600 hover:bg-gray-700 py-2 rounded-lg transition">
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;

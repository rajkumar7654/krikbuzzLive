import { WebSocketServer } from 'ws';
import { Op } from 'sequelize';
import { getBallModel, getMessageModel } from './models/index.js';
import { getMatchState } from './services/simulator.js';
import { moderateMessage } from './services/ai.js';

const clients = new Map();

export function setupWebSocket(server) {
  const wss = new WebSocketServer({ server });

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const matchId = url.searchParams.get('matchId');
    const since = parseInt(url.searchParams.get('since')) || 0;

    if (!matchId) {
      ws.close(1008, 'Missing matchId');
      return;
    }

    const clientId = Math.random().toString(36).substring(7);
    clients.set(clientId, { ws, matchId, since, lastPing: Date.now() });

    console.log(`WebSocket client ${clientId} connected to match ${matchId} since ${since}`);

    sendMissedBalls(ws, matchId, since);
    sendRecentChat(ws, matchId);

    ws.on('message', async (message) => {
      try {
        const data = JSON.parse(message.toString());
        
        if (data.type === 'pong') {
          const client = clients.get(clientId);
          if (client) {
            client.lastPing = Date.now();
          }
        }

        if (data.type === 'chat') {
          const moderation = await moderateMessage(data.text);
          if (!moderation.isAbuse) {
            const Message = getMessageModel();
            const msg = await Message.create({
              matchId,
              userId: data.userId || null,
              userName: data.userName || 'Guest',
              text: data.text
            });

            const chatMessage = {
              type: 'chat',
              id: msg.id,
              userId: msg.userId,
              userName: msg.userName,
              text: msg.text,
              timestamp: msg.createdAt
            };
            console.log(`Broadcasting chat message from ${msg.userName} to match ${matchId}:`, chatMessage);
            broadcastToMatch(matchId, chatMessage);
          } else {
            console.log('Message blocked by moderation:', data.text);
          }
        }
      } catch (error) {
        console.error('WebSocket message error:', error.message);
      }
    });

    ws.on('close', () => {
      console.log(`WebSocket client ${clientId} disconnected`);
      clients.delete(clientId);
    });

    ws.on('error', (error) => {
      console.error(`WebSocket error for client ${clientId}:`, error.message);
      clients.delete(clientId);
    });
  });

  setInterval(checkDeadSockets, 30000);

  console.log('WebSocket server setup complete');
}

async function sendMissedBalls(ws, matchId, since) {
  try {
    const Ball = getBallModel();
    const balls = await Ball.findAll({
      where: {
        matchId,
        seq: { [Op.gt]: since }
      },
      order: [['seq', 'ASC']]
    });

    for (const ball of balls) {
      const message = {
        type: 'ball',
        ...ball.toJSON()
      };
      ws.send(JSON.stringify(message));
    }
  } catch (error) {
    console.error('Error sending missed balls:', error.message);
  }
}

async function sendRecentChat(ws, matchId) {
  try {
    const Message = getMessageModel();
    const messages = await Message.findAll({
      where: { matchId },
      order: [['createdAt', 'DESC']],
      limit: 50
    });

    // Send in reverse order (oldest first)
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i];
      const chatMessage = {
        type: 'chat',
        id: msg.id,
        userName: msg.userName,
        text: msg.text,
        timestamp: msg.createdAt
      };
      ws.send(JSON.stringify(chatMessage));
    }
  } catch (error) {
    console.error('Error sending recent chat:', error.message);
  }
}

export function broadcastToMatch(matchId, message) {
  let sentCount = 0;
  for (const [clientId, client] of clients) {
    if (client.matchId === matchId && client.ws.readyState === 1) {
      client.ws.send(JSON.stringify(message));
      sentCount++;
    }
  }
  console.log(`Broadcast to match ${matchId}: sent to ${sentCount} clients, total clients: ${clients.size}`);
}

export function broadcastMatchState(matchId, match) {
  broadcastToMatch(matchId, { type: 'match', match });
}

function checkDeadSockets() {
  const now = Date.now();
  for (const [clientId, client] of clients) {
    if (now - client.lastPing > 60000) {
      console.log(`Closing dead socket ${clientId}`);
      client.ws.close(1000, 'No ping received');
      clients.delete(clientId);
    } else {
      client.ws.send(JSON.stringify({ type: 'ping' }));
    }
  }
}


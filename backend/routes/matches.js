import express from 'express';
import { z } from 'zod';
import { Op } from 'sequelize';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getMatchModel, getBallModel, getPredictionModel, getUserModel, getMessageModel } from '../models/index.js';
import { createMatch, getMatchState, advanceOneBall } from '../services/simulator.js';
import { getOpenPrediction } from '../services/predictions.js';
import { broadcastToMatch } from '../socket.js';
import { answerQuestion, generateSummary, moderateMessage } from '../services/ai.js';

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const Match = getMatchModel();
    const matches = await Match.findAll();
    const matchList = matches.map(m => ({
      id: m.id,
      name: m.name,
      teams: m.teams,
      score: m.state ? calculateScoreboard(m.state) : null
    }));
    res.json({ matches: matchList });
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const Match = getMatchModel();
    const match = await Match.findByPk(id);
    if (!match) {
      return res.status(404).json({ error: 'Match not found' });
    }
    const openPrediction = await getOpenPrediction(id);
    res.json({
      id: match.id,
      name: match.name,
      teams: match.teams,
      state: match.state,
      score: match.state ? calculateScoreboard(match.state) : null,
      openPrediction,
      match: match
    });
  } catch (error) {
    console.error('Match fetch error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/:id/balls', async (req, res) => {
  try {
    const { id } = req.params;
    const since = parseInt(req.query.since) || 0;
    const Ball = getBallModel();
    const balls = await Ball.findAll({
      where: {
        matchId: id,
        seq: { [Op.gt]: since }
      },
      order: [['seq', 'ASC']]
    });
    res.json({ balls: balls.map(b => b.toJSON()) });
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/:id/simulate', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const state = await getMatchState(id);
    if (!state) {
      await createMatch(id, 'Practice Match', { team1: 'Team A', team2: 'Team B' });
    }
    const ball = await advanceOneBall(id);
    res.json(ball);
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/:id/predictions', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { innings, over, bucket } = req.body;

    const predictionSchema = z.object({
      innings: z.number().int().min(1),
      over: z.number().int().min(1),
      bucket: z.enum(['0-5', '6-10', '11+'])
    });

    const data = predictionSchema.parse({ innings, over, bucket });

    const state = await getMatchState(id);
    if (!state) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const cycle = state.cycle;
    const userId = req.user.id;

    const Prediction = getPredictionModel();
    try {
      await Prediction.create({
        userId,
        matchId: id,
        cycle,
        innings: data.innings,
        over: data.over,
        bucket: data.bucket
      });
    } catch (error) {
      if (error.name === 'SequelizeUniqueConstraintError') {
        return res.status(409).json({ error: 'Already predicted for this over' });
      }
      throw error;
    }

    res.status(201).json({ success: true });
  } catch (error) {
    if (error.name === 'ZodError') {
      return res.status(400).json({ error: error.errors[0].message });
    }
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/:id/leaderboard', async (req, res) => {
  try {
    const { id } = req.params;
    const Prediction = getPredictionModel();
    const User = getUserModel();

    const predictions = await Prediction.findAll({
      where: { matchId: id }
    });

    const leaderboard = [];
    const userMap = new Map();
    const pointsMap = new Map();

    for (const pred of predictions) {
      if (!userMap.has(pred.userId)) {
        const user = await User.findByPk(pred.userId);
        if (user) {
          userMap.set(pred.userId, user.name);
        }
      }
      const currentPoints = pointsMap.get(pred.userId) || 0;
      pointsMap.set(pred.userId, currentPoints + (pred.points || 0));
    }

    for (const [userId, points] of pointsMap.entries()) {
      leaderboard.push({
        rank: leaderboard.length + 1,
        name: userMap.get(userId) || 'Unknown',
        points
      });
    }

    leaderboard.sort((a, b) => b.points - a.points);
    leaderboard.forEach((item, index) => {
      item.rank = index + 1;
    });

    res.json({ leaderboard });
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/:id/stats', async (req, res) => {
  try {
    const { id } = req.params;
    const Ball = getBallModel();
    const Match = getMatchModel();
    
    // Get current match state to know the current cycle
    const match = await Match.findByPk(id);
    const currentCycle = match?.state?.cycle || 1;
    
    const balls = await Ball.findAll({
      where: { 
        matchId: id,
        cycle: currentCycle  // Only get balls from current cycle
      },
      order: [['seq', 'ASC']]
    });

    // Calculate over-wise stats
    const overStats = {};
    const batsmanStats = {};
    const bowlerStats = {};

    balls.forEach(ball => {
      const overKey = `${ball.innings}-${ball.over}`;
      
      // Over-wise runs
      if (!overStats[overKey]) {
        overStats[overKey] = { innings: ball.innings, over: ball.over, runs: 0, wickets: 0 };
      }
      overStats[overKey].runs += ball.runs;
      if (ball.wicket) {
        overStats[overKey].wickets += 1;
      }

      // Batsman stats
      if (!batsmanStats[ball.batter]) {
        batsmanStats[ball.batter] = { runs: 0, balls: 0, fours: 0, sixes: 0 };
      }
      batsmanStats[ball.batter].runs += ball.runs;
      if (ball.extra === null) {
        batsmanStats[ball.batter].balls += 1;
      }
      if (ball.runs === 4) batsmanStats[ball.batter].fours += 1;
      if (ball.runs === 6) batsmanStats[ball.batter].sixes += 1;

      // Bowler stats
      if (!bowlerStats[ball.bowler]) {
        bowlerStats[ball.bowler] = { overs: 0, runs: 0, wickets: 0, balls: 0 };
      }
      bowlerStats[ball.bowler].runs += ball.runs;
      if (ball.wicket) {
        bowlerStats[ball.bowler].wickets += 1;
      }
      if (ball.extra === null) {
        bowlerStats[ball.bowler].balls += 1;
        if (bowlerStats[ball.bowler].balls % 6 === 0) {
          bowlerStats[ball.bowler].overs = bowlerStats[ball.bowler].balls / 6;
        } else {
          bowlerStats[ball.bowler].overs = Math.floor(bowlerStats[ball.bowler].balls / 6) + (bowlerStats[ball.bowler].balls % 6) / 10;
        }
      }
    });

    const overStatsArray = Object.values(overStats).sort((a, b) => {
      if (a.innings !== b.innings) return a.innings - b.innings;
      return a.over - b.over;
    });

    res.json({
      overStats: overStatsArray,
      batsmanStats,
      bowlerStats
    });
  } catch (error) {
    console.error('Stats error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

const chatRateLimit = new Map();

router.post('/:id/chat', async (req, res) => {
  try {
    const { id } = req.params;
    const { text } = req.body;

    const chatSchema = z.object({
      text: z.string().min(1).max(500)
    });

    const data = chatSchema.parse({ text });

    const userId = req.user?.id || null;
    const userName = req.user?.name || data.userName || 'Guest';

    if (userId) {
      const now = Date.now();
      const userMessages = chatRateLimit.get(userId) || [];
      const recentMessages = userMessages.filter(t => now - t < 10000);

      if (recentMessages.length >= 5) {
        return res.status(429).json({ error: 'Too many messages' });
      }

      recentMessages.push(now);
      chatRateLimit.set(userId, recentMessages);
    }

    const moderation = await moderateMessage(data.text);
    if (moderation.isAbuse) {
      return res.status(422).json({ error: 'Message contains abusive language' });
    }

    const Message = getMessageModel();
    const message = await Message.create({
      matchId: id,
      userId,
      userName,
      text: data.text
    });

    const chatMessage = {
      type: 'chat',
      id: message.id,
      userName: message.userName,
      text: message.text,
      timestamp: message.createdAt
    };

    broadcastToMatch(id, chatMessage);

    res.status(201).json({ success: true });
  } catch (error) {
    if (error.name === 'ZodError') {
      return res.status(400).json({ error: error.errors[0].message });
    }
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/:id/chat', async (req, res) => {
  try {
    const { id } = req.params;
    const Message = getMessageModel();

    const messages = await Message.findAll({
      where: { matchId: id },
      order: [['createdAt', 'DESC']],
      limit: 50
    });

    res.json({ messages: messages.reverse().map(m => ({
      id: m.id,
      userName: m.userName,
      text: m.text,
      timestamp: m.createdAt
    })) });
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/:id/ask', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { question } = req.body;

    const askSchema = z.object({
      question: z.string().min(1).max(200)
    });

    const data = askSchema.parse({ question });

    const state = await getMatchState(id);
    if (!state) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const answer = await answerQuestion(data.question, state);

    res.json({ answer });
  } catch (error) {
    if (error.name === 'ZodError') {
      return res.status(400).json({ error: error.errors[0].message });
    }
    res.status(500).json({ error: 'Server error' });
  }
});

// Summary endpoints disabled - Summary model not available
// router.post('/:id/summary', requireAuth, requireRole('admin'), async (req, res) => {
//   try {
//     const { id } = req.params;
//     const { cycle } = req.body;
//     const summarySchema = z.object({ cycle: z.number().int().min(1) });
//     const data = summarySchema.parse({ cycle });
//     const summary = await generateSummary(id, data.cycle);
//     if (!summary) {
//       return res.status(500).json({ error: 'Failed to generate summary' });
//     }
//     const Summary = getSummaryModel();
//     await Summary.create({ matchId: id, cycle: data.cycle, text: summary });
//     res.json({ summary });
//   } catch (error) {
//     if (error.name === 'ZodError') {
//       return res.status(400).json({ error: error.errors[0].message });
//     }
//     res.status(500).json({ error: 'Server error' });
//   }
// });

// router.get('/:id/summaries', async (req, res) => {
//   try {
//     const { id } = req.params;
//     const Summary = getSummaryModel();
//     const summaries = await Summary.findAll({
//       where: { matchId: id },
//       order: [['cycle', 'DESC']]
//     });
//     res.json({ summaries: summaries.map(s => ({
//       cycle: s.cycle,
//       text: s.text,
//       createdAt: s.createdAt
//     })) });
//   } catch (error) {
//     res.status(500).json({ error: 'Server error' });
//   }
// });

router.post('/push/subscribe', requireAuth, async (req, res) => {
  try {
    const { endpoint, keys } = req.body;

    const subscriptionSchema = z.object({
      endpoint: z.string().url(),
      keys: z.object({
        p256dh: z.string(),
        auth: z.string()
      })
    });

    const data = subscriptionSchema.parse({ endpoint, keys });

    // const PushSubscription = getPushSubscriptionModel();
    // await PushSubscription.create({
    //   userId: req.user.id,
    //   endpoint: data.endpoint,
    //   keys: JSON.stringify(data.keys)
    // });

    res.status(201).json({ success: true });
  } catch (error) {
    if (error.name === 'ZodError') {
      return res.status(400).json({ error: error.errors[0].message });
    }
    res.status(500).json({ error: 'Server error' });
  }
});

function calculateScoreboard(state) {
  const legalBalls = (state.over - 1) * 6 + state.ball - 1;
  const overs = Math.floor(legalBalls / 6) + '.' + (legalBalls % 6);
  const runRate = legalBalls > 0 ? (state.score.runs / legalBalls * 6).toFixed(2) : '0.00';

  return {
    runs: state.score.runs,
    wickets: state.score.wickets,
    overs,
    runRate,
    target: state.target,
    batters: state.batters,
    bowler: state.currentBowler
  };
}

export default router;

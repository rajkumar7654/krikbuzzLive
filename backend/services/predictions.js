import { getPredictionModel, getBallModel, getMatchModel } from '../models/index.js';
import { broadcastToMatch } from '../socket.js';
import { Op } from 'sequelize';

async function scorePredictions(matchId, cycle, innings, over) {
  const Prediction = getPredictionModel();
  const Ball = getBallModel();

  const balls = await Ball.findAll({
    where: {
      matchId,
      cycle,
      innings,
      over
    }
  });

  const totalRuns = balls.reduce((sum, ball) => {
    if (ball.extra === 'wide' || ball.extra === 'no-ball') {
      return sum + ball.runs - 1;
    }
    return sum + ball.runs;
  }, 0);

  let bucket = '0-5';
  if (totalRuns >= 6 && totalRuns <= 10) {
    bucket = '6-10';
  } else if (totalRuns >= 11) {
    bucket = '11+';
  }

  const predictions = await Prediction.findAll({
    where: {
      matchId,
      cycle,
      innings,
      over,
      points: 0
    }
  });

  for (const pred of predictions) {
    let points = 0;
    if (pred.bucket === bucket) {
      points = 10;
    } else if (
      (pred.bucket === '0-5' && bucket === '6-10') ||
      (pred.bucket === '6-10' && (bucket === '0-5' || bucket === '11+')) ||
      (pred.bucket === '11+' && bucket === '6-10')
    ) {
      points = 3;
    }

    await pred.update({ points });
  }

  const leaderboard = await getLeaderboard(matchId);
  broadcastToMatch(matchId, { type: 'leaderboard', leaderboard });
}

async function getLeaderboard(matchId) {
  const Prediction = getPredictionModel();
  const getUserModel = (await import('../models/index.js')).getUserModel;

  const predictions = await Prediction.findAll({
    where: { matchId }
  });

  const userMap = new Map();
  const pointsMap = new Map();

  for (const pred of predictions) {
    if (!userMap.has(pred.userId)) {
      const User = getUserModel();
      const user = await User.findByPk(pred.userId);
      if (user) {
        userMap.set(pred.userId, user.name);
      }
    }
    const currentPoints = pointsMap.get(pred.userId) || 0;
    pointsMap.set(pred.userId, currentPoints + pred.points);
  }

  const leaderboard = [];
  for (const [userId, points] of pointsMap.entries()) {
    leaderboard.push({
      name: userMap.get(userId) || 'Unknown',
      points
    });
  }

  leaderboard.sort((a, b) => b.points - a.points);
  leaderboard.forEach((item, index) => {
    item.rank = index + 1;
  });

  return leaderboard.slice(0, 10);
}

async function getOpenPrediction(matchId) {
  const Match = getMatchModel();
  const match = await Match.findByPk(matchId);
  if (!match || !match.state) {
    return null;
  }

  const state = match.state;
  const openOver = state.over;
  const openInnings = state.innings;

  return {
    cycle: state.cycle,
    innings: openInnings,
    over: openOver
  };
}

export {
  scorePredictions,
  getLeaderboard,
  getOpenPrediction
};

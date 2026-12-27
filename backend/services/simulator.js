import { Op } from 'sequelize';
import { getMatchModel, getBallModel, getMessageModel, getPredictionModel } from '../models/index.js';
import { broadcastToMatch, broadcastMatchState } from '../socket.js';
import { scorePredictions } from './predictions.js';
import { generateCommentary } from './ai.js';
import {
  getRandomOutcome,
  getBatters,
  getBowlers,
  getIndiaSquad,
  getAustraliaSquad,
  getBattingOrder,
  getNextBatter,
  getEligibleBowlers,
  getNextBowler,
  isLegalBall,
  getExtraRuns,
  getRunsFromOutcome,
  isWicket,
  shouldSwapStrike
} from './scoring.js';

let simulatorInterval = null;
let currentSeq = null;

const MAX_OVERS = 20; // 20 overs per innings

async function getNextSeq(matchId) {
  const Ball = getBallModel();
  const lastBall = await Ball.findOne({
    where: { matchId },
    order: [['seq', 'DESC']]
  });
  return lastBall ? lastBall.seq + 1 : 1;
}

async function getMatchState(matchId) {
  const Match = getMatchModel();
  const match = await Match.findByPk(matchId);
  if (!match) {
    return null;
  }
  
  // Migrate old state to new format if needed
  if (match.state && !match.state.battingTeam) {
    const indiaSquad = getIndiaSquad();
    const australiaSquad = getAustraliaSquad();
    const indiaBattingOrder = getBattingOrder(indiaSquad);
    
    match.state.battingTeam = 'India';
    match.state.bowlingTeam = 'Australia';
    match.state.battingSquad = indiaSquad;
    match.state.bowlingSquad = australiaSquad;
    match.state.battingOrder = indiaBattingOrder;
    match.state.matchStatus = match.state.matchStatus || 'Live';
    match.state.winner = match.state.winner || null;
    
    // Update the match with new state
    await Match.update({ state: match.state }, { where: { id: matchId } });
  }
  
  // Ensure battingOrder exists
  if (match.state && !match.state.battingOrder) {
    match.state.battingOrder = getBattingOrder(match.state.battingSquad);
    await Match.update({ state: match.state }, { where: { id: matchId } });
  }
  
  // Ensure matchStatus exists
  if (match.state && !match.state.matchStatus) {
    match.state.matchStatus = 'Live';
    await Match.update({ state: match.state }, { where: { id: matchId } });
  }
  
  // Ensure strikerIndex exists
  if (match.state && match.state.strikerIndex === undefined) {
    match.state.strikerIndex = 0;
    await Match.update({ state: match.state }, { where: { id: matchId } });
  }
  
  return match.state;
}

async function saveMatchState(matchId, state) {
  const Match = getMatchModel();
  await Match.update({ state }, { where: { id: matchId } });
}

async function createMatch(matchId, name, teams) {
  const Match = getMatchModel();
  
  const indiaSquad = getIndiaSquad();
  const australiaSquad = getAustraliaSquad();
  const indiaBattingOrder = getBattingOrder(indiaSquad);
  
  const state = {
    cycle: 1,
    innings: 1,
    over: 1,
    ball: 1,
    battingTeam: 'India',
    bowlingTeam: 'Australia',
    battingSquad: indiaSquad,
    bowlingSquad: australiaSquad,
    battingOrder: indiaBattingOrder,
    batters: [indiaBattingOrder[0], indiaBattingOrder[1]],
    currentBowler: australiaSquad.bowlers[0],
    score: { runs: 0, wickets: 0 },
    target: null,
    matchStatus: 'Live',
    winner: null
  };
  
  await Match.create({ id: matchId, name, teams, state });
  console.log(`Match ${matchId} created with state:`, state);
  return state;
}

async function bowlBall(matchId) {
  const state = await getMatchState(matchId);
  if (!state) {
    return null;
  }

  const seq = await getNextSeq(matchId);
  currentSeq = seq;

  const outcome = getRandomOutcome();
  const extra = isLegalBall(outcome) ? null : outcome;
  const runs = getRunsFromOutcome(outcome) + getExtraRuns(outcome);
  const wicket = isWicket(outcome);

  const ballData = {
    matchId,
    seq,
    cycle: state.cycle,
    innings: state.innings,
    over: state.over,
    ball: state.ball,
    batter: state.batters[state.strikerIndex],
    nonStriker: state.batters[state.strikerIndex === 0 ? 1 : 0],
    bowler: state.currentBowler,
    runs,
    extra,
    wicket
  };

  const Ball = getBallModel();
  await Ball.create(ballData);

  state.score.runs += runs;
  if (wicket) {
    state.score.wickets += 1;
    const newBatter = getNextBatter(state.batters, state.battingSquad);
    if (newBatter) {
      state.batters[state.strikerIndex] = newBatter;
    }
  }

  if (isLegalBall(outcome)) {
    state.ball += 1;
    if (state.ball > 6) {
      state.ball = 1;
      state.over += 1;
      state.currentBowler = getNextBowler(state.currentBowler, state.bowlingSquad);
      state.strikerIndex = 0;
      
      await scorePredictions(matchId, state.cycle, state.innings, state.over - 1);
    } else if (shouldSwapStrike(runs)) {
      state.strikerIndex = state.strikerIndex === 0 ? 1 : 0;
    }
  }

  // Check match end conditions (50 overs or 10 wickets)
  const inningsEnded = state.over > MAX_OVERS || state.score.wickets >= 10;
  const targetChased = state.innings === 2 && state.score.runs >= state.target;
  
  if (inningsEnded || targetChased) {
    await scorePredictions(matchId, state.cycle, state.innings, state.over);
    
    if (state.innings === 1) {
      // Switch innings
      state.innings = 2;
      state.over = 1;
      state.ball = 1;
      state.target = state.score.runs + 1;
      state.score = { runs: 0, wickets: 0 };
      
      // Swap teams
      const tempTeam = state.battingTeam;
      state.battingTeam = state.bowlingTeam;
      state.bowlingTeam = tempTeam;
      
      const tempSquad = state.battingSquad;
      state.battingSquad = state.bowlingSquad;
      state.bowlingSquad = tempSquad;
      
      // Set new batting order and batters
      state.battingOrder = getBattingOrder(state.battingSquad);
      state.batters = [state.battingOrder[0], state.battingOrder[1]];
      state.currentBowler = state.bowlingSquad.bowlers[0];
      state.strikerIndex = 0;
      state.matchStatus = 'Live';
    } else {
      // Match ended - determine winner
      if (state.score.runs >= state.target) {
        // Second batting team won
        state.winner = state.battingTeam;
        state.matchStatus = 'Completed';
      } else if (state.score.runs === state.target - 1) {
        // Tie
        state.winner = null;
        state.matchStatus = 'Tie';
      } else {
        // First batting team won
        state.winner = state.bowlingTeam;
        state.matchStatus = 'Completed';
      }
      
      await clearMatchChat(matchId);
      await resetPredictions(matchId);
      
      state.cycle += 1;
      state.innings = 1;
      state.over = 1;
      state.ball = 1;
      state.score = { runs: 0, wickets: 0 };
      
      // Reset to India batting first
      state.battingTeam = 'India';
      state.bowlingTeam = 'Australia';
      state.battingSquad = getIndiaSquad();
      state.bowlingSquad = getAustraliaSquad();
      
      const indiaBattingOrder = getBattingOrder(state.battingSquad);
      state.battingOrder = indiaBattingOrder;
      state.batters = [indiaBattingOrder[0], indiaBattingOrder[1]];
      state.currentBowler = state.bowlingSquad.bowlers[0];
      state.target = null;
      state.winner = null;
      state.matchStatus = 'Live';
      state.strikerIndex = 0;
    }
  }

  await saveMatchState(matchId, state);

  // Broadcast updated match state to all clients
  const Match = getMatchModel();
  const match = await Match.findByPk(matchId);
  if (match) {
    broadcastMatchState(matchId, match.toJSON());
  }

  await deleteOldBalls(matchId, state.cycle);

  const openPrediction = {
    cycle: state.cycle,
    innings: state.innings,
    over: state.over
  };

  let commentary = await generateCommentary(ballData, state);
  
  // Fallback commentary if AI fails
  if (!commentary) {
    if (ballData.wicket) {
      commentary = `WICKET! ${ballData.bowler} dismisses ${ballData.batter}. Great delivery!`;
    } else if (ballData.runs === 6) {
      commentary = `SIX! ${ballData.batter} sends it into the stands!`;
    } else if (ballData.runs === 4) {
      commentary = `FOUR! ${ballData.batter} finds the boundary.`;
    } else if (ballData.runs === 0) {
      commentary = `Dot ball. ${ballData.bowler} keeps it tight.`;
    } else {
      commentary = `${ballData.batter} takes ${ballData.runs} run${ballData.runs > 1 ? 's' : ''}.`;
    }
  }

  const message = {
    type: 'ball',
    ...ballData,
    score: calculateScoreboard(state),
    openPrediction,
    commentary
  };
  broadcastToMatch(matchId, message);

  return message;
}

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

async function deleteOldBalls(matchId, currentCycle) {
  if (currentCycle <= 10) {
    return;
  }
  const Ball = getBallModel();
  const minCycle = currentCycle - 10;
  await Ball.destroy({
    where: {
      matchId,
      cycle: { [Op.lt]: minCycle }
    }
  });
}

async function clearMatchChat(matchId) {
  const Message = getMessageModel();
  await Message.destroy({
    where: { matchId }
  });
  console.log(`Chat cleared for match ${matchId}`);
  
  // Notify all clients that chat was cleared
  broadcastToMatch(matchId, { type: 'chat_cleared' });
}

async function resetPredictions(matchId) {
  const Prediction = getPredictionModel();
  await Prediction.update(
    { points: 0 },
    { where: { matchId } }
  );
  console.log(`Predictions reset for match ${matchId}`);
}

async function startSimulator(matchId) {
  if (simulatorInterval) {
    return;
  }

  const state = await getMatchState(matchId);
  if (!state) {
    console.log('Creating match:', matchId);
    await createMatch(matchId, 'Demo Match', { team1: 'India', team2: 'Australia' });
  }

  const bowl = async () => {
    try {
      await bowlBall(matchId);
    } catch (error) {
      console.error('Simulator error:', error.message);
    }
    simulatorInterval = setTimeout(bowl, 2500);
  };

  simulatorInterval = setTimeout(bowl, 2500);
}

function stopSimulator() {
  if (simulatorInterval) {
    clearTimeout(simulatorInterval);
    simulatorInterval = null;
  }
}

function resetSimulator() {
  stopSimulator();
}

async function advanceOneBall(matchId) {
  return await bowlBall(matchId);
}

export {
  startSimulator,
  stopSimulator,
  advanceOneBall,
  createMatch,
  getMatchState
};

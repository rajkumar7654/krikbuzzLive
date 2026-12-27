const OUTCOMES = [0, 0, 0, 0, 1, 1, 1, 2, 2, 3, 4, 4, 6, 'wicket', 'wide', 'no-ball'];

function getRandomOutcome() {
  const index = Math.floor(Math.random() * OUTCOMES.length);
  return OUTCOMES[index];
}

// India Squad - Exactly 11 players with proper roles
function getIndiaSquad() {
  return {
    teamName: 'India',
    batters: ['Rohit Sharma', 'Virat Kohli', 'Shubman Gill', 'KL Rahul', 'Shreyas Iyer'],
    allRounders: ['Hardik Pandya', 'Ravindra Jadeja', 'Rishabh Pant'],
    bowlers: ['Jasprit Bumrah', 'Mohammed Shami', 'Kuldeep Yadav']
  };
}

// Australia Squad - Exactly 11 players with proper roles
function getAustraliaSquad() {
  return {
    teamName: 'Australia',
    batters: ['David Warner', 'Steve Smith', 'Marnus Labuschagne', 'Travis Head', 'Marcus Stoinis'],
    allRounders: ['Glenn Maxwell', 'Mitchell Marsh', 'Alex Carey'],
    bowlers: ['Pat Cummins', 'Mitchell Starc', 'Josh Hazlewood']
  };
}

function getBatters() {
  return [
    'Rohit Sharma', 'Virat Kohli', 'Shubman Gill', 'KL Rahul', 'Shreyas Iyer',
    'Hardik Pandya', 'Ravindra Jadeja', 'Rishabh Pant', 'Jasprit Bumrah', 'Mohammed Shami', 'Kuldeep Yadav'
  ];
}

function getBowlers() {
  return [
    'Jasprit Bumrah', 'Mohammed Shami', 'Kuldeep Yadav', 'Ravindra Jadeja', 'Yuzvendra Chahal',
    'Mohammed Siraj', 'Hardik Pandya', 'Ravichandran Ashwin', 'Axar Patel', 'Shardul Thakur', 'Harshal Patel'
  ];
}

// Get batting order based on role priority: Batters -> All-Rounders -> Bowlers
function getBattingOrder(teamSquad) {
  return [
    ...teamSquad.batters,
    ...teamSquad.allRounders,
    ...teamSquad.bowlers
  ];
}

// Get next batter according to role-based priority
function getNextBatter(currentBatters, teamSquad) {
  const battingOrder = getBattingOrder(teamSquad);
  for (const batter of battingOrder) {
    if (!currentBatters.includes(batter)) {
      return batter;
    }
  }
  return null; // All players have batted
}

// Get eligible bowlers: Bowlers + All-Rounders (NOT Batters)
function getEligibleBowlers(teamSquad) {
  return [
    ...teamSquad.bowlers,
    ...teamSquad.allRounders
  ];
}

// Get next bowler (cannot bowl consecutive overs)
function getNextBowler(currentBowler, teamSquad, bowlerOvers) {
  const eligibleBowlers = getEligibleBowlers(teamSquad);
  
  // Filter out current bowler to prevent consecutive overs
  const available = eligibleBowlers.filter(b => b !== currentBowler);
  
  if (available.length === 0) {
    // If no other bowler available, return current (edge case)
    return currentBowler;
  }
  
  // Random selection from available bowlers
  return available[Math.floor(Math.random() * available.length)];
}

function isLegalBall(outcome) {
  return outcome !== 'wide' && outcome !== 'no-ball';
}

function getExtraRuns(outcome) {
  if (outcome === 'wide' || outcome === 'no-ball') {
    return 1;
  }
  return 0;
}

function getRunsFromOutcome(outcome) {
  if (typeof outcome === 'number') {
    return outcome;
  }
  if (outcome === 'wicket') {
    return 0;
  }
  return 0;
}

function isWicket(outcome) {
  return outcome === 'wicket';
}

function shouldSwapStrike(runs) {
  return runs % 2 === 1;
}

export {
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
};

import WebSocket from 'ws';

const URL = process.argv[2] || 'ws://localhost:3000';
const MATCH_ID = process.argv[3] || 'demo';
const CLIENT_COUNT = 50;

const results = {
  connected: 0,
  missedBalls: 0,
  totalBalls: 0,
  maxDelay: 0,
  totalDelay: 0,
  delays: []
};

function testWebSocket() {
  console.log(`Testing ${CLIENT_COUNT} clients against ${URL}/ws?matchId=${MATCH_ID}`);

  for (let i = 0; i < CLIENT_COUNT; i++) {
    connectClient(i);
  }

  setTimeout(reportResults, 30000);
}

function connectClient(index) {
  const ws = new WebSocket(`${URL}/ws?matchId=${MATCH_ID}&since=0`);
  let lastSeq = 0;
  let lastBallTime = 0;
  let ballCount = 0;

  ws.on('open', () => {
    results.connected++;
    console.log(`Client ${index} connected`);
  });

  ws.on('message', (data) => {
    const message = JSON.parse(data.toString());
    
    if (message.type === 'ball') {
      const now = Date.now();
      results.totalBalls++;
      ballCount++;

      if (message.seq > lastSeq + 1) {
        results.missedBalls += message.seq - lastSeq - 1;
      }
      lastSeq = message.seq;

      if (lastBallTime > 0 && ballCount > 50) {
        const delay = now - lastBallTime;
        results.delays.push(delay);
        results.totalDelay += delay;
        if (delay > results.maxDelay) {
          results.maxDelay = delay;
        }
      }
      lastBallTime = now;
    }

    if (message.type === 'ping') {
      ws.send(JSON.stringify({ type: 'pong' }));
    }
  });

  ws.on('error', (error) => {
    console.error(`Client ${index} error:`, error.message);
  });

  ws.on('close', () => {
    console.log(`Client ${index} disconnected`);
  });
}

function reportResults() {
  const avgDelay = results.delays.length > 0 
    ? (results.totalDelay / results.delays.length).toFixed(2) 
    : 0;

  console.log('\n=== WebSocket Test Results ===');
  console.log(`Connected clients: ${results.connected}/${CLIENT_COUNT}`);
  console.log(`Total balls received: ${results.totalBalls}`);
  console.log(`Missed balls: ${results.missedBalls}`);
  console.log(`Max delay between balls (after catch-up): ${results.maxDelay}ms`);
  console.log(`Avg delay between balls (after catch-up): ${avgDelay}ms`);
  console.log(`Target: 0 missed balls, delay < 4000ms`);
  
  if (results.missedBalls === 0 && results.maxDelay < 4000) {
    console.log('✓ TEST PASSED');
  } else {
    console.log('✗ TEST FAILED');
  }

  process.exit(results.missedBalls === 0 && results.maxDelay < 4000 ? 0 : 1);
}

testWebSocket();

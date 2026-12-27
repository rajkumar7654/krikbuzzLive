// AI Service for Commentary, Q&A and Moderation
// Using Google Gemini API

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

// Commentary templates based on match events
const commentaryTemplates = {
  '0': [
    "{batter} defends it well",
    "Good line and length, no run",
    "{batter} plays it to the fielder",
    "Dot ball, pressure building"
  ],
  '1': [
    "{batter} takes a quick single",
    "Pushed to mid-off for one run",
    "{batter} works it away for a single",
    "Good running between the wickets"
  ],
  '2': [
    "{batter} finds the gap, two runs",
    "Excellent placement, they come back for two",
    "{batter} punches it to the boundary for two"
  ],
  '4': [
    "FOUR! {batter} finds the boundary",
    "Beautiful shot from {batter}, that's four",
    "{batter} drives it through the covers for four"
  ],
  '6': [
    "SIX! {batter} sends it into the stands!",
    "HUGE HIT! {batter} clears the ropes",
    "MAXIMUM! {batter} launches it for six"
  ],
  'wicket': [
    "OUT! {batter} is gone!",
    "WICKET! {bowler} strikes!",
    "{batter} departs, big wicket for {bowler}"
  ]
};

// Abusive words list for moderation
const abusiveWords = [
  'abuse', 'hate', 'stupid', 'idiot', 'fool', 'dumb',
  'kill', 'die', 'ugly', 'worst', 'terrible', 'bad'
];

async function callGeminiAPI(prompt) {
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          contents: [{
            parts: [{
              text: prompt
            }]
          }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 150
          }
        })
      }
    );

    const data = await response.json();
    if (data.candidates && data.candidates[0]) {
      return data.candidates[0].content.parts[0].text;
    }
    return null;
  } catch (error) {
    console.error('Gemini API error:', error);
    return null;
  }
}

export async function generateCommentary(ballData) {
  try {
    const { runs, wicket, batter, bowler } = ballData;
    
    // If Gemini API key is available, use it
    if (GEMINI_API_KEY) {
      const prompt = `Generate a brief, exciting cricket commentary for this ball: ${batter} faced ${bowler}, scored ${runs} runs${wicket ? ' and got out' : ''}. Keep it under 20 words.`;
      const aiCommentary = await callGeminiAPI(prompt);
      if (aiCommentary) {
        return aiCommentary.trim();
      }
    }
    
    // Fallback to templates
    if (wicket) {
      const templates = commentaryTemplates['wicket'];
      return templates[Math.floor(Math.random() * templates.length)]
        .replace('{batter}', batter)
        .replace('{bowler}', bowler);
    }
    
    const templates = commentaryTemplates[runs.toString()] || commentaryTemplates['0'];
    return templates[Math.floor(Math.random() * templates.length)]
      .replace('{batter}', batter)
      .replace('{bowler}', bowler);
  } catch (error) {
    console.error('Error generating commentary:', error);
    return `${batter} faced a ball from ${bowler}`;
  }
}

export async function answerQuestion(question, matchState) {
  try {
    // If Gemini API key is available, use it
    if (GEMINI_API_KEY) {
      const prompt = `You are a cricket expert. Current match state: ${JSON.stringify(matchState)}. Answer this question concisely: ${question}`;
      const answer = await callGeminiAPI(prompt);
      if (answer) {
        return answer.trim();
      }
    }
    
    // Fallback to rule-based answers
    const lowerQuestion = question.toLowerCase();
    
    if (lowerQuestion.includes('score') || lowerQuestion.includes('runs')) {
      return `Current score: ${matchState.score.runs}/${matchState.score.wickets}`;
    }
    
    if (lowerQuestion.includes('batting')) {
      return `${matchState.battingTeam} is batting. Current batters: ${matchState.batters.join(', ')}`;
    }
    
    if (lowerQuestion.includes('bowling')) {
      return `${matchState.bowlingTeam} is bowling. Current bowler: ${matchState.currentBowler}`;
    }
    
    if (lowerQuestion.includes('over')) {
      return `Currently in over ${matchState.over}.${matchState.ball} of innings ${matchState.innings}`;
    }
    
    if (lowerQuestion.includes('target')) {
      return matchState.target 
        ? `Target is ${matchState.target} runs. Need ${matchState.target - matchState.score.runs} more runs.`
        : 'No target set yet.';
    }
    
    return `Match: ${matchState.battingTeam} vs ${matchState.bowlingTeam}, Score: ${matchState.score.runs}/${matchState.score.wickets}`;
  } catch (error) {
    console.error('Error answering question:', error);
    return 'Sorry, I could not process your question.';
  }
}

export async function generateSummary(matchId, cycle) {
  try {
    // If Gemini API key is available, use it
    if (GEMINI_API_KEY) {
      const prompt = `Generate a brief cricket match summary for match ${matchId}, cycle ${cycle}. Keep it under 50 words.`;
      const summary = await callGeminiAPI(prompt);
      if (summary) {
        return summary.trim();
      }
    }
    
    // Fallback to template summary
    return `Cycle ${cycle} of match ${matchId} completed. The match featured exciting cricket action with both teams competing hard.`;
  } catch (error) {
    console.error('Error generating summary:', error);
    return 'Summary unavailable.';
  }
}

export async function moderateMessage(text) {
  try {
    const lowerText = text.toLowerCase();
    
    // If Gemini API key is available, use it for better moderation
    if (GEMINI_API_KEY) {
      const prompt = `Is this message abusive or inappropriate? Answer with "yes" or "no" only. Message: "${text}"`;
      const result = await callGeminiAPI(prompt);
      if (result) {
        const isAbuse = result.toLowerCase().includes('yes');
        return {
          isAbuse,
          confidence: isAbuse ? 0.9 : 0.1,
          reason: isAbuse ? 'AI detected inappropriate content' : 'Clean message'
        };
      }
    }
    
    // Fallback to keyword-based moderation
    const hasAbuse = abusiveWords.some(word => lowerText.includes(word));
    
    return {
      isAbuse: hasAbuse,
      confidence: hasAbuse ? 0.7 : 0.1,
      reason: hasAbuse ? 'Contains abusive language' : 'Clean message'
    };
  } catch (error) {
    console.error('Error moderating message:', error);
    return {
      isAbuse: false,
      confidence: 0,
      reason: 'Moderation error'
    };
  }
}

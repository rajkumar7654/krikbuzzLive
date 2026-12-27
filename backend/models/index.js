import { getDb } from '../db.js';
import getUserModel from './User.js';
import getMatchModel from './Match.js';
import getBallModel from './Ball.js';
import getPredictionModel from './Prediction.js';
import getMessageModel from './Message.js';

export function loadModels() {
  const db = getDb();
  getUserModel();
  getMatchModel();
  getBallModel();
  getPredictionModel();
  getMessageModel();
  return db;
}

export {
  getUserModel,
  getMatchModel,
  getBallModel,
  getPredictionModel,
  getMessageModel
};

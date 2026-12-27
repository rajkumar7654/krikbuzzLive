import { getDb } from '../db.js';
import { DataTypes } from 'sequelize';

let User;

function getUserModel() {
  if (User) {
    return User;
  }
  const sequelize = getDb();
  User = sequelize.define('User', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    email: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true
    },
    password: {
      type: DataTypes.STRING,
      allowNull: false
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false
    },
    role: {
      type: DataTypes.ENUM('fan', 'admin'),
      defaultValue: 'fan'
    }
  });
  return User;
}

export default getUserModel;

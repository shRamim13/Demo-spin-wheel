import dotenv from 'dotenv';
dotenv.config();

export const config = {
  MONGO_URI: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/walton_spin',
  PORT: Number(process.env.PORT || 4000)
};

import { Queue } from 'bullmq';
import { redis } from '../config/redis';

export const depositTimeoutQueue = new Queue('deposit-timeout-queue', {
  connection: redis,
});

export const reminderQueue = new Queue('reminder-queue', {
  connection: redis,
});

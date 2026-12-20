import { q } from './db.js';

export const listPlans = async ({ all = false } = {}) =>
  q(`SELECT id,name,price,duration_days,badge,is_active,sort_order FROM membership_plans ${all ? '' : 'WHERE is_active=1'} ORDER BY sort_order, id`);

export const getActivePlan = async (Q, id) => (await Q('SELECT * FROM membership_plans WHERE id=? AND is_active=1', [id]))[0] || null;

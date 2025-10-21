import api from "./client";
export const addPoints = (userId: string, delta: number, reason: string) =>
  api.post("/loyalty/add", { userId, delta, reason }).then(r => r.data);
export const redeemPoints = (amount: number) =>
  api.post("/loyalty/redeem", { amount }).then(r => r.data);

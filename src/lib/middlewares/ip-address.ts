import { ExposeContext, ExposeMiddleware } from '../../core';

export const ipAddress: ExposeMiddleware<ExposeContext, { ip: string | null }> = (
  req,
  __ctx,
  next,
) => {
  let ip: string | null = null;
  const forwardedFor = req.headers.get('x-forwarded-for');
  if (forwardedFor) ip = forwardedFor.split(',')[0].trim();

  const realIp = req.headers.get('x-real-ip');
  if (realIp) ip = realIp;

  const cfConnectingIp = req.headers.get('cf-connecting-ip');
  if (cfConnectingIp) ip = cfConnectingIp;

  return next({ ip });
};

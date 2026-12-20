import { allowsBrowserOrigin } from '../_shared/browser-origin.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.95.3';
import webpush from 'npm:web-push@3.6.7';

type Subscription = { endpoint: string; p256dh: string; auth_key: string };
type Delivery = Subscription & { delivery_id: number; attempt: number };

const get = (name: string) => Deno.env.get(name) || '';
const projectUrl = get('SUPABASE_URL');
const serverKey = get('SUPABASE_SERVICE_ROLE_KEY');
const cronSecret = get('CRON_SHARED_SECRET');
const appOrigin = get('APP_ORIGIN');
const publicVapid = get('VAPID_PUBLIC_KEY');
const privateVapid = get('VAPID_PRIVATE_KEY');
const subject = get('VAPID_SUBJECT');
const encoder = new TextEncoder();

function validProvider(endpoint: string) {
  try {
    const url = new URL(endpoint);
    const hosts = new Set([
      'fcm.googleapis.com', 'updates.push.services.mozilla.com', 'push.services.mozilla.com',
      'web.push.apple.com', 'notify.windows.com',
    ]);
    return url.protocol === 'https:' && !url.port && !url.username && !url.password
      && (hosts.has(url.hostname) || url.hostname.endsWith('.notify.windows.com')
        || url.hostname.endsWith('.web.push.apple.com'));
  } catch { return false; }
}

async function secretMatches(candidate: string, secret: string) {
  if (!candidate || !secret) return false;
  const [left, right] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(candidate)),
    crypto.subtle.digest('SHA-256', encoder.encode(secret)),
  ]);
  const compare = new Uint8Array(right);
  return new Uint8Array(left).reduce((difference, byte, index) => difference | (byte ^ compare[index]), 0) === 0;
}

function statusOf(error: unknown) {
  return typeof error === 'object' && error && 'statusCode' in error ? Number(error.statusCode) : 0;
}

async function deliver(device: Subscription, test: boolean, tag: string) {
  if (!validProvider(device.endpoint)) return 'failed';
  try {
    await webpush.sendNotification({
      endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth_key },
    }, JSON.stringify({
      title: test ? 'Brahmastra test reminder' : 'Time to learn',
      body: test ? 'Notifications are working on this device.' : 'Your Brahmastra study session is ready.',
      tag,
    }), {
      TTL: 180, timeout: 8000, urgency: 'normal',
      vapidDetails: { subject, publicKey: publicVapid, privateKey: privateVapid },
    });
    return 'sent';
  } catch (error) {
    const status = statusOf(error);
    if (status === 404 || status === 410) return 'expired';
    if (status === 429 || status >= 500 || status === 0) return 'retry';
    return 'failed';
  }
}

Deno.serve(async (request) => {
  const origin = request.headers.get('origin');
  const allowedOrigin = allowsBrowserOrigin(origin, appOrigin);
  const cors: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
  if (origin && allowedOrigin) cors['Access-Control-Allow-Origin'] = origin;
  const reply = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers: cors });
  if (origin && !allowedOrigin) return reply(403, { error: 'Origin not allowed' });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return reply(405, { error: 'Use POST' });
  if (!projectUrl || !serverKey || !cronSecret || !publicVapid || !privateVapid || !subject) {
    return reply(503, { error: 'Push configuration is incomplete' });
  }

  const admin = createClient(projectUrl, serverKey, { auth: { autoRefreshToken: false, persistSession: false } });
  try {
    if (await secretMatches(request.headers.get('x-cron-secret') || '', cronSecret)) {
      const { data, error } = await admin.rpc('claim_push_deliveries');
      if (error) { console.error('Could not claim reminders', error.code); return reply(500, { error: 'Unable to claim reminders' }); }
      const jobs = (data || []) as Delivery[];
      for (let start = 0; start < jobs.length; start += 5) {
        await Promise.all(jobs.slice(start, start + 5).map(async (job) => {
          const outcome = await deliver(job, false, 'brahmastra-' + job.delivery_id);
          if (outcome === 'expired') {
            const deleted = await admin.from('push_subscriptions').delete().eq('endpoint', job.endpoint).eq('auth', job.auth_key);
            if (!deleted.error) return;
          }
          const saved = await admin.rpc('finish_push_delivery', {
            delivery_key: job.delivery_id, delivery_attempt: job.attempt, outcome,
          });
          if (saved.error) console.error('Could not update delivery', saved.error.code);
        }));
      }
      return reply(200, { processed: jobs.length });
    }

    const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return reply(401, { error: 'Sign in to send a test' });
    const { data: identity, error: authError } = await admin.auth.getUser(token);
    if (authError || !identity.user) return reply(401, { error: 'Session is invalid' });
    let command: { operation?: unknown; endpoint?: unknown };
    try { command = await request.json(); }
    catch { return reply(400, { error: 'Invalid request body' }); }
    if (command?.operation !== 'test' || typeof command.endpoint !== 'string'
        || command.endpoint.length > 2048 || !validProvider(command.endpoint)) return reply(400, { error: 'Unknown device request' });
    const { data, error } = await admin.rpc('claim_device_test', { learner: identity.user.id, device_endpoint: command.endpoint });
    if (error) { console.error('Could not claim test', error.code); return reply(500, { error: 'Unable to send test' }); }
    const device = (data as Subscription[] | null)?.[0];
    if (!device) return reply(429, { error: 'Enable this device or wait before sending another test' });
    const outcome = await deliver(device, true, 'brahmastra-test');
    if (outcome === 'expired') {
      await admin.from('push_subscriptions').delete().eq('endpoint', device.endpoint).eq('auth', device.auth_key);
    }
    return outcome === 'sent' ? reply(200, { sent: true }) : reply(502, { error: 'Push service did not accept the test' });
  } catch (error) {
    console.error('Push request failed', error instanceof Error ? error.name : 'Unknown error');
    return reply(500, { error: 'Push request failed' });
  }
});

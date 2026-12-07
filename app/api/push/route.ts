import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import * as webpush from 'web-push';

export const runtime = 'nodejs';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

webpush.setVapidDetails(
  'mailto:admin@nex-world.app',
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
  process.env.VAPID_PRIVATE_KEY!
);

export async function POST(request: Request) {
  try {
    const authorization = request.headers.get('authorization');
    const token = authorization?.replace(/^Bearer\s+/i, '');

    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const authClient = createClient(supabaseUrl, supabaseAnonKey);
    const { data: authData, error: authError } =
      await authClient.auth.getUser(token);

    if (authError || !authData.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { conversationId, content } = await request.json();

    if (!conversationId || typeof content !== 'string' || !content.trim()) {
      return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);

    const { data: members, error: membersError } = await admin
      .from('conversation_members')
      .select('user_id')
      .eq('conversation_id', conversationId);

    if (membersError) throw membersError;

    if (!(members || []).some((member) => member.user_id === authData.user.id)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const recipientIds = (members || [])
      .filter((member) => member.user_id !== authData.user.id)
      .map((member) => member.user_id);

    if (recipientIds.length === 0) {
      return NextResponse.json({ sent: 0, recipients: 0, subscriptions: 0, failed: 0 });
    }

    const { data: subscriptions, error: subscriptionsError } = await admin
      .from('push_subscriptions')
      .select('id, user_id, endpoint, p256dh, auth')
      .in('user_id', recipientIds);

    if (subscriptionsError) throw subscriptionsError;

    const results = await Promise.allSettled(
      (subscriptions || []).map(async (subscription) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: subscription.endpoint,
              keys: {
                p256dh: subscription.p256dh,
                auth: subscription.auth,
              },
            },
            JSON.stringify({
              title: 'Новое сообщение в NEX WORLD',
              body: content.trim().slice(0, 180),
              url: `/?chat=${encodeURIComponent(conversationId)}`,
              tag: `nex-${conversationId}`,
            })
          );
        } catch (error: unknown) {
          const statusCode =
            typeof error === 'object' && error !== null && 'statusCode' in error
              ? Number((error as { statusCode: number }).statusCode)
              : 0;

          if (statusCode === 404 || statusCode === 410) {
            await admin
              .from('push_subscriptions')
              .delete()
              .eq('id', subscription.id);
          }

          throw error;
        }
      })
    );

    const sent = results.filter((result) => result.status === 'fulfilled').length;

    const failed = results.length - sent; return NextResponse.json({ sent, recipients: recipientIds.length, subscriptions: (subscriptions || []).length, failed });
  } catch (error) {
    console.error('Push notification error:', error);
    return NextResponse.json(
      { error: 'Failed to send notifications' },
      { status: 500 }
    );
  }
}

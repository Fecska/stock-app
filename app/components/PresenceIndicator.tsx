'use client';

import React, { useEffect, useState } from 'react';
import { supabase } from '@/app/lib/supabaseClient';
import { OrderPresence } from '@/app/types/database';

interface PresenceIndicatorProps {
  orderId: string;
}

export function PresenceIndicator({ orderId }: PresenceIndicatorProps) {
  const [users, setUsers] = useState<OrderPresence[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  useEffect(() => {
    loadCurrentUser();
    loadPresence();

    // Subscribe to presence changes
    const channel = supabase
      .channel(`presence-${orderId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'order_presence',
          filter: `order_id=eq.${orderId}`,
        },
        () => {
          loadPresence();
        }
      )
      .subscribe();

    // Update own presence every 30 seconds
    updatePresence();
    const interval = setInterval(updatePresence, 30000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
      removePresence();
    };
  }, [orderId]);

  async function loadCurrentUser() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      setCurrentUserId(user.id);
    }
  }

  async function loadPresence() {
    const { data } = await supabase
      .from('order_presence')
      .select('*')
      .eq('order_id', orderId)
      .gt('last_seen', new Date(Date.now() - 5 * 60 * 1000).toISOString());

    setUsers((data as OrderPresence[]) || []);
  }

  async function updatePresence() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    await supabase.from('order_presence').upsert({
      order_id: orderId,
      user_id: user.id,
      user_email: user.email || 'Unknown',
      last_seen: new Date().toISOString(),
    });
  }

  async function removePresence() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    await supabase
      .from('order_presence')
      .delete()
      .eq('order_id', orderId)
      .eq('user_id', user.id);
  }

  // Filter out current user from presence list
  const otherUsers = users.filter((u) => u.user_id !== currentUserId);

  if (otherUsers.length === 0) return null;

  return (
    <div
      style={{
        display: 'flex',
        gap: 8,
        alignItems: 'center',
        padding: '8px 12px',
        background: '#e3f2fd',
        borderRadius: 8,
        fontSize: 13,
        marginBottom: 12,
      }}
    >
      <span style={{ fontWeight: 700 }}>👥</span>
      <span>
        {otherUsers.map((u) => u.user_email.split('@')[0]).join(', ')} viewing
      </span>
    </div>
  );
}

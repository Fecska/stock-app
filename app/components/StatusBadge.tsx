'use client';

import React from 'react';
import { OrderStatus } from '@/app/types/database';
import { supabase } from '@/app/lib/supabaseClient';

interface StatusBadgeProps {
  orderId: string;
  status: OrderStatus;
  editable?: boolean;
  onChange?: (newStatus: OrderStatus) => void;
}

export function StatusBadge({ orderId, status, editable = false, onChange }: StatusBadgeProps) {
  const statusColors: Record<OrderStatus, string> = {
    'Stock Deb': '#ff4444',
    'Stock Other Branch': '#ffa500',
    'In Order': '#4169e1',
    'CONFIRMED': '#9370db',
    'CANCELLED': '#ffb6c1',
    'READY_TO_PICKUP': '#32cd32',
    'PENDING': '#808080',
    'Particular Issue': '#ff6347',
    'Ready to Issue': '#20b2aa',
    'Ready to Pick Up': '#3cb371',
    'Issued': '#00ced1',
  };

  const handleChange = async (newStatus: OrderStatus) => {
    if (onChange) {
      onChange(newStatus);
    }

    // Update database
    const { error } = await supabase
      .from('orders')
      .update({ status: newStatus })
      .eq('id', orderId);

    if (error) {
      console.error('Error updating status:', error);
    }
  };

  if (editable) {
    return (
      <select
        value={status}
        onChange={(e) => handleChange(e.target.value as OrderStatus)}
        style={{
          padding: '4px 10px',
          borderRadius: 6,
          background: statusColors[status],
          color: 'white',
          fontSize: 12,
          fontWeight: 800,
          border: 'none',
          cursor: 'pointer',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {Object.keys(statusColors).map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
    );
  }

  return (
    <span
      style={{
        padding: '4px 10px',
        borderRadius: 6,
        background: statusColors[status],
        color: 'white',
        fontSize: 12,
        fontWeight: 800,
        display: 'inline-block',
      }}
    >
      {status}
    </span>
  );
}

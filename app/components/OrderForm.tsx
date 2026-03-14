'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '@/app/lib/supabaseClient';
import { Zone } from '@/app/types/database';

interface OrderFormProps {
  onClose: () => void;
  onSuccess: (orderId: string) => void;
}

export function OrderForm({ onClose, onSuccess }: OrderFormProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [userLoading, setUserLoading] = useState(true);

  // Form fields
  const [planeRegistration, setPlaneRegistration] = useState('');
  const [nrcNumber, setNrcNumber] = useState('');
  const [partNo, setPartNo] = useState('');
  const [orderedBy, setOrderedBy] = useState('');
  const [zone, setZone] = useState<Zone>('');
  const [quantity, setQuantity] = useState('1');
  const [mechanicNotes, setMechanicNotes] = useState('');

  // Auto-fill Ordered By from logged-in user
  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        const name =
          user.user_metadata?.full_name ||
          user.user_metadata?.name ||
          user.email ||
          '';
        setOrderedBy(name);
      }
      setUserLoading(false);
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);

    // Validate required fields
    if (!nrcNumber || !partNo || !zone || !planeRegistration) {
      setError('Please fill in all required fields');
      setSaving(false);
      return;
    }

    // Get the next order number by finding the max order_no
    const { data: allOrders, error: fetchError } = await supabase
      .from('orders')
      .select('order_no');

    let nextOrderNo = '1';
    if (allOrders && allOrders.length > 0) {
      // Find the highest numeric order_no
      const numericOrderNos = allOrders
        .map(o => {
          const num = parseInt(o.order_no);
          return isNaN(num) ? 0 : num;
        })
        .filter(n => n > 0);

      if (numericOrderNos.length > 0) {
        const maxOrderNo = Math.max(...numericOrderNos);
        nextOrderNo = String(maxOrderNo + 1);
      }
    }

    const { data, error: insertError } = await supabase
      .from('orders')
      .insert([
        {
          order_no: nextOrderNo,
          part_no: partNo.trim(),
          nrc_number: nrcNumber.trim(),
          ordered_by: orderedBy.trim(),
          plane_registration: planeRegistration.trim(),
          zone: zone,
          quantity: parseInt(quantity) || 1,
          mechanic_notes: mechanicNotes.trim() || null,
          ordered_date: new Date().toISOString().split('T')[0], // Today's date
          status: 'PENDING',
        },
      ])
      .select()
      .single();

    setSaving(false);

    if (insertError) {
      setError(insertError.message);
      return;
    }

    // Call success callback and close modal
    onSuccess(data.id);
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: 10,
    border: '1px solid #ddd',
    borderRadius: 8,
    marginTop: 6,
    outline: 'none',
    fontSize: 14,
  };

  const labelStyle: React.CSSProperties = {
    fontWeight: 600,
    fontSize: 14,
  };

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        marginTop: 16,
        padding: 20,
        border: '1px solid #eee',
        borderRadius: 14,
        background: 'white',
        display: 'grid',
        gap: 16,
        maxWidth: 700,
      }}
    >
      <h2 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>Create New Order</h2>

      {error && <p style={{ color: 'crimson', margin: 0, fontSize: 14 }}>{error}</p>}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div>
          <label style={labelStyle}>
            Plane Registration * <span style={{ color: 'crimson' }}>⚠</span>
          </label>
          <input
            value={planeRegistration}
            onChange={(e) => setPlaneRegistration(e.target.value)}
            placeholder="HA-XYZ, LN-12345, etc."
            style={inputStyle}
            required
          />
        </div>

        <div>
          <label style={labelStyle}>
            NRC Number * <span style={{ color: 'crimson' }}>⚠</span>
          </label>
          <input
            value={nrcNumber}
            onChange={(e) => setNrcNumber(e.target.value)}
            placeholder="NRC001A, NRC002B, etc."
            style={inputStyle}
            required
          />
        </div>
      </div>

      <div>
        <label style={labelStyle}>
          Part Number * <span style={{ color: 'crimson' }}>⚠</span>
        </label>
        <input
          value={partNo}
          onChange={(e) => setPartNo(e.target.value)}
          placeholder="PN1234, PN5678, etc."
          style={inputStyle}
          required
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div>
          <label style={labelStyle}>Ordered By</label>
          <input
            value={orderedBy}
            onChange={(e) => setOrderedBy(e.target.value)}
            placeholder={userLoading ? 'Loading...' : 'Will be prefilled by logged-in person details'}
            style={{
              ...inputStyle,
              color: orderedBy ? '#333' : '#999',
              background: '#fafafa',
            }}
          />
          <span style={{ fontSize: 12, color: '#aaa', marginTop: 4, display: 'block' }}>
            Auto-filled from your account · you can edit if needed
          </span>
        </div>

        <div>
          <label style={labelStyle}>
            Zone * <span style={{ color: 'crimson' }}>⚠</span>
          </label>
          <select value={zone} onChange={(e) => setZone(e.target.value as Zone)} style={inputStyle} required>
            <option value="">-- Select Zone --</option>
            <option value="1">1</option>
            <option value="2">2</option>
            <option value="3">3</option>
            <option value="4">4</option>
            <option value="5">5</option>
          </select>
        </div>
      </div>

      <div>
        <label style={labelStyle}>Quantity</label>
        <input
          type="number"
          min="1"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          placeholder="1"
          style={inputStyle}
        />
      </div>

      <div>
        <label style={labelStyle}>Mechanic Notes</label>
        <textarea
          value={mechanicNotes}
          onChange={(e) => setMechanicNotes(e.target.value)}
          placeholder="Additional notes for mechanics..."
          style={{ ...inputStyle, minHeight: 80, resize: 'vertical' }}
        />
      </div>

      <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
        <button
          type="submit"
          disabled={saving}
          style={{
            flex: 1,
            padding: 12,
            border: 'none',
            borderRadius: 8,
            background: saving ? '#ccc' : '#4169e1',
            color: 'white',
            fontWeight: 700,
            cursor: saving ? 'not-allowed' : 'pointer',
            fontSize: 14,
          }}
        >
          {saving ? 'Creating...' : '✓ Create Order'}
        </button>

        <button
          type="button"
          onClick={onClose}
          style={{
            flex: 1,
            padding: 12,
            border: '1px solid #ddd',
            borderRadius: 8,
            background: 'white',
            fontWeight: 700,
            cursor: 'pointer',
            fontSize: 14,
          }}
        >
          ✕ Cancel
        </button>
      </div>
    </form>
  );
}

'use client';

import React, { useState } from 'react';
import { supabase } from '@/app/lib/supabaseClient';
import { Zone } from '@/app/types/database';

interface OrderFormProps {
  onClose: () => void;
  onSuccess: (orderId: string) => void;
}

export function OrderForm({ onClose, onSuccess }: OrderFormProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form fields
  const [planeRegistration, setPlaneRegistration] = useState('');
  const [nrcNumber, setNrcNumber] = useState('');
  const [partNo, setPartNo] = useState('');
  const [altPn, setAltPn] = useState('');
  const [orderedBy, setOrderedBy] = useState('');
  const [zone, setZone] = useState<Zone>('');
  const [note, setNote] = useState('');
  const [orderedDate, setOrderedDate] = useState('');
  const [eta, setEta] = useState('');
  const [stockDeb, setStockDeb] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);

    const orderNo = `ORD-${Date.now()}`;

    const { data, error: insertError } = await supabase
      .from('orders')
      .insert([
        {
          order_no: orderNo,
          part_no: partNo.trim() || null,
          nrc_number: nrcNumber.trim() || null,
          ordered_by: orderedBy.trim() || null,
          plane_registration: planeRegistration.trim() || null,
          zone: zone || null,
          note: note.trim() || null,
          alt_pn: altPn.trim() || null,
          stock_deb: stockDeb.trim() || null,
          ordered_date: orderedDate || null,
          eta: eta || null,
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
      <h2 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>Új Rendelés Létrehozása</h2>

      {error && <p style={{ color: 'crimson', margin: 0, fontSize: 14 }}>{error}</p>}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div>
          <label style={labelStyle}>
            Repülő Azonosító * <span style={{ color: 'crimson' }}>⚠</span>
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
            NRC Szám * <span style={{ color: 'crimson' }}>⚠</span>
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
          Alkatrész Szám / Leírás * <span style={{ color: 'crimson' }}>⚠</span>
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
          <label style={labelStyle}>Alternatív Alkatrész Szám</label>
          <input
            value={altPn}
            onChange={(e) => setAltPn(e.target.value)}
            placeholder="ALT1234"
            style={inputStyle}
          />
        </div>

        <div>
          <label style={labelStyle}>Rendelő (Név/Cég)</label>
          <input
            value={orderedBy}
            onChange={(e) => setOrderedBy(e.target.value)}
            placeholder="John Doe, ABC Aviation, etc."
            style={inputStyle}
          />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 16 }}>
        <div>
          <label style={labelStyle}>Zóna</label>
          <select value={zone} onChange={(e) => setZone(e.target.value as Zone)} style={inputStyle}>
            <option value="">Nincs</option>
            <option value="A">A</option>
            <option value="B">B</option>
          </select>
        </div>

        <div>
          <label style={labelStyle}>Stock Deb</label>
          <input
            value={stockDeb}
            onChange={(e) => setStockDeb(e.target.value)}
            placeholder="-15, 2024.04.27, etc."
            style={inputStyle}
          />
        </div>
      </div>

      <div>
        <label style={labelStyle}>Megjegyzés</label>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Urgen, Routine check, Parts for next week, etc."
          style={{ ...inputStyle, minHeight: 80, resize: 'vertical' }}
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div>
          <label style={labelStyle}>Rendelés Dátuma</label>
          <input
            type="date"
            value={orderedDate}
            onChange={(e) => setOrderedDate(e.target.value)}
            style={inputStyle}
          />
        </div>

        <div>
          <label style={labelStyle}>Becsült Érkezés (ETA)</label>
          <input
            type="date"
            value={eta}
            onChange={(e) => setEta(e.target.value)}
            style={inputStyle}
          />
        </div>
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
          {saving ? 'Létrehozás...' : '✓ Rendelés Létrehozása'}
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
          ✕ Mégse
        </button>
      </div>
    </form>
  );
}

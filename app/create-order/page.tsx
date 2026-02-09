'use client';

import React, { useState } from 'react';
import { supabase } from '@/app/lib/supabaseClient';
import { useRouter } from 'next/navigation';
import { Zone } from '@/app/types/database';

export default function CreateOrderPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    nrc_number: '',
    part_no: '',
    ordered_by: '',
    zone: '' as Zone | '',
    note: '',
    quantity: '1',
    mechanic_notes: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validate required fields
    if (!formData.nrc_number || !formData.part_no || !formData.ordered_by || !formData.zone || !formData.note) {
      alert('Please fill in all required fields!');
      return;
    }

    setLoading(true);

    try {
      // Prepare insert data - only include mechanic_notes if it has a value
      const insertData: any = {
        nrc_number: formData.nrc_number,
        part_no: formData.part_no,
        ordered_by: formData.ordered_by,
        zone: formData.zone,
        note: formData.note,
        quantity: parseInt(formData.quantity) || 1,
        ordered_date: new Date().toISOString().split('T')[0], // Today's date
        status: 'PENDING', // Default status
      };

      // Only add mechanic_notes if it has a value
      if (formData.mechanic_notes && formData.mechanic_notes.trim() !== '') {
        insertData.mechanic_notes = formData.mechanic_notes;
      }

      // Insert new order
      const { data, error } = await supabase
        .from('orders')
        .insert([insertData])
        .select();

      if (error) {
        console.error('Supabase error:', error);
        alert(`Error occurred: ${error.message || 'Failed to place order'}`);
        setLoading(false);
        return;
      }

      alert('Order placed successfully! ✅');

      // Redirect to orders page
      router.push('/orders');
    } catch (error: any) {
      console.error('Error creating order:', error);
      alert(`Error occurred while placing order: ${error.message || 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: 12,
    border: '2px solid #ddd',
    borderRadius: 8,
    fontSize: 14,
    outline: 'none',
  };

  const labelStyle: React.CSSProperties = {
    display: 'block',
    marginBottom: 8,
    fontWeight: 600,
    fontSize: 14,
  };

  return (
    <main style={{ maxWidth: 800, margin: '40px auto', padding: 20 }}>
      <div style={{ marginBottom: 30 }}>
        <h1 style={{ fontSize: 32, fontWeight: 800, marginBottom: 10 }}>Create New Order</h1>
        <p style={{ fontSize: 14, color: '#666' }}>
          Fill in the required fields to place an order
        </p>
      </div>

      <form onSubmit={handleSubmit}>
        <div style={{
          background: 'white',
          padding: 30,
          borderRadius: 12,
          border: '1px solid #ddd',
          boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
        }}>
          {/* Required Fields Section */}
          <div style={{ marginBottom: 30 }}>
            <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 20, color: '#333' }}>
              Required fields <span style={{ color: '#ff6b6b' }}>*</span>
            </h2>

            {/* NRC Number */}
            <div style={{ marginBottom: 20 }}>
              <label style={labelStyle}>
                NRC Number <span style={{ color: '#ff6b6b' }}>*</span>
              </label>
              <input
                type="text"
                value={formData.nrc_number}
                onChange={(e) => handleChange('nrc_number', e.target.value)}
                placeholder="e.g. NRC001A"
                style={inputStyle}
                required
              />
            </div>

            {/* Part Number */}
            <div style={{ marginBottom: 20 }}>
              <label style={labelStyle}>
                Part Number <span style={{ color: '#ff6b6b' }}>*</span>
              </label>
              <input
                type="text"
                value={formData.part_no}
                onChange={(e) => handleChange('part_no', e.target.value)}
                placeholder="e.g. PN1234"
                style={inputStyle}
                required
              />
            </div>

            {/* Ordered By */}
            <div style={{ marginBottom: 20 }}>
              <label style={labelStyle}>
                Ordered By <span style={{ color: '#ff6b6b' }}>*</span>
              </label>
              <input
                type="text"
                value={formData.ordered_by}
                onChange={(e) => handleChange('ordered_by', e.target.value)}
                placeholder="e.g. John Doe"
                style={inputStyle}
                required
              />
            </div>

            {/* Zone */}
            <div style={{ marginBottom: 20 }}>
              <label style={labelStyle}>
                Zone <span style={{ color: '#ff6b6b' }}>*</span>
              </label>
              <select
                value={formData.zone}
                onChange={(e) => handleChange('zone', e.target.value)}
                style={{ ...inputStyle, cursor: 'pointer' }}
                required
              >
                <option value="">-- Select Zone --</option>
                <option value="1">1</option>
                <option value="2">2</option>
                <option value="3">3</option>
                <option value="4">4</option>
                <option value="5">5</option>
              </select>
            </div>

            {/* Description/Note */}
            <div style={{ marginBottom: 20 }}>
              <label style={labelStyle}>
                Description (what are you ordering) <span style={{ color: '#ff6b6b' }}>*</span>
              </label>
              <textarea
                value={formData.note}
                onChange={(e) => handleChange('note', e.target.value)}
                placeholder="Describe in detail what you would like to order..."
                style={{ ...inputStyle, minHeight: 100, resize: 'vertical' }}
                required
              />
            </div>

            {/* Quantity */}
            <div style={{ marginBottom: 20 }}>
              <label style={labelStyle}>
                Quantity <span style={{ color: '#ff6b6b' }}>*</span>
              </label>
              <input
                type="number"
                min="1"
                value={formData.quantity}
                onChange={(e) => handleChange('quantity', e.target.value)}
                placeholder="e.g. 1"
                style={inputStyle}
                required
              />
            </div>
          </div>

          {/* Optional Fields Section */}
          <div style={{ marginBottom: 30, paddingTop: 20, borderTop: '1px solid #eee' }}>
            <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 20, color: '#333' }}>
              Optional fields
            </h2>

            {/* Mechanic Notes */}
            <div style={{ marginBottom: 20 }}>
              <label style={labelStyle}>Mechanic Note (optional)</label>
              <textarea
                value={formData.mechanic_notes}
                onChange={(e) => handleChange('mechanic_notes', e.target.value)}
                placeholder="Additional notes..."
                style={{ ...inputStyle, minHeight: 80, resize: 'vertical' }}
              />
            </div>
          </div>

          {/* Buttons */}
          <div style={{ display: 'flex', gap: 12, marginTop: 30 }}>
            <button
              type="submit"
              disabled={loading}
              style={{
                flex: 1,
                padding: 14,
                background: loading ? '#ccc' : 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                color: 'white',
                border: 'none',
                borderRadius: 8,
                fontSize: 16,
                fontWeight: 700,
                cursor: loading ? 'not-allowed' : 'pointer',
                transition: 'transform 0.2s',
              }}
              onMouseEnter={(e) => {
                if (!loading) e.currentTarget.style.transform = 'scale(1.02)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'scale(1)';
              }}
            >
              {loading ? 'Placing order...' : '✅ Place Order'}
            </button>

            <button
              type="button"
              onClick={() => router.push('/orders')}
              style={{
                flex: 1,
                padding: 14,
                background: 'white',
                color: '#333',
                border: '2px solid #ddd',
                borderRadius: 8,
                fontSize: 16,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              ❌ Cancel
            </button>
          </div>
        </div>
      </form>

      {/* Info Box */}
      <div style={{
        marginTop: 20,
        padding: 16,
        background: '#e3f2fd',
        borderRadius: 8,
        border: '1px solid #90caf9'
      }}>
        <p style={{ fontSize: 13, color: '#1976d2', margin: 0 }}>
          ℹ️ <strong>Important:</strong> After placing the order, it will automatically appear on the Orders page with PENDING status.
        </p>
      </div>
    </main>
  );
}
